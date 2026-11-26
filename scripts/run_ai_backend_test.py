"""
Runner for Artifex Backend AI Endpoints Integration Tests.
"""
import os
import sys

# Add virtual environment site-packages if running with global python
api_site_packages = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "services", "api", ".venv", "Lib", "site-packages"))
ml_site_packages = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "services", "ml", ".venv", "Lib", "site-packages"))
if os.path.exists(api_site_packages) and api_site_packages not in sys.path:
    sys.path.insert(0, api_site_packages)
if os.path.exists(ml_site_packages) and ml_site_packages not in sys.path:
    sys.path.insert(0, ml_site_packages)

# Add services/api and services/ml to sys.path
api_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "services", "api"))
ml_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "services", "ml"))
if api_dir not in sys.path:
    sys.path.insert(0, api_dir)
if ml_dir not in sys.path:
    sys.path.insert(0, ml_dir)

from fastapi.testclient import TestClient
from src.main import app

client = TestClient(app)

print("=" * 60)
print("RUNNING BACKEND AI ENDPOINT INTEGRATION TESTS")
print("=" * 60)

# Test 1: GET /ai/health
print("\n[1] Testing GET /ai/health...")
resp = client.get("/ai/health")
assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
data = resp.json()
assert data["success"] is True
assert data["data"]["status"] == "healthy"
print("  PASS - AI Health Status:", data["data"])

# Test 2: POST /ai/product-description
print("\n[2] Testing POST /ai/product-description...")
payload = {
    "name": "Jaipur Blue Pottery Floral Vase",
    "category": "Blue Pottery",
    "materials": "Quartz stone powder, natural cobalt oxide",
    "dimensions": "12x6x6 inches",
    "price": 1850.0,
    "notes": "Wheel-thrown and hand-painted by master artisans in Jaipur"
}
resp = client.post("/ai/product-description", json=payload)
assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
body = resp.json()
assert body["success"] is True
assert len(body["data"]["title"]) <= 70
assert len(body["data"]["description"]) > 20
assert isinstance(body["data"]["tags"], list)
print("  PASS - Generated Description:", body["data"]["title"], f"({body['data']['provider']})")

# Test 3: POST /ai/improve-description
print("\n[3] Testing POST /ai/improve-description...")
payload = {
    "description": "Clay elephant pot. Handmade by local potter. Good for living room.",
    "language": "en"
}
resp = client.post("/ai/improve-description", json=payload)
assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
body = resp.json()
assert body["success"] is True
assert "improved_description" in body["data"]
print("  PASS - Improved Description:", body["data"]["improved_description"][:80], f"... ({body['data']['provider']})")

# Test 4: POST /ai/translate
print("\n[4] Testing POST /ai/translate...")
payload = {
    "text": "Handcrafted Terracotta Vase",
    "source_language": "en",
    "target_language": "hi"
}
resp = client.post("/ai/translate", json=payload)
assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
body = resp.json()
assert body["success"] is True
print("  PASS - Translated:", body["data"]["translated_text"], f"({body['data']['provider']})")

# Test 5: POST /ai/transcribe
print("\n[5] Testing POST /ai/transcribe...")
dummy_wav = b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x80>\x00\x00\x00}\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00"
import base64
payload = {
    "audio_base64": base64.b64encode(dummy_wav).decode("utf-8"),
    "mime_type": "audio/wav",
    "language": "hi"
}
resp = client.post("/ai/transcribe", json=payload)
assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
body = resp.json()
assert body["success"] is True
print("  PASS - Transcript:", body["data"]["transcript"][:60], f"({body['data']['provider']})")

# Test 6: POST /ai/enhance-image
print("\n[6] Testing POST /ai/enhance-image...")
resp = client.post("/ai/enhance-image", json={"background_style": "neutral_cream"})
assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
body = resp.json()
assert body["success"] is True
print("  PASS - Image Enhanced: Fidelity Score =", body["data"]["fidelity_score"], f"({body['data']['provider']})")

# Test 7: POST /catalog/draft (Main catalog multimodal generation)
print("\n[7] Testing POST /catalog/draft...")
draft_payload = {
    "raw_transcript": "यह गोरखपुर की शुद्ध काली मिट्टी से बना पारंपरिक टेराकोटा कलश है।",
    "source_language": "hi",
    "toggled_languages": ["en", "hi", "ta"]
}
resp = client.post("/catalog/draft", json=draft_payload)
assert resp.status_code == 201, f"Expected 201, got {resp.status_code}: {resp.text}"
draft_data = resp.json()["data"]
assert draft_data["ai_generated"] is True
assert "descriptions" in draft_data
print("  PASS - Catalog Draft Generated:", draft_data["titles"]["en"] if "en" in draft_data["titles"] else draft_data["titles"])

print("\n" + "=" * 60)
print("ALL BACKEND AI TESTS PASSED!")
print("=" * 60)
