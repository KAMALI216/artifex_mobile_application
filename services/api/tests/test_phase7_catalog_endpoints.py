"""
Unit & Integration Tests for Phase 7 Catalog CRUD, Publish Flow, and Buyer Marketplace Endpoints.
File: services/api/tests/test_phase7_catalog_endpoints.py
"""

import base64
import os
import sys
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from src.config import get_settings
from src.database import memory_db
from src.main import app

client = TestClient(app)

ARTISAN_TOKEN = "test-token-artisan-1"
BUYER_TOKEN = "test-token-buyer-1"


@pytest.fixture(autouse=True)
def setup_test_catalog():
    """Seeds predictable test products and profiles into memory_db."""
    memory_db.clear()

    # Pre-seed artisan profile matching auth token sub
    artisan_id = "22222222-2222-2222-2222-222222222201"
    memory_db.profiles[artisan_id] = {
        "id": artisan_id,
        "phone": "+919876543210",
        "role": "artisan",
        "full_name": "Rameshwar Kumar",
        "language_preference": "hi",
    }

    # Pre-seed buyer profile matching auth token sub
    buyer_id = "22222222-2222-2222-2222-222222222204"
    memory_db.profiles[buyer_id] = {
        "id": buyer_id,
        "phone": "+919876543211",
        "role": "buyer",
        "full_name": "Anita Sharma",
        "language_preference": "en",
    }

    # Pre-seed 3 products: 2 published, 1 draft
    now = datetime.now(timezone.utc)
    cat_id = "11111111-1111-1111-1111-111111111105"  # Jaipur Blue Pottery

    # Published Product 1 (Terracotta Vase)
    memory_db.products["prod-pub-1"] = {
        "id": "prod-pub-1",
        "artisan_id": artisan_id,
        "category_id": cat_id,
        "status": "published",
        "title": {"en": "Handcrafted Terracotta Decorative Vase", "hi": "हस्तनिर्मित टेराकोटा सजावटी कलश"},
        "description": {"en": "Wheel-thrown terracotta clay vase from Gorakhpur cluster.", "hi": "गोरखपुर काली मिट्टी से चाक पर गढ़ा सुंदर कलश।"},
        "materials": ["Black Clay", "Natural Oxide Colors"],
        "price": 750.0,
        "price_inr": 750.0,
        "moq": 2,
        "stock_qty": 15,
        "lead_time_days": 5,
        "tags": ["terracotta", "pottery", "vase", "कलश"],
        "attributes": {"materials": ["Black Clay"], "size": "12x8 in", "technique": "Wheel Thrown"},
        "created_at": now,
        "updated_at": now,
    }

    # Published Product 2 (Blue Pottery Plate)
    memory_db.products["prod-pub-2"] = {
        "id": "prod-pub-2",
        "artisan_id": artisan_id,
        "category_id": cat_id,
        "status": "published",
        "title": {"en": "Jaipur Blue Pottery Floral Wall Plate", "hi": "जयपुर ब्लू पॉटरी फ्लोरल वॉल प्लेट"},
        "description": {"en": "Traditional quartz dough blue glazed decorative wall art.", "hi": "पारंपरिक क्वार्ट्ज जयपुर ब्लू पॉटरी भित्ति कला।"},
        "materials": ["Quartz", "Glass Powder", "Natural Gum"],
        "price": 1250.0,
        "price_inr": 1250.0,
        "moq": 1,
        "stock_qty": 8,
        "lead_time_days": 7,
        "tags": ["blue pottery", "jaipur", "wall plate"],
        "attributes": {"materials": ["Quartz"], "size": "10 in dia", "technique": "Glazed Pottery"},
        "created_at": now,
        "updated_at": now,
    }

    # Draft Product (Private to Artisan)
    memory_db.products["prod-draft-1"] = {
        "id": "prod-draft-1",
        "artisan_id": artisan_id,
        "category_id": cat_id,
        "status": "draft",
        "title": {"en": "Draft Terracotta Festive Diya Pack", "hi": "ड्राफ्ट टेराकोटा दीया पैक"},
        "description": {"en": "Unpublished festive diyas in progress.", "hi": "अप्रकाशित दीया पैक।"},
        "materials": ["Clay"],
        "price": 300.0,
        "price_inr": 300.0,
        "moq": 5,
        "stock_qty": 50,
        "lead_time_days": 3,
        "tags": ["diya", "festive"],
        "attributes": {"materials": ["Clay"]},
        "created_at": now,
        "updated_at": now,
    }

    # Precompute embeddings
    ml_src = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../services/ml/src"))
    if ml_src not in sys.path:
        sys.path.insert(0, ml_src)
    from embeddings.clip_embedder import clip_embedder
    for p in memory_db.products.values():
        t = p["title"].get("en", "")
        p["embedding"] = clip_embedder.embed_text(f"{t} {' '.join(p['materials'])}")


def test_publish_product_sets_published_and_computes_embedding():
    """Tests Approve & Publish flow when moderation is disabled."""
    get_settings().MODERATION_ENABLED = False

    resp = client.post(
        "/api/v1/catalog/products/prod-draft-1/publish",
        headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
        json={"final_price": 350.0, "stock_qty": 40, "moq": 5},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()["data"]
    assert data["status"] == "published"
    assert data["product_id"] == "prod-draft-1"
    assert data["ai_embedding_job_id"] is not None

    # Verify memory_db state
    p = memory_db.products["prod-draft-1"]
    assert p["status"] == "published"
    assert p["price_inr"] == 350.0
    assert len(p["embedding"]) == 512


def test_publish_product_with_moderation_flag_on_sets_pending_review():
    """Tests Approve & Publish flow when MODERATION_ENABLED is true."""
    get_settings().MODERATION_ENABLED = True

    try:
        resp = client.post(
            "/api/v1/catalog/products/prod-draft-1/publish",
            headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
            json={"final_price": 350.0},
        )
        assert resp.status_code == 200
        assert resp.json()["data"]["status"] == "pending_review"
    finally:
        get_settings().MODERATION_ENABLED = False


def test_update_duplicate_archive_and_bulk_actions():
    """Tests product CRUD actions: PUT, duplicate, archive, bulk actions."""
    # 1. Update product
    resp = client.put(
        "/api/v1/catalog/products/prod-pub-1",
        headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
        json={"price_inr": 820.0, "stock_qty": 20, "moq": 3},
    )
    assert resp.status_code == 200
    assert memory_db.products["prod-pub-1"]["price_inr"] == 820.0
    assert memory_db.products["prod-pub-1"]["stock_qty"] == 20

    # 2. Duplicate product
    resp_dup = client.post(
        "/api/v1/catalog/products/prod-pub-1/duplicate",
        headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
    )
    assert resp_dup.status_code == 201
    dup_id = resp_dup.json()["data"]["id"]
    assert memory_db.products[dup_id]["status"] == "draft"

    # 3. Archive product
    resp_arc = client.post(
        f"/api/v1/catalog/products/{dup_id}/archive",
        headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
    )
    assert resp_arc.status_code == 200
    assert memory_db.products[dup_id]["status"] == "archived"

    # 4. Bulk action: mark_out_of_stock
    resp_bulk = client.post(
        "/api/v1/catalog/products/bulk",
        headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
        json={"action": "mark_out_of_stock", "product_ids": ["prod-pub-1"]},
    )
    assert resp_bulk.status_code == 200
    assert memory_db.products["prod-pub-1"]["stock_qty"] == 0


def test_get_product_share_card_returns_deep_link_and_svg_qr():
    """Tests /products/{id}/share returns deep link, WhatsApp copy, and QR code SVG."""
    resp = client.get("/api/v1/catalog/products/prod-pub-1/share")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["deep_link"] == "artifex://product/prod-pub-1"
    assert "https://artifex.market/p/prod-pub-1" in data["web_url"]
    assert "whatsapp_text" in data
    assert "₹" in data["whatsapp_text"]
    assert "<svg" in data["qr_code_svg"]
    assert "</svg>" in data["qr_code_svg"]


def test_search_multilingual_hindi_query_finds_english_listings():
    """Validates that a Hindi search query ('कलश' or 'टेराकोटा') matches listings through stored translations."""
    resp = client.get(
        "/api/v1/catalog/search",
        params={"q": "टेराकोटा"},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()["data"]
    assert data["total"] >= 1
    found_ids = [item["id"] for item in data["items"]]
    assert "prod-pub-1" in found_ids
    assert data["latency_ms"] < 400.0


def test_search_drafts_invisible_to_buyers_rls_gate():
    """VALIDATION GATE: Draft products must NEVER be returned to general buyers in search results."""
    # Buyer performs wide search without filters
    resp = client.get(
        "/api/v1/catalog/search",
        headers={"Authorization": f"Bearer {BUYER_TOKEN}"},
        params={"q": "diya"},
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    found_ids = [item["id"] for item in data["items"]]
    assert "prod-draft-1" not in found_ids, "RLS FAILURE: Draft product leaked to buyer search!"


def test_search_visual_nearest_neighbours():
    """Validates visual search via image_base64."""
    # Create simple 10x10 base64 jpeg
    dummy_b64 = base64.b64encode(b"RIFFdummyimagebytesdataforvisualsearch1234567890").decode()
    resp = client.get(
        "/api/v1/catalog/search",
        params={"image_base64": dummy_b64},
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["is_visual_search"] is True
    assert len(data["items"]) >= 1


def test_compare_three_products():
    """Validates side-by-side comparison matrix for up to 3 products."""
    resp = client.get(
        "/api/v1/catalog/compare",
        params={"ids": "prod-pub-1,prod-pub-2"},
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["count"] == 2
    assert "price_spread" in data
    assert data["price_spread"]["delta"] == 500.0  # 1250 - 750


def test_opportunities_and_export_adapters():
    """Tests government opportunities list and IndiaHandmade CSV export."""
    # Opportunities
    resp_opp = client.get("/api/v1/catalog/opportunities")
    assert resp_opp.status_code == 200
    assert len(resp_opp.json()["data"]) >= 3

    # IndiaHandmade CSV
    resp_exp = client.get(
        "/api/v1/catalog/export/india-handmade?format=csv",
        headers={"Authorization": f"Bearer {ARTISAN_TOKEN}"},
    )
    assert resp_exp.status_code == 200
    assert "text/csv" in resp_exp.headers["content-type"]
    assert "SKU_ID,PRODUCT_NAME_EN" in resp_exp.text
