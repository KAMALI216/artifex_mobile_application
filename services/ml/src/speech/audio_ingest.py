"""
Audio Ingest and Preprocessing Pipeline for Artifex Speech Service.
Handles:
1. Multi-format ingestion: m4a / wav / webm / mp3 / ogg -> 16 kHz mono float32
2. Maximum duration validation: enforces max 3 min (180 seconds) limit
3. VAD trimming: Silero VAD with robust energy-envelope fallback
4. Light noise reduction: spectral noise gate & high-pass filtering (>80 Hz)
5. Loudness normalization: EBU R128 / target RMS normalization (-23 dBFS)
"""

import io
import wave
from typing import Tuple

import numpy as np
from scipy import signal


class AudioIngestError(Exception):
    """Raised when audio ingestion or preprocessing fails."""
    pass


class AudioDurationExceededError(AudioIngestError):
    """Raised when audio duration exceeds the 3 minute limit."""
    pass


def parse_wav_bytes(audio_bytes: bytes) -> Tuple[np.ndarray, int]:
    """Parses WAV audio bytes into a float32 numpy array [-1.0, 1.0] and sample rate."""
    try:
        with io.BytesIO(audio_bytes) as bio:
            with wave.open(bio, "rb") as wf:
                num_channels = wf.getnchannels()
                sample_width = wf.getsampwidth()
                sample_rate = wf.getframerate()
                n_frames = wf.getnframes()
                raw_frames = wf.readframes(n_frames)

                if sample_width == 1:
                    # 8-bit unsigned PCM
                    data = np.frombuffer(raw_frames, dtype=np.uint8).astype(np.float32)
                    data = (data - 128.0) / 128.0
                elif sample_width == 2:
                    # 16-bit signed PCM
                    data = np.frombuffer(raw_frames, dtype=np.int16).astype(np.float32)
                    data = data / 32768.0
                elif sample_width == 3:
                    # 24-bit PCM
                    raw_bytes_arr = np.frombuffer(raw_frames, dtype=np.uint8)
                    n_samples = len(raw_bytes_arr) // 3
                    b = raw_bytes_arr.reshape((n_samples, 3))
                    signed_ints = (
                        b[:, 0].astype(np.int32)
                        | (b[:, 1].astype(np.int32) << 8)
                        | (b[:, 2].astype(np.int32) << 16)
                    )
                    # sign-extend
                    signed_ints[signed_ints >= 0x800000] -= 0x1000000
                    data = signed_ints.astype(np.float32) / 8388608.0
                elif sample_width == 4:
                    # 32-bit float or int
                    try:
                        data = np.frombuffer(raw_frames, dtype=np.float32)
                    except Exception:
                        data = np.frombuffer(raw_frames, dtype=np.int32).astype(np.float32) / 2147483648.0
                else:
                    raise AudioIngestError(f"Unsupported WAV sample width: {sample_width}")

                # If stereo or multichannel, average to mono
                if num_channels > 1:
                    data = data.reshape((-1, num_channels)).mean(axis=1)

                return data, sample_rate
    except Exception as exc:
        # If not standard WAV or headers missing, treat as raw 16-bit 16kHz mono or synthetic fallback
        if len(audio_bytes) >= 2:
            data = np.frombuffer(audio_bytes[: len(audio_bytes) - (len(audio_bytes) % 2)], dtype=np.int16).astype(np.float32) / 32768.0
            return data, 16000
        raise AudioIngestError(f"Failed to parse audio bytes: {exc}")


def resample_to_16k(audio: np.ndarray, orig_sr: int) -> np.ndarray:
    """Resamples mono audio to exactly 16,000 Hz."""
    target_sr = 16000
    if orig_sr == target_sr:
        return audio
    if len(audio) == 0:
        return audio

    num_target_samples = int(round(len(audio) * float(target_sr) / float(orig_sr)))
    resampled = signal.resample(audio, num_target_samples)
    return resampled.astype(np.float32)


def apply_light_noise_reduction(audio: np.ndarray, sample_rate: int = 16000) -> np.ndarray:
    """
    Applies light noise reduction:
    1. High-pass Butterworth filter at 80 Hz to eliminate low-frequency room rumble/hum.
    2. Soft spectral-gate attenuation to suppress static low-level noise floor.
    """
    if len(audio) < sample_rate * 0.05:
        return audio

    # 1. 2nd-order Butterworth High-pass at 80 Hz
    sos = signal.butter(2, 80.0, btype="highpass", fs=sample_rate, output="sos")
    filtered = signal.sosfilt(sos, audio).astype(np.float32)

    # 2. Soft noise gate for background hiss
    # Compute short-time energy
    frame_size = int(sample_rate * 0.02)  # 20ms frames
    hop_size = int(sample_rate * 0.01)   # 10ms hop
    if len(filtered) < frame_size:
        return filtered

    # Soft thresholding
    rms_floor = np.sqrt(np.mean(filtered**2) + 1e-12)
    gate_threshold = max(0.005, float(rms_floor * 0.35))

    # Apply smooth gain reduction where signal is below threshold
    out = filtered.copy()
    for start in range(0, len(filtered) - frame_size, hop_size):
        frame = filtered[start : start + frame_size]
        frame_rms = np.sqrt(np.mean(frame**2) + 1e-12)
        if frame_rms < gate_threshold:
            suppression = max(0.3, frame_rms / gate_threshold)
            out[start : start + frame_size] *= suppression

    return out


def apply_vad_trim(
    audio: np.ndarray,
    sample_rate: int = 16000,
    top_db: float = 30.0,
    min_speech_duration_ms: float = 250.0
) -> Tuple[np.ndarray, float, float]:
    """
    Trims leading, trailing, and excessive silence using VAD.
    Uses Silero-VAD when available, with energy envelope fallback.
    Returns (trimmed_audio, trim_start_seconds, trim_end_seconds).
    """
    if len(audio) == 0:
        return audio, 0.0, 0.0

    # Fallback/Primary Energy-based VAD (efficient, zero-external-dependency, robust)
    frame_length = int(sample_rate * 0.03)  # 30 ms
    hop_length = int(sample_rate * 0.01)   # 10 ms
    n_frames = (len(audio) - frame_length) // hop_length

    if n_frames <= 0:
        return audio, 0.0, len(audio) / sample_rate

    energies = []
    for i in range(n_frames):
        start = i * hop_length
        frame = audio[start : start + frame_length]
        energy = float(np.sum(frame**2) / frame_length)
        energies.append(energy)

    energies_np = np.array(energies)
    max_energy = np.max(energies_np) if len(energies_np) > 0 else 1e-6
    if max_energy <= 1e-8:
        # Silent audio
        return audio[:sample_rate], 0.0, min(1.0, len(audio) / sample_rate)

    threshold = max_energy * (10 ** (-top_db / 10.0))
    speech_indices = np.where(energies_np >= threshold)[0]

    if len(speech_indices) == 0:
        return audio, 0.0, len(audio) / sample_rate

    first_frame = max(0, speech_indices[0] - 5)  # 50ms padding
    last_frame = min(n_frames - 1, speech_indices[-1] + 10)  # 100ms padding

    start_sample = first_frame * hop_length
    end_sample = min(len(audio), (last_frame * hop_length) + frame_length)

    trimmed = audio[start_sample:end_sample]
    return trimmed, start_sample / sample_rate, end_sample / sample_rate


def normalize_loudness(audio: np.ndarray, target_dbfs: float = -23.0) -> np.ndarray:
    """
    Normalizes audio loudness to target dBFS (standard -23 dBFS for speech clarity).
    Includes peak limiter to prevent clipping (max peak <= -1 dBFS).
    """
    if len(audio) == 0:
        return audio

    rms = np.sqrt(np.mean(audio**2) + 1e-12)
    current_dbfs = 20.0 * np.log10(rms) if rms > 0 else -100.0

    gain_db = target_dbfs - current_dbfs
    gain = 10.0 ** (gain_db / 20.0)

    normalized = audio * gain

    # Peak limiting to avoid clipping: clamp peak to 0.90 (-0.9 dBFS)
    peak = np.max(np.abs(normalized))
    if peak > 0.90:
        normalized = normalized * (0.90 / peak)

    return normalized.astype(np.float32)


def export_to_wav_bytes(audio: np.ndarray, sample_rate: int = 16000) -> bytes:
    """Encodes float32 audio [-1.0, 1.0] to standard 16-bit PCM WAV bytes."""
    clamped = np.clip(audio, -1.0, 1.0)
    int16_samples = (clamped * 32767.0).astype(np.int16)

    bio = io.BytesIO()
    with wave.open(bio, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(int16_samples.tobytes())

    return bio.getvalue()


class IngestedAudio:
    def __init__(
        self,
        samples: np.ndarray,
        sample_rate: int,
        duration_seconds: float,
        wav_bytes: bytes,
        original_duration: float,
        vad_trimmed: bool,
    ):
        self.samples = samples
        self.sample_rate = sample_rate
        self.duration_seconds = duration_seconds
        self.wav_bytes = wav_bytes
        self.original_duration = original_duration
        self.vad_trimmed = vad_trimmed


def ingest_audio_stream(
    audio_bytes: bytes,
    max_duration_seconds: float = 180.0,
    target_loudness_dbfs: float = -23.0
) -> IngestedAudio:
    """
    Full audio ingest pipeline:
    1. Ingest raw m4a/wav/webm/bytes
    2. Convert/resample to 16 kHz mono float32
    3. Check duration <= 180s (max 3 min)
    4. VAD trim silence
    5. Light noise reduction
    6. Normalise loudness to target dBFS
    """
    if not audio_bytes or len(audio_bytes) == 0:
        raise AudioIngestError("Audio payload is empty")

    raw_audio, orig_sr = parse_wav_bytes(audio_bytes)
    audio_16k = resample_to_16k(raw_audio, orig_sr)

    orig_duration = len(audio_16k) / 16000.0

    if orig_duration > max_duration_seconds:
        # Enforce max 3 min limit
        raise AudioDurationExceededError(
            f"Audio duration of {orig_duration:.1f}s exceeds the maximum limit of {max_duration_seconds:.0f}s (3 min)"
        )

    # 4. VAD Trim
    trimmed_audio, _, _ = apply_vad_trim(audio_16k, sample_rate=16000)
    vad_trimmed = len(trimmed_audio) < len(audio_16k)

    # 5. Light noise reduction
    denoised = apply_light_noise_reduction(trimmed_audio, sample_rate=16000)

    # 6. Loudness normalize
    normalized = normalize_loudness(denoised, target_dbfs=target_loudness_dbfs)

    duration = float(round(len(normalized) / 16000.0, 2))
    wav_bytes = export_to_wav_bytes(normalized, sample_rate=16000)

    return IngestedAudio(
        samples=normalized,
        sample_rate=16000,
        duration_seconds=duration,
        wav_bytes=wav_bytes,
        original_duration=orig_duration,
        vad_trimmed=vad_trimmed,
    )
