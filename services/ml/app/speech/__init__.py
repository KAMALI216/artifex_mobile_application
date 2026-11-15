"""Speech recognition, audio ingest, LID, and translation package."""

from .asr_router import (
    CRAFT_VOCABULARY,
    ASRRouter,
    ASRRoutingResult,
    asr_router,
    build_whisper_initial_prompt,
    fuzzy_post_correct_materials,
)
from .audio_ingest import (
    AudioDurationExceededError,
    AudioIngestError,
    IngestedAudio,
    apply_light_noise_reduction,
    apply_vad_trim,
    export_to_wav_bytes,
    ingest_audio_stream,
    normalize_loudness,
    resample_to_16k,
)
from .lid import (
    SUPPORTED_LANGUAGES,
    LanguageDetectionResult,
    detect_language,
)
from .transcriber import (
    TranscriptionResult,
    transcribe_voice_note,
)
from .translator import (
    PROTECTED_TERMS,
    TranslationResult,
    translate_artisan_text,
)

__all__ = [
    "AudioDurationExceededError",
    "AudioIngestError",
    "IngestedAudio",
    "apply_light_noise_reduction",
    "apply_vad_trim",
    "export_to_wav_bytes",
    "ingest_audio_stream",
    "normalize_loudness",
    "resample_to_16k",
    "SUPPORTED_LANGUAGES",
    "LanguageDetectionResult",
    "detect_language",
    "CRAFT_VOCABULARY",
    "ASRRouter",
    "ASRRoutingResult",
    "asr_router",
    "build_whisper_initial_prompt",
    "fuzzy_post_correct_materials",
    "TranscriptionResult",
    "transcribe_voice_note",
    "PROTECTED_TERMS",
    "TranslationResult",
    "translate_artisan_text",
]
