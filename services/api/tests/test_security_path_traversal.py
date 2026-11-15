"""
Security, OWASP Defenses & Path-Traversal Pytest Suite.
File: services/api/tests/test_security_path_traversal.py
"""

import pytest
from httpx import AsyncClient


# -----------------------------------------------------------------------------
# 1. Path-Traversal & File Upload Validation Tests
# -----------------------------------------------------------------------------

@pytest.mark.asyncio
@pytest.mark.parametrize("traversal_name", [
    "../../etc/passwd",
    "..\\..\\windows\\system32\\cmd.exe",
    "test/../../sensitive_credentials.env",
    "..%2f..%2fetc%2fshadow",
    "%2e%2e%2fconfig.json",
    "subfolder/image.png",
    "\\absolute\\windows\\path.jpg",
    "/root/malicious.png",
    "image\x00.png",
])
async def test_upload_url_rejects_path_traversal(
    client: AsyncClient,
    artisan_auth_headers: dict,
    traversal_name: str,
):
    """Verifies that all directory traversal attempts in file_name return 400 Bad Request."""
    payload = {
        "bucket": "artifex-media",
        "file_name": traversal_name,
        "content_type": "image/jpeg",
        "file_size_bytes": 1024 * 500,  # 500 KB
    }
    resp = await client.post("/api/v1/catalog/upload-url", json=payload, headers=artisan_auth_headers)
    assert resp.status_code == 400
    assert "Invalid file_name" in resp.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize("disallowed_mime", [
    "application/x-msdownload",
    "application/x-sh",
    "text/html",
    "application/javascript",
    "application/x-php",
    "image/svg+xml",
    "application/octet-stream",
])
async def test_upload_url_rejects_disallowed_mime_types(
    client: AsyncClient,
    artisan_auth_headers: dict,
    disallowed_mime: str,
):
    """Verifies that unapproved MIME types (e.g. executables, scripts, SVGs) return 400 Bad Request."""
    payload = {
        "bucket": "artifex-media",
        "file_name": "sample.bin",
        "content_type": disallowed_mime,
        "file_size_bytes": 1024,
    }
    resp = await client.post("/api/v1/catalog/upload-url", json=payload, headers=artisan_auth_headers)
    assert resp.status_code == 400
    assert "Unsupported content_type" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_upload_url_rejects_unauthorized_bucket(
    client: AsyncClient,
    artisan_auth_headers: dict,
):
    """Verifies that requests to non-whitelisted storage buckets return 400 Bad Request."""
    payload = {
        "bucket": "system-secrets-backup",
        "file_name": "craft.jpg",
        "content_type": "image/jpeg",
    }
    resp = await client.post("/api/v1/catalog/upload-url", json=payload, headers=artisan_auth_headers)
    assert resp.status_code == 400
    assert "Unauthorized bucket" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_upload_url_rejects_oversized_payload(
    client: AsyncClient,
    artisan_auth_headers: dict,
):
    """Verifies that files exceeding MAX_UPLOAD_SIZE_BYTES (15MB) are rejected with 413."""
    payload = {
        "bucket": "artifex-media",
        "file_name": "heavy_video.jpg",
        "content_type": "image/jpeg",
        "file_size_bytes": 20 * 1024 * 1024,  # 20 MB > 15 MB limit
    }
    resp = await client.post("/api/v1/catalog/upload-url", json=payload, headers=artisan_auth_headers)
    assert resp.status_code == 413
    assert "exceeds maximum allowed" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_upload_url_valid_request_succeeds(
    client: AsyncClient,
    artisan_auth_headers: dict,
):
    """Verifies that a valid image upload request returns a signed upload URL with expiration policy."""
    payload = {
        "bucket": "artifex-media",
        "file_name": "handcrafted_terracotta_vase.jpg",
        "content_type": "image/jpeg",
        "file_size_bytes": 1024 * 800,  # 800 KB
        "expires_in_seconds": 900,
    }
    resp = await client.post("/api/v1/catalog/upload-url", json=payload, headers=artisan_auth_headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["bucket"] == "artifex-media"
    assert "storage_path" in data
    assert "upload_url" in data
    assert "handcrafted_terracotta_vase.jpg" in data["storage_path"]


# -----------------------------------------------------------------------------
# 2. Role-Based Access Control (RBAC) Security Tests
# -----------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_artisan_route_forbidden_for_buyer(
    client: AsyncClient,
    buyer_auth_headers: dict,
):
    """Verifies that a buyer role attempting to access an artisan-only pricing route is blocked with 403."""
    payload = {
        "materials": [
            {"name": "Terracotta Red Clay", "qty": 15.0, "unit": "kg", "unit_cost": 15.0}
        ],
        "labour_hours": 2.5,
        "labour_rate_hr": 105.0,
        "skill_level": 1,
        "packaging_cost": 50.0,
        "delivery_cost": 25.0,
        "desired_margin_pct": 25.0,
    }
    resp = await client.post("/v1/pricing/cost-sheet", json=payload, headers=buyer_auth_headers)
    assert resp.status_code == 403
    assert "Forbidden" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_buyer_route_forbidden_for_artisan(
    client: AsyncClient,
    artisan_auth_headers: dict,
):
    """Verifies that an artisan attempting to review a product returns 403 Forbidden."""
    review_payload = {
        "rating": 5,
        "comment": "Self review attempt",
    }
    resp = await client.post(
        "/api/v1/catalog/products/prod-001/reviews",
        json=review_payload,
        headers=artisan_auth_headers,
    )
    assert resp.status_code == 403
    assert "Forbidden" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_unauthenticated_requests_blocked(client: AsyncClient):
    """Verifies that endpoints requiring authentication reject unauthenticated requests with 401."""
    resp = await client.get("/api/v1/auth/me")
    assert resp.status_code == 401


# -----------------------------------------------------------------------------
# 3. OWASP Security Headers & Rate Limiting Headers
# -----------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_owasp_security_headers_present(client: AsyncClient):
    """Verifies that API responses contain standard OWASP hardening headers."""
    resp = await client.get("/health")
    assert resp.status_code == 200

    headers = resp.headers
    assert headers.get("X-Content-Type-Options") == "nosniff"
    assert headers.get("X-Frame-Options") == "DENY"
    assert headers.get("X-XSS-Protection") == "1; mode=block"
    assert "max-age=" in headers.get("Strict-Transport-Security", "")
    assert headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


@pytest.mark.asyncio
async def test_rate_limit_headers_injected(client: AsyncClient, artisan_auth_headers: dict):
    """Verifies that rate limit audit headers are returned on authenticated requests."""
    resp = await client.get("/api/v1/catalog/categories", headers=artisan_auth_headers)
    assert resp.status_code == 200
    assert "X-RateLimit-Limit" in resp.headers
    assert "X-RateLimit-Remaining" in resp.headers
