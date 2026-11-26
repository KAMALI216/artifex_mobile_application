"""
Unit and integration tests for Structured Craft Field Extraction & Voice Router.
"""

import pytest
from httpx import AsyncClient

from src.services.craft_extractor import extract_craft_field_structured
from src.services.craft_knowledge import craft_rag


def test_craft_rag_retrieval():
    results = craft_rag.retrieve_context("Terracotta Kalash handmade with clay", top_k=2)
    assert len(results) > 0
    top_entity, score = results[0]
    assert "terracotta" in top_entity.name_en.lower() or "kalash" in top_entity.name_en.lower()
    assert score > 0.5


def test_craft_field_structured_fallback():
    res = extract_craft_field_structured(
        raw_transcript="this is a Handcrafted Terracotta Water Pot",
        field_or_step=1,
        language="en"
    )
    assert res.field == "product_name"
    assert "Terracotta" in res.value
    assert res.confidence >= 0.85


@pytest.mark.asyncio
async def test_extract_field_api_endpoint(client: AsyncClient, artisan_auth_headers: dict):
    payload = {
        "text_transcript": "Handmade red clay terracotta pot with natural painted carvings",
        "field": "product_name",
        "language": "en"
    }
    response = await client.post("/v1/voice/extract-field", json=payload, headers=artisan_auth_headers)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["field"] == "product_name"
    assert "terracotta" in data["value"].lower() or "clay" in data["value"].lower()
    assert data["confidence"] > 0.5
