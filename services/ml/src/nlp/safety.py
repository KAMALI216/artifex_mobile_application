"""
Safety, PII Sanitization, and GI Compliance Guardrail for Artifex NLP.
1. Scrubs Indian phone numbers and Aadhaar numbers prior to third-party LLM invocation.
2. Blocks/flags false "GI-tagged / GI-certified" claims unless verified proof is provided.
"""

import re
from typing import List, Tuple

from pydantic import BaseModel, Field

# Indian phone number patterns: +91, 91, 0, or plain 10 digits starting with 6-9
PHONE_REGEX = re.compile(
    r"(?:\+91[\-\s]?|91[\-\s]?|0)?[6-9]\d{4}[\-\s]?\d{5}\b",
    re.UNICODE
)

# Indian Aadhaar number pattern: 12 digits, often in 4-4-4 groups
AADHAAR_REGEX = re.compile(
    r"\b[2-9]\d{3}[\-\s]?\d{4}[\-\s]?\d{4}\b",
    re.UNICODE
)

# GI-tagged claim keywords
GI_CLAIM_KEYWORDS = [
    "gi-tagged", "gi tagged", "gi-certified", "gi certified",
    "geographical indication", "जीआई टैग", "जीआई प्रमाणित", "भौगोलिक उपदर्शन",
    "புவிசார் குறியீடு", "ಭೌಗೋಳಿಕ ಸೂಚ್ಯಂಕ", "భౌగోళిక గుర్తింపు"
]


class SafetyScrubResult(BaseModel):
    sanitized_text: str
    scrubbed_phones_count: int = 0
    scrubbed_aadhaar_count: int = 0
    pii_detected: bool = False
    false_gi_claim_detected: bool = False
    gi_claim_blocked: bool = False
    safety_warnings: List[str] = Field(default_factory=list)


def scrub_pii(text: str) -> Tuple[str, int, int]:
    """
    Scrubs phone numbers and Aadhaar numbers from text.
    Replaces with [REDACTED_PHONE] and [REDACTED_AADHAAR].
    """
    if not text:
        return text, 0, 0

    phones_found = len(PHONE_REGEX.findall(text))
    sanitized = PHONE_REGEX.sub("[REDACTED_PHONE]", text)

    aadhaar_found = len(AADHAAR_REGEX.findall(sanitized))
    sanitized = AADHAAR_REGEX.sub("[REDACTED_AADHAAR]", sanitized)

    return sanitized, phones_found, aadhaar_found


def inspect_gi_claims(
    text: str,
    gi_proof_verified: bool = False
) -> Tuple[str, bool, bool, List[str]]:
    """
    Detects and blocks unverified GI claims unless proof is provided.
    If unverified, removes or sanitizes false claims and flags warnings.
    """
    if not text:
        return text, False, False, []

    lower_text = text.lower()
    claim_detected = any(kw.lower() in lower_text for kw in GI_CLAIM_KEYWORDS)

    if not claim_detected:
        return text, False, False, []

    if gi_proof_verified:
        # Verified: claim is legitimately retained
        return text, True, False, []

    # Unverified: Block/strip false claims to prevent regulatory and consumer fraud
    blocked_text = text
    for kw in GI_CLAIM_KEYWORDS:
        # Case-insensitive replacement
        pattern = re.compile(rf"\b{re.escape(kw)}\b", re.IGNORECASE)
        blocked_text = pattern.sub("Traditional Handcraft", blocked_text)

    warnings = [
        "Unverified GI claim detected and sanitized. GI-tagged claims require certificate verification before publishing."
    ]
    return blocked_text, True, True, warnings


def apply_safety_guardrails(
    text: str,
    gi_proof_verified: bool = False
) -> SafetyScrubResult:
    """
    Complete safety filter:
    1. Scrub Phone & Aadhaar PII
    2. Enforce GI certification compliance
    """
    sanitized_pii, phones, aadhaar = scrub_pii(text)
    final_text, gi_detected, gi_blocked, gi_warnings = inspect_gi_claims(
        sanitized_pii,
        gi_proof_verified=gi_proof_verified
    )

    warnings = list(gi_warnings)
    if phones > 0:
        warnings.append(f"Scrubbed {phones} phone number(s) to protect artisan privacy.")
    if aadhaar > 0:
        warnings.append(f"Scrubbed {aadhaar} Aadhaar number(s) to prevent sensitive ID leakage.")

    return SafetyScrubResult(
        sanitized_text=final_text,
        scrubbed_phones_count=phones,
        scrubbed_aadhaar_count=aadhaar,
        pii_detected=(phones > 0 or aadhaar > 0),
        false_gi_claim_detected=gi_detected,
        gi_claim_blocked=gi_blocked,
        safety_warnings=warnings
    )
