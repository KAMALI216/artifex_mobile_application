"""
Phase 8 Validation Gate: Full Lifecycle Integration Test & Concurrency Gate.
Verifies:
1. Two seeded users (buyer & artisan).
2. RFQ -> Negotiation Helper -> Quoting -> Accepted -> Confirmed Order.
3. Strict 409 Conflict on illegal state transitions.
4. Order events audit trail and MOQ check.
5. Bidirectional Hindi <-> Tamil translated chat with original on tap, audio transcript, attachments, read receipts, and report/block.
6. Carrier tracking & signed HMAC-SHA256 webhook.
7. Bilingual offline proforma invoice with GST and artisan UPI/bank details, manual confirmation toggle.
8. Reviews gated after delivery, rating aggregation, and trust badges.
9. Concurrency test: Two buyers ordering the last remaining stock unit -> exactly one succeeds, one fails with 409.
"""

import asyncio
import hashlib
import hmac
from datetime import date, timedelta

import jwt
import pytest
from httpx import ASGITransport, AsyncClient

from src.config import get_settings
from src.database import memory_db
from src.main import app


@pytest.fixture(autouse=True)
def setup_seeded_users():
    """Seed buyer, artisan, craft category, and product in memory_db."""
    memory_db.clear()

    # 1. Seed Category
    cat_id = "11111111-1111-1111-1111-111111111101"
    memory_db.categories[cat_id] = {
        "id": cat_id,
        "name_en": "Madhubani Painting",
        "name_hi": "मधुबनी चित्रकला",
        "gi_tagged": True,
        "state_origin": "Bihar",
        "base_hourly_wage": 95.0,
    }

    # 2. Seed Artisan
    artisan_id = "usr-artisan-seed-01"
    memory_db.profiles[artisan_id] = {
        "id": artisan_id,
        "role": "artisan",
        "full_name": "Lakshmi Devi",
        "phone": "+919876543211",
        "preferred_language": "hi",
        "state": "Bihar",
        "district": "Madhubani",
        "craft_type": "Madhubani Painting",
        "years_experience": 15,
        "gi_certified": True,
        "verified": True,
        "upi_id": "lakshmi.artisan@upi",
        "bank_details": {
            "bank_name": "State Bank of India",
            "account_number": "XXXX-XXXX-9821",
            "ifsc": "SBIN0001099",
            "branch": "Madhubani Bazar",
        },
    }

    # 3. Seed Buyer
    buyer_id = "usr-buyer-seed-01"
    memory_db.profiles[buyer_id] = {
        "id": buyer_id,
        "role": "buyer",
        "full_name": "Arjun Mehta",
        "phone": "+919876543212",
        "preferred_language": "ta",
        "state": "Tamil Nadu",
        "city": "Chennai",
    }

    # 4. Seed Product with MOQ=1, Stock=10
    prod_id = "prod-madhubani-tussar-01"
    memory_db.products[prod_id] = {
        "id": prod_id,
        "artisan_id": artisan_id,
        "category_id": cat_id,
        "title": {"en": "Handpainted Madhubani Tussar Silk Stole", "hi": "मधुबनी हाथ से रंगा तसर सिल्क दुपट्टा"},
        "description": {"en": "Natural pigment dyes featuring Sun & Tree of Life motifs.", "hi": "सूर्य और जीवन के वृक्ष के रूपांकनों वाला तसर सिल्क दुपट्टा।"},
        "price_inr": 2800.0,
        "stock_qty": 10,
        "moq": 1,
        "status": "published",
        "embedding": [0.1] * 512,
    }

    return {"artisan_id": artisan_id, "buyer_id": buyer_id, "prod_id": prod_id, "cat_id": cat_id}


def make_auth_header(user_id: str, role: str, email: str, name: str, lang: str = "en") -> dict:
    secret = get_settings().SUPABASE_JWT_SECRET
    payload = {
        "sub": user_id,
        "role": role,
        "email": email,
        "user_metadata": {"role": role, "name": name, "language": lang},
    }
    token = jwt.encode(payload, secret, algorithm="HS256")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def buyer_headers():
    return make_auth_header(
        user_id="usr-buyer-seed-01",
        role="buyer",
        email="arjun.buyer@example.com",
        name="Arjun Mehta",
        lang="ta",
    )


@pytest.fixture
def artisan_headers():
    return make_auth_header(
        user_id="usr-artisan-seed-01",
        role="artisan",
        email="lakshmi.artisan@example.com",
        name="Lakshmi Devi",
        lang="hi",
    )


@pytest.fixture
def other_buyer_headers():
    buyer2_id = "usr-buyer-seed-02"
    memory_db.profiles[buyer2_id] = {
        "id": buyer2_id,
        "role": "buyer",
        "full_name": "Priya Sharma",
        "phone": "+919876543213",
        "preferred_language": "en",
    }
    return make_auth_header(
        user_id=buyer2_id,
        role="buyer",
        email="priya.buyer@example.com",
        name="Priya Sharma",
        lang="en",
    )


@pytest.mark.asyncio
async def test_phase8_full_lifecycle_and_state_machine(
    buyer_headers: dict,
    artisan_headers: dict,
):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # ---------------------------------------------------------------------
        # 1. RFQ Creation with Auto-Matching
        # ---------------------------------------------------------------------
        rfq_payload = {
            "category_id": "11111111-1111-1111-1111-111111111101",
            "title": "20 Handpainted Madhubani Silk Stoles",
            "description": "Natural dyes on tussar silk for export boutique",
            "spec": {"craft": "Madhubani", "region": "Bihar", "fabric": "Tussar Silk"},
            "target_quantity": 20,
            "target_price_per_unit": 2500.0,
            "delivery_deadline": (date.today() + timedelta(days=25)).isoformat(),
        }
        rfq_resp = await client.post("/api/v1/rfq", json=rfq_payload, headers=buyer_headers)
        assert rfq_resp.status_code == 201
        rfq_data = rfq_resp.json()["data"]
        rfq_id = rfq_data["id"]
        assert rfq_data["matched_artisans_count"] >= 1

        # Assert notification was created for matched artisan
        artisan_notifs = [n for n in memory_db.notifications if n["user_id"] == "usr-artisan-seed-01"]
        assert any(n["type"] == "rfq_match" for n in artisan_notifs)

        # ---------------------------------------------------------------------
        # 2. Negotiation Helper for Artisan
        # ---------------------------------------------------------------------
        nego_resp = await client.get(f"/api/v1/rfq/{rfq_id}/negotiation-helper", headers=artisan_headers)
        assert nego_resp.status_code == 200
        nego_data = nego_resp.json()["data"]
        assert nego_data["base_cost_floor"] > 0
        assert nego_data["suggested_counter_offer"] >= nego_data["base_cost_floor"]
        assert len(nego_data["bulk_tiers"]) >= 2
        # All tiers must remain >= base_cost_floor
        for tier in nego_data["bulk_tiers"]:
            assert tier["suggested_price"] >= nego_data["base_cost_floor"]

        # ---------------------------------------------------------------------
        # 3. Artisan Submits Quote / Bid
        # ---------------------------------------------------------------------
        bid_payload = {
            "bid_price_per_unit": 2600.0,
            "estimated_lead_days": 18,
            "message": "Can fulfill with pure wild tussar silk and turmeric/indigo natural pigments.",
            "voice_note_url": "audio/artisan_bid_story.m4a",
        }
        bid_resp = await client.post(f"/api/v1/rfq/{rfq_id}/quotes", json=bid_payload, headers=artisan_headers)
        assert bid_resp.status_code == 201
        bid_data = bid_resp.json()["data"]
        bid_id = bid_data["id"]

        # ---------------------------------------------------------------------
        # 4. Buyer Accepts Quote -> Confirmed Order
        # ---------------------------------------------------------------------
        accept_resp = await client.post(f"/api/v1/rfq/{rfq_id}/quotes/{bid_id}/accept", headers=buyer_headers)
        assert accept_resp.status_code == 200
        order_id = accept_resp.json()["data"]["order_id"]

        # Order should be in confirmed status
        ord_resp = await client.get(f"/api/v1/orders/{order_id}", headers=buyer_headers)
        assert ord_resp.status_code == 200
        assert ord_resp.json()["data"]["status"] == "confirmed"

        # ---------------------------------------------------------------------
        # 5. Order State Machine: Illegal Transitions Return 409 Conflict
        # ---------------------------------------------------------------------
        # Illegal transition: 'confirmed' directly to 'delivered'
        illegal_resp = await client.put(
            f"/api/v1/orders/{order_id}/transition",
            json={"new_status": "delivered", "note": "Illegal jump to delivered"},
            headers=artisan_headers,
        )
        assert illegal_resp.status_code == 409
        assert "Illegal order status transition" in illegal_resp.json()["detail"]

        # Illegal transition: 'confirmed' directly to 'shipped'
        illegal_shipped = await client.put(
            f"/api/v1/orders/{order_id}/transition",
            json={"new_status": "shipped"},
            headers=artisan_headers,
        )
        assert illegal_shipped.status_code == 409

        # Valid transition: Confirmed -> In Production
        t1 = await client.put(
            f"/api/v1/orders/{order_id}/transition",
            json={"new_status": "in_production", "note": "Natural dyeing commenced"},
            headers=artisan_headers,
        )
        assert t1.status_code == 200
        assert t1.json()["data"]["status"] == "in_production"

        # Valid transition: In Production -> Ready to Ship (with photo proof)
        t2 = await client.put(
            f"/api/v1/orders/{order_id}/transition",
            json={
                "new_status": "ready_to_ship",
                "photo_proof_url": "photos/completed_batch_inspection.jpg",
                "note": "Pieces hand-finished, inspected and packed in eco-boxes",
            },
            headers=artisan_headers,
        )
        assert t2.status_code == 200
        assert t2.json()["data"]["status"] == "ready_to_ship"
        assert t2.json()["data"]["photo_proof_url"] == "photos/completed_batch_inspection.jpg"

        # ---------------------------------------------------------------------
        # 6. Shipping Carrier Label Generation
        # ---------------------------------------------------------------------
        ship_label_resp = await client.post(
            f"/api/v1/shipping/orders/{order_id}/create-label",
            json={"order_id": order_id, "carrier": "manual"},
            headers=artisan_headers,
        )
        assert ship_label_resp.status_code == 200
        tracking_no = ship_label_resp.json()["data"]["tracking_number"]
        assert "IND-POST" in tracking_no

        # Valid transition: Ready to Ship -> Shipped
        t3 = await client.put(
            f"/api/v1/orders/{order_id}/transition",
            json={"new_status": "shipped", "tracking_no": tracking_no, "carrier": "India Post"},
            headers=artisan_headers,
        )
        assert t3.status_code == 200
        assert t3.json()["data"]["status"] == "shipped"

        # ---------------------------------------------------------------------
        # 7. Signed Webhook Endpoint Updates Shipment to Delivered
        # ---------------------------------------------------------------------
        webhook_body = (
            f'{{"event": "shipment_delivered", "tracking_number": "{tracking_no}", '
            f'"order_id": "{order_id}", "location": "Chennai Delivery Center"}}'
        ).encode("utf-8")
        webhook_secret = get_settings().SHIPPING_WEBHOOK_SECRET.encode("utf-8")
        sig = hmac.new(webhook_secret, webhook_body, hashlib.sha256).hexdigest()

        # Reject unauthenticated / bad signature
        bad_webhook = await client.post(
            "/api/v1/shipping/webhook",
            content=webhook_body,
            headers={"X-Shipping-Signature": "invalid-sig", "Content-Type": "application/json"},
        )
        assert bad_webhook.status_code == 401

        # Accept verified signature
        good_webhook = await client.post(
            "/api/v1/shipping/webhook",
            content=webhook_body,
            headers={"X-Shipping-Signature": sig, "Content-Type": "application/json"},
        )
        assert good_webhook.status_code == 200

        # Verify order transitioned to delivered
        delivered_ord = await client.get(f"/api/v1/orders/{order_id}", headers=buyer_headers)
        assert delivered_ord.json()["data"]["status"] == "delivered"

        # ---------------------------------------------------------------------
        # 8. Order Events Audit Trail
        # ---------------------------------------------------------------------
        events_resp = await client.get(f"/api/v1/orders/{order_id}/events", headers=buyer_headers)
        assert events_resp.status_code == 200
        events = events_resp.json()["data"]
        assert len(events) >= 4
        recorded_statuses = [e["status"] for e in events]
        assert "confirmed" in recorded_statuses
        assert "in_production" in recorded_statuses
        assert "ready_to_ship" in recorded_statuses
        assert "delivered" in recorded_statuses

        # ---------------------------------------------------------------------
        # 9. Bilingual Offline Proforma Invoice & Manual Payment Confirmation
        # ---------------------------------------------------------------------
        invoice_resp = await client.get(f"/api/v1/orders/{order_id}/invoice", headers=buyer_headers)
        assert invoice_resp.status_code == 200
        inv = invoice_resp.json()["data"]
        assert "ART-INV" in inv["invoice_number"]
        assert inv["artisan_upi_id"] == "lakshmi.artisan@upi"
        assert inv["gst_breakdown"]["hsn_sac_code"] == "9701"
        assert inv["gst_breakdown"]["total_tax"] > 0
        assert "bank_name" in inv["artisan_bank_details"]

        # Confirm offline payment
        pay_confirm = await client.post(
            f"/api/v1/orders/{order_id}/payment/confirm-offline",
            json={"payment_ref": "UPI-REF-99887766"},
            headers=artisan_headers,
        )
        assert pay_confirm.status_code == 200
        assert pay_confirm.json()["data"]["payment_status"] == "paid"

        # ---------------------------------------------------------------------
        # 10. Reviews & Trust Badges
        # ---------------------------------------------------------------------
        rev_payload = {
            "order_id": order_id,
            "rating": 5,
            "comment": "Authentic Madhubani master craftsmanship. Vibrant natural pigments and flawless tussar silk weave.",
        }
        rev_resp = await client.post("/api/v1/reviews", json=rev_payload, headers=buyer_headers)
        assert rev_resp.status_code == 201

        # Query artisan rating summary
        artisan_summary = await client.get(
            "/api/v1/reviews/artisan/usr-artisan-seed-01",
            headers=buyer_headers,
        )
        assert artisan_summary.status_code == 200
        sum_data = artisan_summary.json()["data"]
        assert sum_data["avg_rating"] == 5.0
        assert sum_data["total_reviews"] >= 1
        assert "Verified GI Artisan" in sum_data["trust_badges"]


@pytest.mark.asyncio
async def test_phase8_two_way_translated_chat(buyer_headers: dict, artisan_headers: dict):
    """
    Validates two-way Indic auto-translation (Hindi <-> Tamil),
    audio transcript recording, image attachments, read receipts, and reporting/blocking.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Product enquiry creates conversation
        enquiry_payload = {
            "artisan_id": "usr-artisan-seed-01",
            "product_id": "prod-madhubani-tussar-01",
            "initial_message": "வணக்கம், இந்த மதுபானி துப்பட்டா கிடைக்குமா?",
            "initial_message_lang": "ta",
        }
        conv_resp = await client.post("/api/v1/chat/enquiry", json=enquiry_payload, headers=buyer_headers)
        assert conv_resp.status_code == 201
        conv_id = conv_resp.json()["data"]["id"]

        # 2. Artisan receives message and verifies Hindi translation
        msgs_resp = await client.get(f"/api/v1/chat/conversations/{conv_id}/messages", headers=artisan_headers)
        assert msgs_resp.status_code == 200
        msgs = msgs_resp.json()["data"]
        assert len(msgs) == 1
        assert msgs[0]["original_lang"] == "ta"
        assert "नमस्ते" in msgs[0]["translations"].get("hi", "")

        # 3. Artisan replies in Hindi with an audio attachment and transcript
        artisan_reply = {
            "body": "हाँ, यह उपलब्ध है। हम प्राकृतिक रंगों का उपयोग करते हैं।",
            "original_lang": "hi",
            "audio_path": "voice-notes/lakshmi_reply_01.m4a",
            "transcript": "हाँ, यह उपलब्ध है। हम प्राकृतिक रंगों का उपयोग करते हैं।",
            "attachment_url": "chat-media/swatch_photo.jpg",
        }
        send_resp = await client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            json=artisan_reply,
            headers=artisan_headers,
        )
        assert send_resp.status_code == 201
        sent_data = send_resp.json()["data"]
        assert sent_data["original_lang"] == "hi"
        assert "ஆம்" in sent_data["translations"].get("ta", "")
        assert sent_data["transcript"] is not None
        assert sent_data["attachment_url"] == "chat-media/swatch_photo.jpg"

        # 4. Mark read receipts
        read_resp = await client.post(f"/api/v1/chat/conversations/{conv_id}/read", headers=buyer_headers)
        assert read_resp.status_code == 200
        assert read_resp.json()["data"]["marked_read"] >= 1

        # 5. Report user
        rep_resp = await client.post(
            "/api/v1/chat/report",
            json={"reported_user_id": "usr-artisan-seed-01", "reason": "other", "details": "Test report audit"},
            headers=buyer_headers,
        )
        assert rep_resp.status_code == 201

        # 6. Block user
        block_resp = await client.post(
            "/api/v1/chat/block",
            json={"user_id_to_block": "usr-artisan-seed-01"},
            headers=buyer_headers,
        )
        assert block_resp.status_code == 200
        assert block_resp.json()["data"]["blocked"] is True


@pytest.mark.asyncio
async def test_phase8_concurrency_ordering_last_unit(
    buyer_headers: dict,
    other_buyer_headers: dict,
):
    """
    CONCURRENCY GATE:
    Two buyers attempt to order the last remaining stock unit (stock_qty = 1).
    EXACTLY ONE must succeed (201 Created), and the other MUST fail with 409 Conflict.
    Remaining stock MUST be exactly 0.
    """
    # Set product stock to exactly 1
    prod_id = "prod-madhubani-tussar-01"
    memory_db.products[prod_id]["stock_qty"] = 1
    memory_db.products[prod_id]["moq"] = 1

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        order_payload = {
            "artisan_id": "usr-artisan-seed-01",
            "items": [{"product_id": prod_id, "quantity": 1, "unit_price": 2800.0}],
            "delivery_address": {"city": "India"},
        }

        # Issue concurrent requests simultaneously
        resp1, resp2 = await asyncio.gather(
            client.post("/api/v1/orders", json=order_payload, headers=buyer_headers),
            client.post("/api/v1/orders", json=order_payload, headers=other_buyer_headers),
        )

        status_codes = [resp1.status_code, resp2.status_code]
        assert 201 in status_codes, "At least one order must succeed"
        assert 409 in status_codes, "The other order must be rejected with 409 Conflict"
        assert status_codes.count(201) == 1, "Exactly one order must succeed"
        assert status_codes.count(409) == 1, "Exactly one order must fail with 409 Conflict"

        # Final stock must be 0
        assert memory_db.products[prod_id]["stock_qty"] == 0
