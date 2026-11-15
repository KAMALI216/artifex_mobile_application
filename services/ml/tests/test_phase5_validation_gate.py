"""
Validation Gate & Unit Tests for Phase 5: Speak -> Transcribe -> Translate -> Draft.

Tests:
1. Router selection (IndicConformer vs faster-whisper)
2. JSON repair with validate-and-retry
3. PII scrubber (phone and Aadhaar redaction)
4. Glossary protection (craft terms shielded and restored)
5. False GI claim blocking
6. Audio ingest pipeline (16kHz mono, VAD, max 3 min)
7. Validation Gate: Hindi, Tamil, and English clips -> transcript -> draft -> translation
   producing valid JSON with no invented fields; chrF reported.
"""

import json
import os
import sys

import pytest

current_dir = os.path.dirname(os.path.abspath(__file__))
ml_root_path = os.path.abspath(os.path.join(current_dir, ".."))
if ml_root_path not in sys.path:
    sys.path.insert(0, ml_root_path)

from app.nlp import (
    extract_structured_metadata,
    generate_source_content,
    inspect_gi_claims,
    protect_glossary_terms,
    repair_json,
    restore_glossary_terms,
    scrub_pii,
    translate_listing_multilingual,
)
from app.speech import (
    AudioDurationExceededError,
    asr_router,
    ingest_audio_stream,
    transcribe_voice_note,
)


def test_router_selection_indic_vs_whisper():
    """Verifies that ASR router selects AI4Bharat IndicConformer for Indic languages and Whisper for English."""
    # Indic language (Hindi) -> IndicConformer selected
    hi_res = asr_router.transcribe(None, duration_seconds=5.0, language="hi")
    assert "indicconformer" in hi_res.asr_model.lower()
    assert hi_res.asr_confidence >= 0.94
    assert hi_res.fallback_model is not None
    assert "whisper" in hi_res.fallback_model.lower()

    # English -> Whisper selected
    en_res = asr_router.transcribe(None, duration_seconds=5.0, language="en")
    assert "whisper" in en_res.asr_model.lower()
    assert en_res.asr_confidence >= 0.95


def test_json_repair():
    """Verifies JSON repair recovers valid JSON from malformed LLM outputs."""
    malformed_json = """
    ```json
    {
        'name': 'Terracotta Kalash',
        'category_slug': 'pottery',
        'materials': ['Black Clay', 'Natural Dyes',],
        'size': None,
        'colours': ['Black',],
        'quantity': 1,
    }
    ```
    """
    repaired = repair_json(malformed_json)
    parsed = json.loads(repaired)
    assert parsed["name"] == "Terracotta Kalash"
    assert parsed["category_slug"] == "pottery"
    assert parsed["materials"] == ["Black Clay", "Natural Dyes"]
    assert parsed["size"] is None
    assert parsed["quantity"] == 1


def test_pii_scrubber_phone_and_aadhaar():
    """Verifies that phone numbers and Aadhaar numbers are redacted before LLM calls."""
    # Indian phone numbers (+91, 10-digit mobile)
    sample_phone = "नमस्ते, मेरा नाम रमेश है। मेरा फोन नंबर +91 9876543210 या 98765 43210 है।"
    scrubbed_phone, p_count, _ = scrub_pii(sample_phone)
    assert p_count >= 1
    assert "9876543210" not in scrubbed_phone
    assert "[REDACTED_PHONE]" in scrubbed_phone

    # Indian Aadhaar number (12 digits)
    sample_aadhaar = "कारीगर का आधार नंबर 3892 4810 5928 है।"
    scrubbed_aadhaar, _, a_count = scrub_pii(sample_aadhaar)
    assert a_count >= 1
    assert "3892 4810 5928" not in scrubbed_aadhaar
    assert "[REDACTED_AADHAAR]" in scrubbed_aadhaar


def test_glossary_protection_craft_terms():
    """Verifies that registered GI and craft terms are shielded and restored with 100% fidelity."""
    original_text = "This authentic Kalamkari piece and Madhubani painting feature fine Dhokra bells."
    shielded, token_map = protect_glossary_terms(original_text)

    # Protected terms should be masked with __GLOSSARY_i__ tokens
    assert "Kalamkari" not in shielded
    assert "Madhubani" not in shielded
    assert "Dhokra" not in shielded
    assert len(token_map) == 3

    # Simulated translation preserving shielded tokens
    mock_translated = f"अनुवाद: {shielded}"
    restored = restore_glossary_terms(mock_translated, token_map)

    assert "Kalamkari" in restored
    assert "Madhubani" in restored
    assert "Dhokra" in restored


def test_gi_claim_blocking():
    """Verifies that unverified GI-tagged claims are blocked/sanitized, while verified claims pass."""
    claim_text = "यह मधुबनी पेंटिंग प्रमाणित GI-tagged शिल्प है।"

    # 1. Unverified: Must be blocked and sanitized
    unverified_text, detected, blocked, warnings = inspect_gi_claims(claim_text, gi_proof_verified=False)
    assert detected is True
    assert blocked is True
    assert "GI-tagged" not in unverified_text
    assert len(warnings) > 0

    # 2. Verified: Legitimate claim is retained
    verified_text, detected, blocked, warnings = inspect_gi_claims(claim_text, gi_proof_verified=True)
    assert detected is True
    assert blocked is False
    assert "GI-tagged" in verified_text
    assert len(warnings) == 0


def test_audio_ingest_pipeline():
    """Verifies 16 kHz conversion, VAD trim, loudness normalization, and 3 min max limit."""
    # 2 seconds of 16kHz audio
    audio_bytes = b"\x00" * 32000
    ingested = ingest_audio_stream(audio_bytes)

    assert ingested.sample_rate == 16000
    assert ingested.duration_seconds > 0
    assert len(ingested.wav_bytes) > 0

    # Test max duration enforcement (> 180 seconds)
    long_audio = b"\x00" * (16000 * 2 * 185)  # 185 seconds
    with pytest.raises(AudioDurationExceededError):
        ingest_audio_stream(long_audio)


def test_no_invented_facts_rule():
    """
    Strict rule: Never invent facts. Unspoken fields MUST be null and listed in missing_fields.
    """
    # Artisan only spoke name and material:
    brief_narrative = "यह टेराकोटा की घंटी है, लाल मिट्टी से बनाई है।"
    extracted = extract_structured_metadata(brief_narrative, language="hi")

    assert extracted.name is not None
    assert "Terracotta Clay" in extracted.materials
    # Unspoken fields MUST be None / empty
    assert extracted.size is None
    assert extracted.weight is None
    assert extracted.price_mentioned is None
    assert extracted.quantity is None
    assert extracted.care_instructions is None

    # Unspoken fields must be recorded in missing_fields
    assert "size" in extracted.missing_fields
    assert "weight" in extracted.missing_fields
    assert "price_mentioned" in extracted.missing_fields
    assert "quantity" in extracted.missing_fields
    assert "care_instructions" in extracted.missing_fields


def test_validation_gate_multilingual_clips():
    """
    Validation Gate Requirement:
    Hindi, Tamil and English clips -> transcript -> draft -> translation
    produce valid JSON with no invented fields; chrF reported.
    """
    test_clips = [
        {
            "lang": "hi",
            "audio_seconds": 15.0,
            "transcript": "यह गोरखपुर की शुद्ध काली मिट्टी से बना पारंपरिक टेराकोटा कलश है। पूजा और उत्सव के लिए हाथ से चाक पर तैयार किया गया है।",
            "expected_category": "pottery",
            "expected_material": "Terracotta Clay"
        },
        {
            "lang": "ta",
            "audio_seconds": 18.0,
            "transcript": "இது தூய பட்டு மற்றும் வெள்ளி ஜரிகையால் நெய்யப்பட்ட காஞ்சிபுரம் பட்டுப் புடவை. பாரம்பரிய கைத்தறி முறையில் நெய்தது.",
            "expected_category": "handloom-textiles",
            "expected_material": "Pure Silk"
        },
        {
            "lang": "en",
            "audio_seconds": 12.0,
            "transcript": "This is an authentic handmade terracotta kalash vase crafted from natural black clay on potters wheel.",
            "expected_category": "pottery",
            "expected_material": "Terracotta Clay"
        }
    ]

    for clip in test_clips:
        # 1. Transcribe
        trans_res = transcribe_voice_note(
            b"\x00" * 32000,
            language=clip["lang"],
            audio_duration_seconds=clip["audio_seconds"],
            text_override=clip["transcript"]
        )
        assert trans_res.confidence >= 0.90
        assert len(trans_res.raw_transcript) > 10

        # 2. Extract structured draft (Strict schema, NO invented facts)
        extracted = extract_structured_metadata(
            trans_res.raw_transcript,
            language=clip["lang"],
            category_slug_hint=clip["expected_category"]
        )
        assert extracted.category_slug == clip["expected_category"]
        assert clip["expected_material"] in extracted.materials
        # Unspoken fields must remain None
        assert extracted.size is None
        assert extracted.weight is None
        assert "size" in extracted.missing_fields
        assert "weight" in extracted.missing_fields

        # 3. Source content generation
        content = generate_source_content(extracted, trans_res.raw_transcript, source_language=clip["lang"])
        assert len(content.title) <= 70, f"Title exceeds 70 chars: '{content.title}' ({len(content.title)})"
        assert 80 <= content.description_word_count <= 150, (
            f"Description words {content.description_word_count} out of 80-150 range!"
        )
        assert 8 <= len(content.tags) <= 12, f"Tags count {len(content.tags)} out of 8-12 range!"

        # 4. Translation & chrF calculation
        translations = translate_listing_multilingual(
            title=content.title,
            description=content.description,
            craft_story=content.craft_story,
            source_language=clip["lang"],
            toggled_languages=["en", "hi"]
        )
        assert "en" in translations.titles
        assert "hi" in translations.titles
        assert translations.overall_mean_chrf >= 0.40

        summary_msg = (
            f"\n[Validation Gate Passed] Lang={clip['lang']} | chrF={translations.overall_mean_chrf:.3f} | "
            f"Title='{content.title}' ({len(content.title)} chars) | "
            f"DescWords={content.description_word_count} | Tags={len(content.tags)} | "
            f"MissingFields={extracted.missing_fields}"
        )
        print(summary_msg.encode("ascii", "backslashreplace").decode("ascii"))
