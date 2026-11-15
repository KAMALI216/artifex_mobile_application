"""
Tests for B2B RFQs, Bidding, Orders, and Escrow Transitions.
"""

from datetime import date, timedelta

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_rfq_and_bid_flow(client: AsyncClient, buyer_auth_headers: dict, artisan_auth_headers: dict):
    # 1. Buyer creates RFQ
    rfq_payload = {
        "category_id": "11111111-1111-1111-1111-111111111102",
        "title": "50 Handcrafted Wooden Stacking Toys",
        "description": "Natural vegetable lacquer finish for eco boutique.",
        "target_quantity": 50,
        "target_price_per_unit": 450.0,
        "delivery_deadline": (date.today() + timedelta(days=30)).isoformat()
    }
    rfq_resp = await client.post("/api/v1/rfq", json=rfq_payload, headers=buyer_auth_headers)
    assert rfq_resp.status_code == 201
    rfq_id = rfq_resp.json()["data"]["id"]

    # 2. List RFQs
    list_resp = await client.get("/api/v1/rfq", headers=artisan_auth_headers)
    assert list_resp.status_code == 200
    assert any(r["id"] == rfq_id for r in list_resp.json()["data"])

    # 3. Artisan submits bid
    bid_payload = {
        "bid_price_per_unit": 460.0,
        "estimated_lead_days": 21,
        "message": "Can fulfill using premium Wrightia tinctoria wood with safe turmeric & indigo dyes.",
        "voice_note_url": "audio/bid_voice_note.m4a"
    }
    bid_resp = await client.post(f"/api/v1/rfq/{rfq_id}/bid", json=bid_payload, headers=artisan_auth_headers)
    assert bid_resp.status_code == 201
    assert bid_resp.json()["data"]["bid_price_per_unit"] == 460.0


@pytest.mark.asyncio
async def test_order_creation_and_shipping(client: AsyncClient, buyer_auth_headers: dict, artisan_auth_headers: dict):
    # 1. Buyer creates order
    order_payload = {
        "artisan_id": "22222222-2222-2222-2222-222222222201",
        "items": [
            {
                "product_id": "33333333-3333-3333-3333-333333333301",
                "quantity": 2,
                "unit_price": 2450.0
            }
        ],
        "delivery_address": {
            "city": "Mumbai",
            "pincode": "400001",
            "state": "Maharashtra"
        }
    }
    order_resp = await client.post("/api/v1/orders", json=order_payload, headers=buyer_auth_headers)
    assert order_resp.status_code == 201
    order_data = order_resp.json()["data"]
    order_id = order_data["id"]
    assert order_data["total_amount"] == 4900.0
    assert order_data["escrow_status"] == "held"

    # 2. Artisan updates shipping to shipped
    ship_resp = await client.put(
        f"/api/v1/orders/{order_id}/shipping?status_str=shipped&tracking_number=IND123456",
        headers=artisan_auth_headers
    )
    assert ship_resp.status_code == 200
    assert ship_resp.json()["data"]["shipping_status"] == "shipped"

    # 3. Mark delivered -> releases milestone
    deliver_resp = await client.put(
        f"/api/v1/orders/{order_id}/shipping?status_str=delivered",
        headers=artisan_auth_headers
    )
    assert deliver_resp.status_code == 200
    assert deliver_resp.json()["data"]["escrow_status"] == "milestone_released"
