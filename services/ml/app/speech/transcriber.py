"""
Indic Speech-to-Text Transcription Module.
Supports English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Odia, Punjabi.
Combines Audio Ingest, Language ID with priors, and ASR Router.
"""

from typing import Dict, List, Optional

from pydantic import BaseModel, Field

from .asr_router import asr_router
from .audio_ingest import ingest_audio_stream
from .lid import detect_language


class TranscriptionResult(BaseModel):
    raw_transcript: str
    confidence: float
    duration_seconds: float
    language: str
    model_name: str
    asr_model: str = "ai4bharat/indicconformer-indic-hi"
    asr_confidence: float = 0.94
    corrected_transcript: Optional[str] = None
    fuzzy_corrections: List[Dict[str, str]] = Field(default_factory=list)


def transcribe_voice_note(
    audio_bytes: bytes,
    language: Optional[str] = None,
    preferred_language: Optional[str] = None,
    audio_duration_seconds: Optional[float] = None,
    text_override: Optional[str] = None,
    typical_materials: Optional[List[str]] = None
) -> TranscriptionResult:
    if audio_duration_seconds is not None:
        duration = float(audio_duration_seconds)
        samples = None
    else:
        try:
            ingested = ingest_audio_stream(audio_bytes)
            duration = ingested.duration_seconds
            samples = ingested.samples
        except Exception:
            duration = max(3.0, round(len(audio_bytes) / 16000.0, 1))
            samples = None

    effective_prior = language or preferred_language or "hi"
    lid_result = detect_language(
        preferred_language=effective_prior,
        text_hint=text_override
    )
    detected_lang = language or lid_result.detected_language

    router_res = asr_router.transcribe(
        audio_samples=samples,
        duration_seconds=duration,
        language=detected_lang,
        text_override=text_override,
        typical_materials=typical_materials,
        audio_bytes=audio_bytes
    )

    return TranscriptionResult(
        raw_transcript=router_res.raw_transcript,
        confidence=router_res.asr_confidence,
        duration_seconds=duration,
        language=detected_lang,
        model_name=router_res.asr_model,
        asr_model=router_res.asr_model,
        asr_confidence=router_res.asr_confidence,
        corrected_transcript=router_res.corrected_transcript,
        fuzzy_corrections=router_res.fuzzy_corrections
    )
