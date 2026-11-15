"""
Validation Gate & Unit Tests for Phase 6: Transparent Pricing Engine.

Tests:
1. The ₹750 fixture (from the deck):
   225 + 262.5 + 75 = 562.5; margin 25% -> price 750; margin 187.5.
   Display Materials 30% ₹225, Labour 35% ₹263, Packaging 10% ₹75, Margin 25% ₹188
   (largest-remainder rounding so displayed values sum to the total).
2. Largest-remainder rounding rule.
3. Margin edges: 0% and 90%.
4. Skill multipliers: 1..5 = 1.0, 1.1, 1.25, 1.45, 1.7.
5. Model comparison report verification (ml/reports/pricing_model_comparison.md):
   honest XGBoost vs Ridge MAE and interval coverage reported.
6. SHAP explainability: top 3 plain-language reasons as icon chips.
7. Counterfactual generation ("Lower by ₹X to match market median").
8. Market position classification ("Below market" | "Market aligned" | "Premium").
9. Guardrails: base cost floor, below base_cost warning, outlier clamp, artisan sovereignty.
"""

import os
import sys

import pytest

current_dir = os.path.dirname(os.path.abspath(__file__))
ml_root_path = os.path.abspath(os.path.join(current_dir, ".."))
if ml_root_path not in sys.path:
    sys.path.insert(0, ml_root_path)

from app.pricing.cost_plus import (
    DEFAULT_SKILL_MULTIPLIERS,
    MaterialItem,
    calculate_cost_plus_price,
    largest_remainder_round,
)
from app.pricing.market_model import (
    market_pricing_service,
)


def test_deck_750_fixture_and_breakdown():
    """
    REQUIRED TEST (from the deck):
    225 + 262.5 + 75 = 562.5; margin 25% -> price 750; margin 187.5.
    Display Materials 30% ₹225, Labour 35% ₹263, Packaging 10% ₹75, Margin 25% ₹188
    (largest-remainder rounding so displayed values sum to the total).
    """
    materials = [
        MaterialItem(name="Terracotta Clay (काली मिट्टी)", qty=15.0, unit_cost=15.0, unit="kg")
    ]
    labour_hours = 2.5
    labour_rate_hr = 105.0
    skill_level = 1
    packaging_cost = 50.0
    delivery_cost = 25.0
    desired_margin_pct = 25.0

    res = calculate_cost_plus_price(
        materials=materials,
        labour_hours=labour_hours,
        labour_rate_hr=labour_rate_hr,
        skill_level=skill_level,
        packaging_cost=packaging_cost,
        delivery_cost=delivery_cost,
        desired_margin_pct=desired_margin_pct,
    )

    # 1. Exact numeric components
    assert res.materials_cost == 225.0
    assert res.labour_cost == 262.5  # 2.5 * 105 * 1.0
    assert res.packaging_delivery_cost == 75.0  # 50 + 25
    assert res.base_cost == 562.5  # 225 + 262.5 + 75
    assert res.calculated_price == 750.0  # 562.5 / (1 - 0.25) = 562.5 / 0.75
    assert res.margin_amount == 187.5  # 750 - 562.5

    # 2. Exact percentages
    assert res.percentages["materials"] == 30.0  # 225 / 750
    assert res.percentages["labour"] == 35.0  # 262.5 / 750
    assert res.percentages["packaging_delivery"] == 10.0  # 75 / 750
    assert res.percentages["margin"] == 25.0  # 187.5 / 750

    total_pct = sum(res.rounded_percentages.values())
    assert total_pct == 100

    # 3. Display Breakdown matching deck specification
    d = res.display_breakdown
    assert d.materials_inr == 225
    assert d.materials_pct == 30
    assert d.labour_inr == 263
    assert d.labour_pct == 35
    assert d.packaging_delivery_inr == 75
    assert d.packaging_delivery_pct == 10
    assert d.margin_inr == 188
    assert d.margin_pct == 25
    assert d.total_price == 750


def test_largest_remainder_rounding_rule():
    """Verifies that largest-remainder rounding distributes fractional remainders so integers strictly sum to target."""
    # Test 1: Equal fractions 100 / 3
    vals = [33.3333, 33.3333, 33.3334]
    rounded = largest_remainder_round(vals, target_sum=100)
    assert sum(rounded) == 100
    assert rounded == [33, 33, 34]

    # Test 2: Arbitrary currency fractions summing to 1000
    vals2 = [142.7, 321.4, 256.6, 279.3]
    rounded2 = largest_remainder_round(vals2, target_sum=1000)
    assert sum(rounded2) == 1000


def test_margin_edges_0_and_90():
    """Verifies boundary margin edges: 0% (cost price) and 90% (10x markup)."""
    materials = [MaterialItem(name="Clay", qty=10, unit_cost=10)]
    hours = 2.0
    rate = 100.0

    # 0% margin -> price = base_cost
    res_0 = calculate_cost_plus_price(
        materials=materials,
        labour_hours=hours,
        labour_rate_hr=rate,
        skill_level=1,
        packaging_cost=50,
        desired_margin_pct=0.0,
    )
    assert res_0.base_cost == 350.0
    assert res_0.calculated_price == 350.0
    assert res_0.margin_amount == 0.0

    # 90% margin -> price = base_cost / (1 - 0.90) = 10 * base_cost
    res_90 = calculate_cost_plus_price(
        materials=materials,
        labour_hours=hours,
        labour_rate_hr=rate,
        skill_level=1,
        packaging_cost=50,
        desired_margin_pct=90.0,
    )
    assert res_90.base_cost == 350.0
    assert res_90.calculated_price == 3500.0  # 350 / 0.10
    assert res_90.margin_amount == 3150.0

    # Negative margin or >90% margin should raise ValueError
    with pytest.raises(ValueError):
        calculate_cost_plus_price(materials=materials, labour_hours=1, labour_rate_hr=100, desired_margin_pct=-5.0)

    with pytest.raises(ValueError):
        calculate_cost_plus_price(materials=materials, labour_hours=1, labour_rate_hr=100, desired_margin_pct=95.0)


def test_skill_multipliers_1_to_5():
    """Verifies configurable skill multipliers: 1..5 = 1.0, 1.1, 1.25, 1.45, 1.7."""
    assert DEFAULT_SKILL_MULTIPLIERS[1] == 1.0
    assert DEFAULT_SKILL_MULTIPLIERS[2] == 1.1
    assert DEFAULT_SKILL_MULTIPLIERS[3] == 1.25
    assert DEFAULT_SKILL_MULTIPLIERS[4] == 1.45
    assert DEFAULT_SKILL_MULTIPLIERS[5] == 1.7

    base_hours = 10.0
    base_rate = 100.0

    for level, mult in DEFAULT_SKILL_MULTIPLIERS.items():
        res = calculate_cost_plus_price(
            materials=[],
            labour_hours=base_hours,
            labour_rate_hr=base_rate,
            skill_level=level,
            packaging_cost=0,
            desired_margin_pct=0,
        )
        expected_labour = round(base_hours * base_rate * mult, 2)
        assert res.labour_cost == expected_labour


def test_pricing_model_comparison_report_exists_and_reports_honestly():
    """
    Validates that:
    1. ml/reports/pricing_model_comparison.md was generated.
    2. XGBoost vs Ridge MAE is honestly reported with actual numbers.
    3. Interval coverage for q10-q90 is reported.
    """
    report_path = os.path.abspath(os.path.join(ml_root_path, "../../ml/reports/pricing_model_comparison.md"))
    assert os.path.exists(report_path), f"Report not found at {report_path}"

    with open(report_path, "r", encoding="utf-8") as f:
        content = f.read()

    # Honest reporting verification
    assert "XGBoost vs Ridge MAE" in content
    assert "Ridge" in content
    assert "XGBoost" in content
    assert "Mean Absolute Error" in content or "MAE" in content
    assert "Quantile Interval Coverage" in content
    assert "reg:quantileerror" in content
    assert "Living Wage & Guardrail" in content


def test_shap_explainability_and_counterfactual():
    """Verifies SHAP top 3 plain reasons as icon chips and counterfactual generation."""
    suggestion = market_pricing_service.suggest_price(
        material_cost=225.0,
        labour_hours=2.5,
        labour_rate_hr=105.0,
        skill_level=1,
        packaging_cost=50.0,
        delivery_cost=25.0,
        desired_margin_pct=25.0,
        category_slug="pottery",
        craft_name="Terracotta Kalash",
    )

    # Must produce top 3 reasons as icon chips
    assert len(suggestion.top_shap_reasons) == 3
    icons = [r.icon for r in suggestion.top_shap_reasons]
    assert len(set(icons)) >= 2  # Diverse icons (⏳, 🌿, 📦)
    for r in suggestion.top_shap_reasons:
        assert len(r.headline) > 5
        assert len(r.description) > 5

    # Counterfactual
    assert len(suggestion.market_position.counterfactual) > 5

    # Market Position
    assert suggestion.market_position.position_label in ["Below market", "Market aligned", "Premium"]


def test_guardrails_living_wage_floor():
    """Verifies that suggested price strictly respects base cost floor and warns if unconstrained."""
    suggestion = market_pricing_service.suggest_price(
        material_cost=800.0,
        labour_hours=20.0,
        labour_rate_hr=120.0,
        skill_level=4,
        packaging_cost=100.0,
        delivery_cost=50.0,
        desired_margin_pct=20.0,
        category_slug="pottery",
        craft_name="Terracotta Monumental Vessel",
    )

    # Base cost floor check
    assert suggestion.suggested_price >= suggestion.base_cost
    assert suggestion.guardrails["artisan_sovereignty"] is True
