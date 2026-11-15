
"""
Tests for Catalog, Product Draft Creation, and Approval Lifecycles.
"""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_list_craft_categories(client: AsyncClient):
    resp = await client.get("/api/v1/catalog/categories")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert len(data) >= 5
    cat_names = [c["name_en"] for c in data]
    assert "Madhubani Painting" in cat_names
    assert "Channapatna Wooden Toys" in cat_names


@pytest.mark.asyncio
async def test_generate_upload_url(client: AsyncClient, artisan_auth_headers: dict):
    req_body = {
        "bucket": "artifex-media",
        "file_name": "craft_photo.jpg",
        "content_type": "image/jpeg"
    }
    resp = await client.post("/api/v1/catalog/upload-url", json=req_body, headers=artisan_auth_headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert "upload_url" in data
    assert "storage_path" in data
    assert data["bucket"] == "artifex-media"


@pytest.mark.asyncio
async def test_create_and_approve_product_draft(client: AsyncClient, artisan_auth_headers: dict):
    # 1. Create Draft
    draft_payload = {
        "category_id": "11111111-1111-1111-1111-111111111101",
        "raw_image_url": "raw/user-1/photo.jpg",
        "raw_audio_url": "raw/user-1/audio.m4a",
        "artisan_language": "hi",
        "estimated_hours": 10.0,
        "material_cost": 300.0,
        "materials": ["Tussar Silk", "Natural Dyes"]
    }
    create_resp = await client.post("/api/v1/catalog/products", json=draft_payload, headers=artisan_auth_headers)
    assert create_resp.status_code == 202
    created = create_resp.json()["data"]
    product_id = created["id"]
    assert created["status"] == "draft_processing"
    assert created["estimated_hours"] == 10.0
    assert created["price"] > 1000.0  # Bottom-up price includes fair wage
    assert created["pricing"]["labor_cost"] == 950.0  # 10h * 95 INR

    # 2. Get Product Detail
    get_resp = await client.get(f"/api/v1/catalog/products/{product_id}", headers=artisan_auth_headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["data"]["id"] == product_id

    # 3. Approve Draft
    approve_payload = {
        "final_title": "Madhubani Silk Stole with Sun God Motif",
        "final_description": "Hand-painted with natural vegetable pigments on pure tussar silk.",
        "final_price": 1650.0,
        "use_enhanced_image": True,
        "min_wholesale_quantity": 5,
        "wholesale_discount_pct": 12.0,
        "stock_quantity": 8
    }
    approve_resp = await client.post(
        f"/api/v1/catalog/products/{product_id}/approve",
        json=approve_payload,
        headers=artisan_auth_headers
    )
    assert approve_resp.status_code == 200
    approved = approve_resp.json()["data"]
    assert approved["status"] == "published"
    assert approved["title"] == "Madhubani Silk Stole with Sun God Motif"
    assert approved["price"] == 1650.0


@pytest.mark.asyncio
async def test_reject_product_draft(client: AsyncClient, artisan_auth_headers: dict):
    # Create draft
    draft_payload = {
        "category_id": "11111111-1111-1111-1111-111111111102",
        "raw_image_url": "raw/user-1/toy.jpg",
        "estimated_hours": 3.0,
        "material_cost": 80.0
    }
    create_resp = await client.post("/api/v1/catalog/products", json=draft_payload, headers=artisan_auth_headers)
    product_id = create_resp.json()["data"]["id"]

    # Reject
    reject_resp = await client.post(
        f"/api/v1/catalog/products/{product_id}/reject",
        json={"reason": "revert_enhancement", "revert_to_raw_image": True},
        headers=artisan_auth_headers
    )
    assert reject_resp.status_code == 200
