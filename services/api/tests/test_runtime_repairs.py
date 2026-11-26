import base64
import time
import jwt
import pytest
from fastapi.testclient import TestClient

from src.main import app
from src.config import get_settings
from src.database import memory_db

client = TestClient(app)

def test_jwt_auth_valid_hs256_artisan_and_buyer():
    settings = get_settings()
    now = int(time.time())

    # Generate valid HS256 tokens signed with SUPABASE_JWT_SECRET
    artisan_token = jwt.encode(
        {
            "sub": "2ddb8831-74ca-4791-9000-465ad36b26e2",
            "aud": "authenticated",
            "role": "authenticated",
            "user_metadata": {"role": "artisan", "name": "Kamali Devi"},
            "exp": now + 3600,
            "iat": now,
        },
        settings.SUPABASE_JWT_SECRET,
        algorithm="HS256",
    )

    buyer_token = jwt.encode(
        {
            "sub": "b4ec04e3-70e8-41f4-bf73-6a274f484d7d",
            "aud": "authenticated",
            "role": "authenticated",
            "user_metadata": {"role": "buyer", "name": "Jesse Buyer"},
            "exp": now + 3600,
            "iat": now,
        },
        settings.SUPABASE_JWT_SECRET,
        algorithm="HS256",
    )

    # 1. Artisan offers endpoint
    artisan_resp = client.get("/offers/artisan", headers={"Authorization": f"Bearer {artisan_token}"})
    assert artisan_resp.status_code == 200
    art_data = artisan_resp.json()
    assert art_data["success"] is True
    assert isinstance(art_data["data"], list)

    # 2. Buyer offers endpoint
    buyer_resp = client.get("/offers/buyer", headers={"Authorization": f"Bearer {buyer_token}"})
    assert buyer_resp.status_code == 200
    buy_data = buyer_resp.json()
    assert buy_data["success"] is True
    assert isinstance(buy_data["data"], list)


def test_jwt_auth_malformed_and_invalid_tokens_return_401_not_500():
    # 1. Garbage token
    r1 = client.get("/offers/artisan", headers={"Authorization": "Bearer not-a-valid-token"})
    assert r1.status_code == 401
    assert "Invalid credentials" in r1.json()["detail"] or "Invalid token" in r1.json()["detail"]

    # 2. Token claiming ES256 / asymmetric with no valid key
    # Ensure it returns 401 instead of crashing with ValueError: Unable to load PEM file
    fake_es256_header = base64.urlsafe_b64encode(b'{"alg":"ES256","typ":"JWT"}').decode().rstrip("=")
    fake_payload = base64.urlsafe_b64encode(b'{"sub":"user-1","aud":"authenticated","exp":9999999999}').decode().rstrip("=")
    fake_signature = base64.urlsafe_b64encode(b'bogus-signature-bytes').decode().rstrip("=")
    es256_token = f"{fake_es256_header}.{fake_payload}.{fake_signature}"

    r2 = client.get("/offers/artisan", headers={"Authorization": f"Bearer {es256_token}"})
    assert r2.status_code == 401
    # Crucial: MUST NOT be HTTP 500!
    assert r2.status_code != 500

    # 3. Expired token
    settings = get_settings()
    expired_token = jwt.encode(
        {
            "sub": "user-expired",
            "aud": "authenticated",
            "role": "artisan",
            "exp": int(time.time()) - 100,
        },
        settings.SUPABASE_JWT_SECRET,
        algorithm="HS256",
    )
    r3 = client.get("/offers/artisan", headers={"Authorization": f"Bearer {expired_token}"})
    assert r3.status_code == 401
    assert "expired" in r3.json()["detail"].lower()


def test_cooperative_shares_demo_endpoints():
    # 1. Share-demo-001 respond (accept)
    resp1 = client.post(
        "/api/v1/cooperative/artisan/shares/share-demo-001/respond",
        json={"action": "accept", "accepted_qty": 125, "notes": "Kiln capacity reserved"}
    )
    assert resp1.status_code == 200
    d1 = resp1.json()["data"]
    assert d1["share_id"] == "share-demo-001"
    assert d1["status"] == "accepted"
    assert d1["accepted_qty"] == 125

    # 2. Share-demo-002 progress update
    resp2 = client.post(
        "/api/v1/cooperative/artisan/shares/share-demo-002/progress",
        json={"progress_pct": 75, "notes": "Embroidery completed"}
    )
    assert resp2.status_code == 200
    d2 = resp2.json()["data"]
    assert d2["share_id"] == "share-demo-002"
    assert d2["progress_pct"] == 75
    assert d2["status"] == "in_production"

    # 3. Non-existent share returns HTTP 404
    resp_404 = client.post(
        "/api/v1/cooperative/artisan/shares/non-existent-share-999/respond",
        json={"action": "accept"}
    )
    assert resp_404.status_code == 404
    assert "not found" in resp_404.json()["detail"].lower()
