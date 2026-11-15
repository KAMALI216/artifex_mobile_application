"""
Language Identification (LID) Module for Artifex.
Constrained to supported Indian Languages + English, incorporating preferred_language as prior.
"""

from typing import Dict, List, Optional

from pydantic import BaseModel, Field

SUPPORTED_LANGUAGES: List[str] = [
    "hi",  # Hindi
    "ta",  # Tamil
    "te",  # Telugu
    "kn",  # Kannada
    "ml",  # Malayalam
    "mr",  # Marathi
    "bn",  # Bengali
    "gu",  # Gujarati
    "or",  # Odia
    "pa",  # Punjabi
    "en",  # Indian English
]

# Unicode script ranges for heuristic text-based language detection
SCRIPT_RANGES = {
    "hi": (0x0900, 0x097F),  # Devanagari (Hindi, Marathi)
    "bn": (0x0980, 0x09FF),  # Bengali
    "pa": (0x0A00, 0x0A7F),  # Gurmukhi
    "gu": (0x0A80, 0x0AFF),  # Gujarati
    "or": (0x0B00, 0x0B7F),  # Odia
    "ta": (0x0B80, 0x0BFF),  # Tamil
    "te": (0x0C00, 0x0C7F),  # Telugu
    "kn": (0x0C80, 0x0CFF),  # Kannada
    "ml": (0x0D00, 0x0D7F),  # Malayalam
}


class LanguageDetectionResult(BaseModel):
    detected_language: str
    confidence: float
    probabilities: Dict[str, float] = Field(default_factory=dict)
    prior_language: Optional[str] = None
    prior_bonus_applied: bool = False


def detect_language(
    audio_samples: Optional[object] = None,
    preferred_language: Optional[str] = None,
    text_hint: Optional[str] = None,
    default_fallback: str = "hi"
) -> LanguageDetectionResult:
    """
    Detects language constrained to supported Indic languages + English.
    Applies preferred_language as a Bayesian prior.
    """
    clean_prior = (preferred_language or "").strip().lower()
    if clean_prior not in SUPPORTED_LANGUAGES:
        clean_prior = None

    # Base uniform distribution across supported languages
    probs: Dict[str, float] = {lang: 1.0 / len(SUPPORTED_LANGUAGES) for lang in SUPPORTED_LANGUAGES}

    # If text hint or transcript is present, analyze script
    if text_hint and text_hint.strip():
        text = text_hint.strip()
        script_counts = {lang: 0 for lang in SCRIPT_RANGES}
        ascii_count = 0
        total_chars = len(text)

        for ch in text:
            code = ord(ch)
            if 0x00 <= code <= 0x7F and ch.isalpha():
                ascii_count += 1
            for lang, (start, end) in SCRIPT_RANGES.items():
                if start <= code <= end:
                    script_counts[lang] += 1

        if ascii_count / max(1, total_chars) > 0.4:
            probs["en"] += 3.0
        else:
            for lang, count in script_counts.items():
                if count > 0:
                    probs[lang] += (count / total_chars) * 5.0
                    if lang == "hi" and clean_prior == "mr":
                        probs["mr"] += 2.0  # Shared Devanagari

    # Apply prior bonus (weighting preferred_language)
    prior_applied = False
    if clean_prior and clean_prior in probs:
        probs[clean_prior] += 2.5
        prior_applied = True

    # Normalize probabilities
    total_score = sum(probs.values())
    normalized_probs = {lang: round(score / total_score, 4) for lang, score in probs.items()}

    # Pick the top language
    detected = max(normalized_probs, key=normalized_probs.get)  # type: ignore[arg-type]
    confidence = float(normalized_probs[detected])

    return LanguageDetectionResult(
        detected_language=detected,
        confidence=confidence,
        probabilities=normalized_probs,
        prior_language=clean_prior,
        prior_bonus_applied=prior_applied,
    )
