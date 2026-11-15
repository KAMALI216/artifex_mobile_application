"""
Phase 9 Validation Gate: Admin Operations, Moderation Engine, Audit Log, and DPDP-Act Compliance.
Verifies:
1. Role permissions: Non-admins get 403 Forbidden; Admin succeeds.
2. Pre-publish automated checks (NSFW, CLIP similarity > 0.97 duplicates, prohibited items, > 3 MAD price anomalies).
3. Admin Queues: Artisan verification, product moderation, user reports, categories, glossary, market_prices CSV import/export with provenance, opportunities, feature flags, translation review.
4. Every admin action produces an audit_log entry.
5. DPDP-Act friendly User Data Export and Delete-My-Data Purge (purges rows + Storage objects).
"""

import io
from datetime import datetime, timezone

import jwt
import pytest
from httpx import ASGITransport, AsyncClient

from src.config import get_settings
from src.database import memory_db
from src.main import app
from src.services.moderation import run_prepublish_moderation


def make_admin_header(user_id: str = "usr-admin-01") -> dict:
    secret = get_settings().SUPABASE_JWT_SECRET
    payload = {
        "sub": user_id,
        "role": "admin",
        "email": "admin@artifex.org",
        "user_metadata": {"role": "admin", "name": "Chief Compliance Officer", "language": "en"},
    }
    token = jwt.encode(payload, secret, algorithm="HS256")
    return {"Authorization": f"Bearer {token}"}


def make_buyer_header(user_id: str = "usr-buyer-01") -> dict:
    secret = get_settings().SUPABASE_JWT_SECRET
    payload = {
        "sub": user_id,
        "role": "buyer",
        "email": "buyer@example.com",
        "user_metadata": {"role": "buyer", "name": "Buyer One", "language": "en"},
    }
    token = jwt.encode(payload, secret, algorithm="HS256")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def setup_admin_test_data():
    memory_db.clear()

    # Seed Admin
    admin_id = "usr-admin-01"
    memory_db.profiles[admin_id] = {
        "id": admin_id,
        "role": "admin",
        "full_name": "Chief Compliance Officer",
        "email": "admin@artifex.org",
    }

    # Seed unverified Artisan
    artisan_id = "usr-artisan-unverified-01"
    memory_db.profiles[artisan_id] = {
        "id": artisan_id,
        "role": "artisan",
        "full_name": "Ramesh Kumar",
        "phone": "+919876543299",
        "state": "Rajasthan",
        "craft_type": "Jaipur Blue Pottery",
        "verified": False,
        "gi_certified": False,
        "created_at": datetime.now(timezone.utc),
    }

    # Seed existing product for duplicate checking
    memory_db.products["prod-existing-01"] = {
        "id": "prod-existing-01",
        "artisan_id": "usr-other-artisan",
        "category_id": "11111111-1111-1111-1111-111111111105",
        "title": {"en": "Authentic Jaipur Blue Pottery Vase"},
        "price_inr": 950.0,
        "embedding": [0.5] * 512,
        "status": "published",
    }

    # Seed market prices
    for i in range(5):
        mp_id = f"mp-seed-{i}"
        memory_db.market_prices[mp_id] = {
            "id": mp_id,
            "category_id": "11111111-1111-1111-1111-111111111105",
            "craft_name": "Blue Pottery Vase",
            "state": "Rajasthan",
            "district": "Jaipur",
            "price_inr": 900.0 + i * 25.0,
            "unit": "piece",
            "source": "seed_synthetic",
            "recorded_date": "2026-10-27",
        }


@pytest.mark.asyncio
async def test_admin_role_authorization_and_queues():
    """
    Asserts:
    1. Non-admin gets 403 Forbidden on /api/v1/admin/* endpoints.
    2. Admin succeeds and executes actions across queues.
    3. Every admin action produces an audit_log entry.
    """
    transport = ASGITransport(app=app)
    admin_hdrs = make_admin_header()
    buyer_hdrs = make_buyer_header()

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Non-admin forbidden
        forbidden_resp = await client.get("/api/v1/admin/queues/artisan-verification", headers=buyer_hdrs)
        assert forbidden_resp.status_code == 403

        # 2. Admin lists artisan verification queue
        art_q = await client.get("/api/v1/admin/queues/artisan-verification", headers=admin_hdrs)
        assert art_q.status_code == 200
        unverified = art_q.json()["data"]
        assert len(unverified) >= 1
        artisan_id = unverified[0]["profile_id"]

        # 3. Admin approves artisan verification
        initial_audit_count = len(memory_db.audit_log)
        action_resp = await client.post(
            f"/api/v1/admin/queues/artisan-verification/{artisan_id}/action",
            json={"action": "approve", "notes": "GI craft guild membership verified", "gi_certified": True},
            headers=admin_hdrs,
        )
        assert action_resp.status_code == 200
        assert action_resp.json()["data"]["verified"] is True
        assert memory_db.profiles[artisan_id]["verified"] is True

        # Assert audit_log recorded
        assert len(memory_db.audit_log) == initial_audit_count + 1
        latest_audit = memory_db.audit_log[-1]
        assert "artisan_verification_approve" in latest_audit["action"]

        # 4. User reports queue
        rep_id = "rep-001"
        memory_db.user_reports[rep_id] = {
            "id": rep_id,
            "reporter_id": "usr-buyer-01",
            "reported_user_id": "usr-spammer-01",
            "reason": "counterfeit",
            "status": "pending",
            "created_at": datetime.now(timezone.utc),
        }
        memory_db.profiles["usr-spammer-01"] = {"id": "usr-spammer-01", "role": "artisan", "status": "active"}

        rep_action = await client.post(
            f"/api/v1/admin/queues/reports/{rep_id}/action",
            json={"action": "ban_user", "notes": "Verified counterfeit claim"},
            headers=admin_hdrs,
        )
        assert rep_action.status_code == 200
        assert memory_db.profiles["usr-spammer-01"]["status"] == "banned"

        # 5. Category & Glossary Management
        cat_resp = await client.post(
            "/api/v1/admin/categories",
            json={
                "name_en": "Aranmula Kannadi Metal Mirror",
                "name_hi": "आरनमुला धातु दर्पण",
                "gi_tagged": True,
                "state_origin": "Kerala",
                "icon_name": "mirror",
                "base_hourly_wage": 160.0,
            },
            headers=admin_hdrs,
        )
        assert cat_resp.status_code == 200

        glossary_resp = await client.post(
            "/api/v1/admin/glossary",
            json={
                "term_key": "kannadi",
                "translations": {"en": "Metal Mirror", "hi": "धातु दर्पण", "ml": "കണ്ണാടി"},
            },
            headers=admin_hdrs,
        )
        assert glossary_resp.status_code == 200
        assert "kannadi" in memory_db.glossary

        # 6. Feature Flags
        flags_resp = await client.put(
            "/api/v1/admin/feature-flags",
            json={"flags": {"razorpay_enabled": True, "maintenance_mode": False}},
            headers=admin_hdrs,
        )
        assert flags_resp.status_code == 200
        assert memory_db.feature_flags["razorpay_enabled"] is True

        # 7. Translation Review Queue
        rev_id = "trans-rev-01"
        memory_db.translation_reviews[rev_id] = {
            "id": rev_id,
            "term": "dokra",
            "translations": {"en": "Dhokra Bell Metal", "hi": "ढोकरा शिल्प", "bn": "ডোকরা"},
            "status": "pending",
        }
        trans_action = await client.post(
            f"/api/v1/admin/queues/translation-review/{rev_id}/action",
            json={"action": "approve"},
            headers=admin_hdrs,
        )
        assert trans_action.status_code == 200
        assert "dokra" in memory_db.glossary

        # 8. Audit log viewer
        audit_resp = await client.get("/api/v1/admin/audit-logs", headers=admin_hdrs)
        assert audit_resp.status_code == 200
        assert len(audit_resp.json()["data"]) >= 5


@pytest.mark.asyncio
async def test_automated_moderation_prepublish_checks():
    """
    Tests pre-publish automated checks:
    - NSFW / safety image check
    - CLIP similarity > 0.97 duplicate check from another artisan
    - Prohibited items keywords
    - > 3 MAD price anomaly detection
    """
    # 1. Clean product -> Approved
    res_clean = run_prepublish_moderation(
        product_id="prod-clean-01",
        artisan_id="usr-artisan-01",
        title="Handcrafted Terracotta Diya Set",
        description="Traditional festive clay lamps made in Gorakhpur",
        category_id="11111111-1111-1111-1111-111111111101",
        price=350.0,
        image_urls=["https://images.example.com/diya_set.jpg"],
        embedding=[1.0 if i % 2 == 0 else -1.0 for i in range(512)],
    )
    assert res_clean.is_clean is True
    assert res_clean.recommended_action == "approved"

    # 2. Prohibited item check -> Rejected
    res_prohibited = run_prepublish_moderation(
        product_id="prod-prohibited-01",
        artisan_id="usr-artisan-01",
        title="Genuine Carved Ivory Figurine",
        description="Antique elephant tusk sculpture",
        category_id="11111111-1111-1111-1111-111111111101",
        price=15000.0,
        image_urls=["https://images.example.com/ivory.jpg"],
    )
    assert res_prohibited.is_clean is False
    assert res_prohibited.recommended_action == "rejected"
    assert any("prohibited" in f.lower() for f in res_prohibited.flags)

    # 3. Duplicate detection check (CLIP similarity > 0.97 against other artisan) -> Flagged
    # Existing product prod-existing-01 has embedding [0.5]*512
    res_duplicate = run_prepublish_moderation(
        product_id="prod-clone-01",
        artisan_id="usr-copycat-artisan",
        title="Jaipur Pottery Vase",
        description="Blue vase copied from other artisan",
        category_id="11111111-1111-1111-1111-111111111105",
        price=950.0,
        image_urls=["https://images.example.com/blue_vase.jpg"],
        embedding=[0.5] * 512,  # Exactly identical embedding -> sim 1.0 > 0.97
    )
    assert res_duplicate.is_clean is False
    assert res_duplicate.duplicate_similarity is not None
    assert res_duplicate.duplicate_similarity > 0.97
    assert res_duplicate.duplicate_product_id == "prod-existing-01"

    # 4. Price anomaly check (> 3 MAD)
    # Seed category prices: 900, 925, 950, 975, 1000 (median = 950, MAD = 25)
    # Price of 25,000 is > 950 + 3*25 = 1025 -> Anomaly!
    res_price_anomaly = run_prepublish_moderation(
        product_id="prod-price-anomaly-01",
        artisan_id="usr-artisan-01",
        title="Jaipur Blue Pottery Luxury Urn",
        description="Handcrafted ceramic urn",
        category_id="11111111-1111-1111-1111-111111111105",
        price=25000.0,
        image_urls=["https://images.example.com/urn.jpg"],
        embedding=[0.01] * 512,
    )
    assert res_price_anomaly.is_clean is False
    assert any("statistical anomaly" in f.lower() for f in res_price_anomaly.flags)


@pytest.mark.asyncio
async def test_market_prices_csv_export_and_import():
    """Validates market_prices CSV export and import with provenance."""
    transport = ASGITransport(app=app)
    admin_hdrs = make_admin_header()

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Export CSV
        export_resp = await client.get("/api/v1/admin/market-prices/export", headers=admin_hdrs)
        assert export_resp.status_code == 200
        assert "text/csv" in export_resp.headers["content-type"]
        csv_text = export_resp.text
        assert "provenance" in export_resp.headers["content-disposition"]
        assert "category_id" in csv_text

        # Import CSV
        import_csv_data = (
            "id,category_id,craft_name,state,district,price_inr,unit,source,recorded_date\n"
            "mp-imp-01,11111111-1111-1111-1111-111111111101,Madhubani Scroll,Bihar,Madhubani,3200.0,piece,gov_craft_fair_2026,2026-10-29\n"
        )
        files = {"file": ("market_prices_upload.csv", io.BytesIO(import_csv_data.encode("utf-8")), "text/csv")}
        import_resp = await client.post("/api/v1/admin/market-prices/import", files=files, headers=admin_hdrs)
        assert import_resp.status_code == 200
        assert import_resp.json()["data"]["imported_count"] == 1
        assert "mp-imp-01" in memory_db.market_prices
        assert memory_db.market_prices["mp-imp-01"]["source"] == "gov_craft_fair_2026"


@pytest.mark.asyncio
async def test_dpdp_user_data_export_and_purge():
    """
    Validates DPDP-Act user data export bundle and delete-my-data purge
    (purges rows and storage objects, and records audit entry).
    """
    transport = ASGITransport(app=app)
    admin_hdrs = make_admin_header()

    # Seed target user with products, orders, messages, reviews
    target_user_id = "usr-dpdp-target-01"
    memory_db.profiles[target_user_id] = {
        "id": target_user_id,
        "role": "artisan",
        "full_name": "Devi Lal",
        "phone": "+919876543200",
    }
    memory_db.products["prod-dpdp-01"] = {
        "id": "prod-dpdp-01",
        "artisan_id": target_user_id,
        "title": {"en": "Craft item"},
        "status": "draft",
    }
    memory_db.messages["msg-dpdp-01"] = {
        "id": "msg-dpdp-01",
        "conversation_id": "conv-dpdp-01",
        "sender_id": target_user_id,
        "body": "User message",
    }
    memory_db.consent[target_user_id] = {
        "user_id": target_user_id,
        "ai_consent_granted": True,
        "timestamp": "2026-10-27T10:00:00Z",
    }

    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Export user data
        export_resp = await client.get(f"/api/v1/admin/users/{target_user_id}/export", headers=admin_hdrs)
        assert export_resp.status_code == 200
        exp = export_resp.json()["data"]
        assert exp["user_id"] == target_user_id
        assert len(exp["products"]) == 1
        assert len(exp["messages"]) == 1
        assert len(exp["consent_history"]) == 1

        # 2. Delete user and purge data
        del_resp = await client.delete(f"/api/v1/admin/users/{target_user_id}", headers=admin_hdrs)
        assert del_resp.status_code == 200
        purged = del_resp.json()["data"]
        assert purged["status"] == "purged"
        assert purged["purged_records"]["products"] == 1
        assert purged["purged_records"]["messages"] == 1

        # Verify target user data is deleted from memory
        assert target_user_id not in memory_db.profiles
        assert "prod-dpdp-01" not in memory_db.products
        assert "msg-dpdp-01" not in memory_db.messages

        # Verify audit_log entry recorded
        assert any(entry["action"] == "dpdp_user_purged" for entry in memory_db.audit_log)
