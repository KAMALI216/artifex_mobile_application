"""
Unit and Integration Tests for Cooperative Bulk Orders and Cluster Groups.
Tests:
- GET /cooperative/groups
- POST /cooperative/orders
- GET /cooperative/orders
- GET /cooperative/artisan/opportunities
- POST /cooperative/artisan/shares/{share_id}/respond
- POST /cooperative/artisan/shares/{share_id}/progress
"""

try:
    import pytest
except ImportError:
    pytest = None
from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def test_list_artisan_groups():
    resp = client.get("/cooperative/groups")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    groups = body["data"]
    assert len(groups) >= 1
    first_group = groups[0]
    assert "name" in first_group
    assert "cluster" in first_group
    assert "capacity_monthly" in first_group


def test_create_and_manage_cooperative_bulk_order():
    # 1. Create cooperative order
    payload = {
        "title": "500 Terracotta Festive Pots for Wholesale Distribution",
        "craft_type": "Pottery & Ceramics",
        "total_qty": 500,
        "target_price_unit": 450.0,
        "delivery_date": "2027-05-01",
        "specs": {
            "dimensions": "10x8 inches",
            "glaze": "Natural red terracotta kiln-fired",
        }
    }
    create_resp = client.post("/cooperative/orders", json=payload)
    assert create_resp.status_code == 200
    create_body = create_resp.json()
    assert create_body["success"] is True
    order = create_body["data"]
    assert order["total_qty"] == 500
    assert order["total_amount"] == 500 * 450.0
    assert len(order["shares"]) > 1

    # Verify proportional volume allocation sums up to total requested quantity
    allocated_sum = sum(s["allocated_qty"] for s in order["shares"])
    assert allocated_sum == 500

    order_id = order["id"]
    first_share = order["shares"][0]
    share_id = first_share["id"]

    # 2. Artisan opportunity inquiry
    artisan_opps_resp = client.get("/cooperative/artisan/opportunities")
    assert artisan_opps_resp.status_code == 200
    opps = artisan_opps_resp.json()["data"]
    assert any(o["share_id"] == share_id for o in opps)

    # 3. Artisan responds to share (Accept)
    respond_resp = client.post(
        f"/cooperative/artisan/shares/{share_id}/respond",
        json={"action": "accept", "accepted_qty": first_share["allocated_qty"], "notes": "Capacity confirmed"}
    )
    assert respond_resp.status_code == 200
    resp_body = respond_resp.json()["data"]
    assert resp_body["status"] == "accepted"
    assert resp_body["accepted_qty"] == first_share["allocated_qty"]

    # 4. Artisan updates production progress (e.g. 50% Complete)
    progress_resp = client.post(
        f"/cooperative/artisan/shares/{share_id}/progress",
        json={"progress_pct": 50, "notes": "Kiln firing in progress"}
    )
    assert progress_resp.status_code == 200
    prog_body = progress_resp.json()["data"]
    assert prog_body["progress_pct"] == 50
    assert prog_body["status"] == "in_production"

    # 5. List cooperative orders and verify consolidated progress
    list_resp = client.get("/cooperative/orders")
    assert list_resp.status_code == 200
    all_orders = list_resp.json()["data"]
    matched_order = next((o for o in all_orders if o["id"] == order_id), None)
    assert matched_order is not None
    assert matched_order["consolidated_progress_pct"] > 0
