"""
Pricing Package for Artifex ML Service (Phase 6).
Provides deterministic cost-plus pricing, XGBoost market model, SHAP explainability,
and market positioning.
"""

from app.pricing.cost_plus import (
    DEFAULT_SKILL_MULTIPLIERS,
    CostPlusResult,
    CostSheetInput,
    DisplayBreakdown,
    MaterialItem,
    calculate_cost_plus_price,
    largest_remainder_round,
)
from app.pricing.market_model import (
    MarketPositionResult,
    MarketPricingService,
    PricingSuggestion,
    ShapIconReason,
    market_pricing_service,
)

__all__ = [
    "DEFAULT_SKILL_MULTIPLIERS",
    "CostPlusResult",
    "CostSheetInput",
    "DisplayBreakdown",
    "MarketPositionResult",
    "MarketPricingService",
    "MaterialItem",
    "PricingSuggestion",
    "ShapIconReason",
    "calculate_cost_plus_price",
    "largest_remainder_round",
    "market_pricing_service",
]
