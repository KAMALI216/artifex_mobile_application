"""
Unit Tests for Explainable Pricing Engine with XGBoost and SHAP.
"""

from src.pricing.model import pricing_engine


def test_pricing_engine_guarantees_living_wage():
    # 12 hours of craft at ₹95/hr = ₹1140 base wage
    # Material cost = ₹300
    # Expected: Recommended price must be AT LEAST ₹1440
    res = pricing_engine.calculate_price(
        material_cost=300.0,
        labor_hours=12.0,
        hourly_wage=95.0,
        complexity_factor=1.2,
        gi_tagged=True,
        craft_name="Madhubani Painting"
    )

    assert res.recommended_price >= (300.0 + (12.0 * 95.0))
    assert res.breakdown.labor_cost == 1140.0
    assert res.breakdown.material_cost == 300.0
    assert res.confidence >= 0.85


def test_shap_decomposition_covers_features():
    res = pricing_engine.calculate_price(
        material_cost=450.0,
        labor_hours=18.0,
        hourly_wage=95.0,
        complexity_factor=1.25,
        gi_tagged=True,
        craft_name="Madhubani Silk Stole"
    )

    features = [c.feature for c in res.shap_contributions]
    assert "artisan_hours" in features
    assert "material_cost" in features
    assert "complexity_premium" in features
    assert "gi_cluster_prestige" in features

    # Verify that each contribution has plain-language reasons
    for c in res.shap_contributions:
        assert len(c.reason) > 5
        assert c.impact_inr >= 0


def test_wholesale_tiers_discount_progression():
    res = pricing_engine.calculate_price(
        material_cost=200.0,
        labor_hours=5.0,
        hourly_wage=85.0
    )

    tiers = res.wholesale_tiers
    assert len(tiers) == 3
    # Check minimum unit order tiers
    assert tiers[0].min_units == 10
    assert tiers[1].min_units == 50
    assert tiers[2].min_units == 100

    # Check discount percentages increase
    assert tiers[0].discount_pct < tiers[1].discount_pct < tiers[2].discount_pct
    # Check unit prices decrease
    assert tiers[0].unit_price > tiers[1].unit_price > tiers[2].unit_price
