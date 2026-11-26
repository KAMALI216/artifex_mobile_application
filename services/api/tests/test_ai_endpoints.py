"""
Unit and Integration Tests for Artifex Centralized AI Endpoints.
Tests:
- GET /ai/health
- POST /ai/product-description
- POST /ai/improve-description
- POST /ai/translate
- POST /ai/transcribe
- POST /ai/enhance-image
"""

import base64
try:
    import pytest
except ImportError:
    pytest = None
from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def test_ai_health_endpoint():
    resp = client.get("/ai/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["data"]["status"] == "healthy"
    assert "gemini" in data["data"]
    assert "opencode" in data["data"]
    assert data["data"]["gemini"]["configured"] is True


def test_generate_product_description_endpoint():
    payload = {
        "name": "Jaipur Blue Pottery Floral Vase",
        "category": "Blue Pottery",
        "materials": "Quartz stone powder, natural cobalt oxide",
        "dimensions": "12x6x6 inches",
        "price": 1850.0,
        "notes": "Wheel-thrown and hand-painted by master artisans in Jaipur"
    }
    resp = client.post("/ai/product-description", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "title" in res_data
    assert len(res_data["title"]) <= 70
    assert len(res_data["description"]) > 20
    assert isinstance(res_data["tags"], list)
    assert len(res_data["tags"]) >= 4
    assert res_data["provider"] in ["gemini", "opencode", "local_heuristic"]


def test_improve_description_endpoint():
    payload = {
        "description": "Clay elephant pot. Handmade by local potter. Good for living room.",
        "language": "en"
    }
    resp = client.post("/ai/improve-description", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "improved_description" in res_data
    assert len(res_data["improved_description"]) > len(payload["description"])
    assert res_data["provider"] in ["gemini", "opencode", "local_heuristic"]


def test_translate_endpoint():
    payload = {
        "text": "Handcrafted Terracotta Vase",
        "source_language": "en",
        "target_language": "hi"
    }
    resp = client.post("/ai/translate", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "translated_text" in res_data
    assert len(res_data["translated_text"]) > 0


def test_transcribe_endpoint():
    # 1 second of dummy audio
    dummy_wav = b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x80>\x00\x00\x00}\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00"
    payload = {
        "audio_base64": base64.b64encode(dummy_wav).decode("utf-8"),
        "mime_type": "audio/wav",
        "language": "hi"
    }
    resp = client.post("/ai/transcribe", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "transcript" in res_data
    assert len(res_data["transcript"]) > 0


def test_enhance_image_endpoint():
    resp = client.post("/ai/enhance-image", json={"background_style": "neutral_cream"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "enhanced_image_base64" in res_data
    assert res_data["fidelity_score"] >= 0.80
    assert res_data["provider"] == "artifex_local_studio"


def test_ask_artifex_endpoint():
    payload = {
        "question": "What are my total sales and do I have low stock items?",
        "preferred_language": "en"
    }
    resp = client.post("/ai/ask-artifex", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "answer" in res_data
    assert len(res_data["answer"]) > 10
    assert "metrics" in res_data
    assert "products_count" in res_data["metrics"]
    assert "total_revenue" in res_data["metrics"]


def test_photo_to_rfq_endpoint():
    dummy_img_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    payload = {
        "image_base64": dummy_img_b64,
        "mime_type": "image/png"
    }
    resp = client.post("/ai/photo-to-rfq", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "craft_type" in res_data
    assert "title" in res_data
    assert "specifications" in res_data
    assert res_data["estimated_budget_unit"] > 0
    assert res_data["confidence"] > 0.5


def test_translate_auto_detection():
    payload = {
        "text": "பாரம்பரிய சுடுமண் குதிரை சிற்பம்",
        "source_language": "auto",
        "target_language": "en"
    }
    resp = client.post("/ai/translate", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    res_data = body["data"]
    assert "translated_text" in res_data
    assert len(res_data["translated_text"]) > 0
