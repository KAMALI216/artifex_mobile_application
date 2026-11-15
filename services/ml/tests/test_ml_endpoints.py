"""
Integration Tests for ML Service REST Endpoints.
"""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_ml_health_endpoint(client: AsyncClient):
    resp = await client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"
    assert data["service"] == "artifex-ml"


@pytest.mark.asyncio
async def test_ml_version_endpoint(client: AsyncClient):
    resp = await client.get("/version")
    assert resp.status_code == 200
    data = resp.json()
    assert data["version"] == "1.0.0"
    assert data["service"] == "artifex-ml"


@pytest.mark.asyncio
async def test_ml_request_id_middleware(client: AsyncClient):
    custom_req_id = "ml-req-id-5678"
    resp = await client.get("/health", headers={"X-Request-ID": custom_req_id})
    assert resp.status_code == 200
    assert resp.headers.get("X-Request-ID") == custom_req_id


@pytest.mark.asyncio
async def test_enhance_image_endpoint(client: AsyncClient):
    resp = await client.post("/api/v1/ml/enhance-image", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["passed"] is True
    assert data["composite_score"] > 0.5
    assert data["auto_reverted"] is False
    assert "Zero-DCE" in data["model_name"]


@pytest.mark.asyncio
async def test_transcribe_audio_endpoint(client: AsyncClient):
    payload = {
        "language": "hi",
        "audio_duration_seconds": 8.5
    }
    resp = await client.post("/api/v1/ml/transcribe-audio", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "hi"
    assert len(data["raw_transcript"]) > 0
    assert len(data["english_translation"]) > 0
    assert data["duration_seconds"] == 8.5


@pytest.mark.asyncio
async def test_pricing_recommendation_endpoint(client: AsyncClient):
    payload = {
        "material_cost": 350.0,
        "labor_hours": 10.0,
        "hourly_wage": 95.0,
        "complexity_factor": 1.2,
        "gi_tagged": True,
        "craft_name": "Madhubani Painting"
    }
    resp = await client.post("/api/v1/ml/pricing-recommendation", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["recommended_price"] >= 1300.0
    assert data["breakdown"]["labor_cost"] == 950.0
    assert len(data["shap_contributions"]) >= 3
    assert len(data["wholesale_tiers"]) == 3


@pytest.mark.asyncio
async def test_generate_embedding_endpoint(client: AsyncClient):
    payload = {
        "text": "Handmade Madhubani Tree of Life silk stole"
    }
    resp = await client.post("/api/v1/ml/generate-embedding", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["dimensions"] == 512
    assert len(data["embedding"]) == 512


@pytest.mark.asyncio
async def test_process_draft_pipeline_endpoint(client: AsyncClient):
    payload = {
        "product_id": "33333333-3333-3333-3333-333333333301",
        "category_id": "11111111-1111-1111-1111-111111111101",
        "craft_type": "Madhubani Painting",
        "language": "hi",
        "hours": 14.0,
        "material_cost": 400.0,
        "materials": ["Tussar Silk", "Indigo", "Turmeric"]
    }
    resp = await client.post("/api/v1/ml/process-draft", json=payload)
    assert resp.status_code == 200
    res_json = resp.json()
    assert res_json["success"] is True
    pipeline_data = res_json["data"]
    assert pipeline_data["status"] == "ready_for_review"
    assert pipeline_data["fidelity"]["passed"] is True
    assert "Madhubani" in pipeline_data["story"]["title"]
    assert pipeline_data["pricing"]["recommended_price"] > 1500.0
    assert len(pipeline_data["embedding"]) == 512
