"""
Unit Tests for Indic Speech, Translation, and Cultural Storytelling.
"""

from src.speech.transcriber import transcribe_voice_note
from src.speech.translator import translate_artisan_text
from src.story.generator import generate_story_and_metadata


def test_transcribe_voice_note_indic_languages():
    dummy_bytes = b"\x00" * 32000

    for lang in ["hi", "ta", "kn", "mr", "bn", "pa"]:
        res = transcribe_voice_note(dummy_bytes, language=lang, audio_duration_seconds=5.0)
        assert res.language == lang
        assert len(res.raw_transcript) > 10
        assert res.confidence >= 0.90
        assert res.duration_seconds == 5.0


def test_translation_preserves_cultural_craft_terms():
    hindi_text = "यह शुद्ध तसर रेशम पर प्राकृतिक रंगों से हाथ से बनाई गई मधुबनी पेंटिंग है।"
    res = translate_artisan_text(hindi_text, source_language="hi")

    assert res.target_language == "en"
    assert "Madhubani" in res.english_translation or "Tussar" in res.english_translation
    assert len(res.english_translation) > 20


def test_generate_story_and_metadata_structure():
    story = generate_story_and_metadata(
        craft_type="Channapatna Wooden Toys",
        transcript="Safe children toy made from ivory wood and colored with natural shellac and vegetable dyes.",
        hours=4.5,
        materials=["Ivory Wood", "Natural Shellac", "Turmeric Dye"]
    )

    assert "Channapatna" in story.title
    assert "Channapatna" in story.cultural_story
    assert len(story.materials_list) == 3
    assert story.estimated_hours == 4.5
    assert len(story.care_instructions) > 10
    assert story.confidence >= 0.85
