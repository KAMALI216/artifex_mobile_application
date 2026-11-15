"""
API Tests for Phase 6 Pricing Endpoints:
- POST /v1/pricing/cost-sheet
- POST /v1/pricing/suggest
- POST /v1/pricing/{id}/accept
- GET /v1/pricing/comparables
"""

import pytest
from httpx import AsyncClient

from src.database import memory_db


@pytest.mark.asyncio
async def test_post_cost_sheet_deck_fixture(
    client: AsyncClient,
    artisan_auth_headers: dict
):
    """
    POST /v1/pricing/cost-sheet
    Verifies the deck fixture:
    225 materials + 262.5 labour + 75 packaging_delivery = 562.5 base cost.
    margin 25% -> price 750, margin 187.5.
    Display: Materials 30% ₹225, Labour 35% ₹263, Packaging 10% ₹75, Margin 25% ₹188.
    Persists to memory_db.cost_sheets.
    """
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

    res = await client.post("/v1/pricing/cost-sheet", json=payload, headers=artisan_auth_headers)
    assert res.status_code == 201

    data = res.json()["data"]
    cost_sheet_id = data["id"]

    # Verify calculation
    assert data["materials_cost"] == 225.0
    assert data["labour_cost"] == 262.5
    assert data["packaging_delivery_cost"] == 75.0
    assert data["base_cost"] == 562.5
    assert data["calculated_price"] == 750.0
    assert data["margin_amount"] == 187.5

    # Verify deck display breakdown
    d = data["display_breakdown"]
    assert d["materials_inr"] == 225
    assert d["materials_pct"] == 30
    assert d["labour_inr"] == 263
    assert d["labour_pct"] == 35
    assert d["packaging_delivery_inr"] == 75
    assert d["packaging_delivery_pct"] == 10
    assert d["margin_inr"] == 188
    assert d["margin_pct"] == 25
    assert d["total_price"] == 750

    # Verify persistence
    assert cost_sheet_id in memory_db.cost_sheets
    persisted = memory_db.cost_sheets[cost_sheet_id]
    assert persisted["calculated_price"] == 750.0


@pytest.mark.asyncio
async def test_post_pricing_suggest_returns_shap_reasons_and_position(
    client: AsyncClient,
    artisan_auth_headers: dict
):
    """
    POST /v1/pricing/suggest
    Verifies:
    1. Suggested price calculation and quantile ranges
    2. SHAP top 3 plain reasons as icon chips
    3. Market position ('Market aligned') and counterfactual
    4. Comparables and distribution histogram
    5. Persists to memory_db.price_suggestions
    """
    payload = {
        "category_slug": "pottery",
        "craft_name": "Terracotta Kalash",
        "cost_sheet": {
            "materials": [{"name": "Clay", "qty": 15.0, "unit": "kg", "unit_cost": 15.0}],
            "labour_hours": 2.5,
            "labour_rate_hr": 105.0,
            "skill_level": 1,
            "packaging_cost": 50.0,
            "delivery_cost": 25.0,
            "desired_margin_pct": 25.0,
        },
        "technique_complexity": 1.15,
        "state": "Uttar Pradesh",
        "demand_index": 1.1,
    }

    res = await client.post("/v1/pricing/suggest", json=payload, headers=artisan_auth_headers)
    assert res.status_code == 200

    data = res.json()["data"]
    suggestion_id = data["id"]

    # Price checks
    assert data["suggested_price"] == 750.0
    assert data["price_low"] <= data["suggested_price"] <= data["price_high"]
    assert data["base_cost"] == 562.5

    # SHAP plain reasons
    assert len(data["top_shap_reasons"]) == 3
    for r in data["top_shap_reasons"]:
        assert "icon" in r
        assert "headline" in r
        assert len(r["headline"]) > 0

    # Market Position & Counterfactual
    pos = data["market_position"]
    assert pos["position_label"] in ["Below market", "Market aligned", "Premium"]
    assert "counterfactual" in pos
    assert len(pos["counterfactual"]) > 5

    # Guardrails
    assert data["guardrails"]["artisan_sovereignty"] is True

    # Comparables and Histogram
    assert len(data["comparables"]) >= 3
    assert len(data["histogram"]) >= 3

    # Persistence
    assert suggestion_id in memory_db.price_suggestions


@pytest.mark.asyncio
async def test_post_pricing_accept_updates_final_price_and_product(
    client: AsyncClient,
    artisan_auth_headers: dict
):
    """
    POST /v1/pricing/{id}/accept
    Verifies artisan acceptance/override of price suggestion,
    updates products table price, and persists for Phase 10 retraining.
    """
    # 1. First create product in draft
    prod_id = "prod-test-terracotta-1"
    memory_db.products[prod_id] = {
        "id": prod_id,
        "title": {"hi": "पारंपरिक टेराकोटा कलश", "en": "Traditional Terracotta Kalash"},
        "status": "draft",
        "price_inr": 0.0,
    }

    # 2. Get suggestion
    suggest_payload = {
        "product_id": prod_id,
        "category_slug": "pottery",
        "craft_name": "Terracotta Kalash",
    }
    sugg_res = await client.post("/v1/pricing/suggest", json=suggest_payload, headers=artisan_auth_headers)
    assert sugg_res.status_code == 200
    sugg_id = sugg_res.json()["data"]["id"]

    # 3. Accept recommendation with final_price = 750
    accept_payload = {
        "final_price": 750.0,
        "accepted": True,
        "override_reason": "Agreed with market aligned fair wage calculation",
    }
    accept_res = await client.post(f"/v1/pricing/{sugg_id}/accept", json=accept_payload, headers=artisan_auth_headers)
    assert accept_res.status_code == 200

    data = accept_res.json()["data"]
    assert data["accepted"] is True
    assert data["final_price"] == 750.0

    # 4. Verify product price was updated
    assert memory_db.products[prod_id]["price_inr"] == 750.0


@pytest.mark.asyncio
async def test_get_pricing_comparables_returns_percentiles_and_histogram(
    client: AsyncClient,
    artisan_auth_headers: dict
):
    """
    GET /v1/pricing/comparables
    Verifies retrieval of comparable products, p25, median, p75 percentiles, and histogram.
    """
    res = await client.get("/v1/pricing/comparables?category_slug=pottery", headers=artisan_auth_headers)
    assert res.status_code == 200

    data = res.json()["data"]
    assert data["category_slug"] == "pottery"
    assert len(data["comparables"]) >= 3

    stats = data["market_stats"]
    assert stats["p25"] <= stats["median_price"] <= stats["p75"]
    assert stats["min_price"] <= stats["max_price"]

    assert len(data["histogram"]) >= 3
