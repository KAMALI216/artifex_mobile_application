"""
API Tests for Phase 5 Endpoints:
- POST /v1/voice/transcribe
- POST /v1/catalog/draft
- GET /v1/ai-jobs/{id}
Verifies persistence to voice_notes, ai_jobs, and products (status=draft, ai_generated=true).
"""

import pytest
from httpx import AsyncClient

from src.database import memory_db


@pytest.mark.asyncio
async def test_post_voice_transcribe_persists_to_voice_notes_and_ai_jobs(
    client: AsyncClient,
    artisan_auth_headers: dict
):
    """
    POST /v1/voice/transcribe
    Verifies audio ingest, LID, ASR routing, and persistence to voice_notes & ai_jobs.
    """
    payload = {
        "preferred_language": "hi",
        "text_override": "यह गोरखपुर की शुद्ध काली मिट्टी से बना पारंपरिक टेराकोटा कलश है।",
    }
    response = await client.post("/v1/voice/transcribe", json=payload, headers=artisan_auth_headers)
    assert response.status_code == 200

    data = response.json()["data"]
    assert "id" in data
    assert "transcript" in data
    assert data["detected_language"] == "hi"
    assert data["asr_confidence"] >= 0.90
    assert "indicconformer" in data["asr_model"].lower()

    voice_note_id = data["id"]

    # Verify voice_notes persistence
    assert voice_note_id in memory_db.voice_notes
    persisted_note = memory_db.voice_notes[voice_note_id]
    assert persisted_note["transcript"] == data["transcript"]
    assert persisted_note["asr_model"] == data["asr_model"]

    # Verify ai_jobs persistence
    ai_jobs = list(memory_db.ai_jobs.values())
    asr_jobs = [j for j in ai_jobs if j.get("type") == "asr"]
    assert len(asr_jobs) >= 1
    assert asr_jobs[-1]["status"] == "succeeded"
    assert asr_jobs[-1]["confidence"] == data["asr_confidence"]


@pytest.mark.asyncio
async def test_post_catalog_draft_persists_draft_and_ai_job(
    client: AsyncClient,
    artisan_auth_headers: dict
):
    """
    POST /v1/catalog/draft
    Verifies:
    1. Strict schema extraction with NO invented fields
    2. Title <= 70 chars, description 80-150 words, 8-12 tags
    3. Multilingual translations (en + hi listings) with chrF reported
    4. Persists to products with status='draft' and ai_generated=True
    5. Persists to ai_jobs with prompt hash, tokens, and latency
    """
    # First create voice note
    vn_payload = {
        "preferred_language": "hi",
        "text_override": "यह गोरखपुर की काली मिट्टी से हाथ से चाक पर बनाया गया टेराकोटा कलश है। पूजा और सजावट के लिए उपयोगी है।",
    }
    vn_res = await client.post("/v1/voice/transcribe", json=vn_payload, headers=artisan_auth_headers)
    assert vn_res.status_code == 200
    vn_id = vn_res.json()["data"]["id"]

    # Call draft generation
    draft_payload = {
        "voice_note_id": vn_id,
        "source_language": "hi",
        "category_slug": "pottery",
        "toggled_languages": ["en", "hi"],
        "gi_proof_verified": False,
    }
    draft_res = await client.post("/v1/catalog/draft", json=draft_payload, headers=artisan_auth_headers)
    assert draft_res.status_code == 201

    data = draft_res.json()["data"]
    product_id = data["product_id"]

    # Check required fields
    assert data["status"] == "draft"
    assert data["ai_generated"] is True
    assert data["source_language"] == "hi"

    # Check title constraints (<= 70 chars)
    hi_title = data["titles"]["hi"]
    assert len(hi_title) <= 70

    # Check description constraints (80-150 words)
    hi_desc = data["descriptions"]["hi"]
    desc_words = len(hi_desc.split())
    assert 80 <= desc_words <= 150

    # Check tags constraint (8-12 tags)
    assert 8 <= len(data["tags"]) <= 12

    # Check no invented facts (unspoken fields must be null & in missing_fields)
    extracted = data["extracted_metadata"]
    assert extracted["size"] is None
    assert extracted["weight"] is None
    assert "size" in data["missing_fields"]
    assert "weight" in data["missing_fields"]

    # Check chrF score reported
    assert data["overall_mean_chrf"] >= 0.40

    # Verify products persistence
    assert product_id in memory_db.products
    persisted_prod = memory_db.products[product_id]
    assert persisted_prod["status"] == "draft"
    assert persisted_prod["ai_generated"] is True
    assert persisted_prod["price_inr"] > 0

    # Verify ai_jobs persistence
    ai_job_id = data["ai_job_id"]
    assert ai_job_id in memory_db.ai_jobs
    job = memory_db.ai_jobs[ai_job_id]
    assert job["status"] == "succeeded"
    assert "prompt_hash" in job["input"]
    assert "prompt_tokens" in job["input"]
    assert "completion_tokens" in job["output"]
    assert job["latency_ms"] >= 0

    # GET /v1/ai-jobs/{id}
    job_res = await client.get(f"/v1/ai-jobs/{ai_job_id}")
    assert job_res.status_code == 200
    assert job_res.json()["data"]["id"] == ai_job_id
    assert job_res.json()["data"]["status"] in ["succeeded", "queued"]
