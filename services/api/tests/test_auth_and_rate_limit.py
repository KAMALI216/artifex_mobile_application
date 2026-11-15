"""
Tests for Authentication, Profiles, Informed Consent, and Rate Limiting.
"""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    resp = await client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"
    assert data["service"] == "artifex-api"


@pytest.mark.asyncio
async def test_version_check(client: AsyncClient):
    resp = await client.get("/version")
    assert resp.status_code == 200
    data = resp.json()
    assert data["version"] == "1.0.0"
    assert data["service"] == "artifex-api"


@pytest.mark.asyncio
async def test_request_id_middleware(client: AsyncClient):
    custom_req_id = "test-req-id-12345"
    resp = await client.get("/health", headers={"X-Request-ID": custom_req_id})
    assert resp.status_code == 200
    assert resp.headers.get("X-Request-ID") == custom_req_id


@pytest.mark.asyncio
async def test_unauthorized_without_token(client: AsyncClient):
    resp = await client.get("/api/v1/auth/me")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_my_profile_artisan(client: AsyncClient, artisan_auth_headers: dict):
    resp = await client.get("/api/v1/auth/me", headers=artisan_auth_headers)
    assert resp.status_code == 200
    res_json = resp.json()
    assert res_json["success"] is True
    assert res_json["data"]["role"] == "artisan"
    assert res_json["data"]["name"] == "Lakshmi Devi"


@pytest.mark.asyncio
async def test_update_profile(client: AsyncClient, artisan_auth_headers: dict):
    update_data = {
        "region": "Madhubani, Bihar",
        "craft_specialty": "Mithila Painting"
    }
    resp = await client.put("/api/v1/auth/profile", json=update_data, headers=artisan_auth_headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["region"] == "Madhubani, Bihar"
    assert data["craft_specialty"] == "Mithila Painting"


@pytest.mark.asyncio
async def test_record_ai_consent(client: AsyncClient, artisan_auth_headers: dict):
    consent_data = {
        "consent_type": "ai_multimodal_processing",
        "granted": True,
        "language": "hi",
        "device_info": "Redmi 9A, Android 11"
    }
    resp = await client.post("/api/v1/auth/consent", json=consent_data, headers=artisan_auth_headers)
    assert resp.status_code == 201
    data = resp.json()["data"]
    assert data["granted"] is True
    assert data["language"] == "hi"
    assert "id" in data


@pytest.mark.asyncio
async def test_rate_limiting_enforcement(client: AsyncClient):
    from src.middleware.rate_limit import TokenBucket
    # Create small bucket to quickly test rate limiting
    tb = TokenBucket(capacity=2, refill_rate=0.1)
    assert tb.consume(1) is True
    assert tb.consume(1) is True
    assert tb.consume(1) is False
