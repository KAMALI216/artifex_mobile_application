"""
Transparent Pricing Engine Router for Artifex Core API (Phase 6).
Handles:
- POST /v1/pricing/cost-sheet (Deterministic cost-plus calculator with largest-remainder rounding)
- POST /v1/pricing/suggest (XGBoost market model + quantile range + SHAP explainability)
- POST /v1/pricing/{id}/accept (Accept / override price, stores for Phase 10 retraining)
- GET /v1/pricing/comparables (Comparable products, market percentiles & histogram)
"""

import os
import sys
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field

# Ensure ML package is importable
current_dir = os.path.dirname(os.path.abspath(__file__))
ml_root_path = os.path.abspath(os.path.join(current_dir, "../../../ml"))
if ml_root_path not in sys.path:
    sys.path.insert(0, ml_root_path)

from app.pricing.cost_plus import (
    MaterialItem,
    calculate_cost_plus_price,
)
from app.pricing.market_model import (
    BENCHMARK_COMPARABLES,
    market_pricing_service,
)

from src.cache import api_ttl_cache
from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.schemas.common import ApiResponse

router = APIRouter(tags=["pricing"])


# --- Schemas ---

class MaterialItemSchema(BaseModel):
    name: str
    qty: float = Field(..., ge=0)
    unit_cost: float = Field(..., ge=0)
    unit: str = "unit"


class CostSheetRequest(BaseModel):
    product_id: Optional[str] = None
    materials: List[MaterialItemSchema] = Field(default_factory=list)
    labour_hours: float = Field(0.0, ge=0)
    labour_rate_hr: float = Field(95.0, ge=0)
    skill_level: int = Field(1, ge=1, le=5)
    packaging_cost: float = Field(0.0, ge=0)
    delivery_cost: float = Field(0.0, ge=0)
    desired_margin_pct: float = Field(20.0, ge=0, le=90)


class CostSheetResponse(BaseModel):
    id: str
    product_id: Optional[str] = None
    materials_cost: float
    labour_cost: float
    packaging_delivery_cost: float
    base_cost: float
    desired_margin_pct: float
    calculated_price: float
    margin_amount: float
    percentages: Dict[str, float]
    display_breakdown: Dict[str, Any]
    skill_multiplier: float
    created_at: str


class PricingSuggestRequest(BaseModel):
    product_id: Optional[str] = None
    cost_sheet_id: Optional[str] = None
    cost_sheet: Optional[CostSheetRequest] = None
    category_slug: str = "pottery"
    craft_name: str = "Terracotta Kalash"
    materials: List[str] = Field(default_factory=list)
    dimensions: Optional[Dict[str, float]] = None
    weight_kg: Optional[float] = None
    technique_complexity: float = 1.15
    state: str = "Uttar Pradesh"
    demand_index: float = 1.1
    clip_median_price: Optional[float] = None


class PriceAcceptRequest(BaseModel):
    final_price: float = Field(..., ge=0)
    accepted: bool = True
    override_reason: Optional[str] = None


# --- Endpoints ---

@router.post(
    "/v1/pricing/cost-sheet",
    response_model=ApiResponse[CostSheetResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create or recalculate deterministic cost-plus sheet"
)
async def create_cost_sheet(
    payload: CostSheetRequest,
    current_user: AuthenticatedUser = Depends(require_role("artisan")),
):
    """
    Computes deterministic cost-plus pricing:
    materials = Σ qty × unit_cost
    labour = hours × rate × skill_multiplier (1..5: 1.0, 1.1, 1.25, 1.45, 1.7)
    packaging_delivery = packaging + delivery
    base_cost = materials + labour + packaging_delivery
    price = base_cost / (1 - margin_pct)
    """
    items = [
        MaterialItem(name=m.name, qty=m.qty, unit_cost=m.unit_cost, unit=m.unit)
        for m in payload.materials
    ]

    cost_res = calculate_cost_plus_price(
        materials=items,
        labour_hours=payload.labour_hours,
        labour_rate_hr=payload.labour_rate_hr,
        skill_level=payload.skill_level,
        packaging_cost=payload.packaging_cost,
        delivery_cost=payload.delivery_cost,
        desired_margin_pct=payload.desired_margin_pct,
    )

    cost_sheet_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()

    record = {
        "id": cost_sheet_id,
        "product_id": payload.product_id,
        "artisan_id": getattr(current_user, "id", str(current_user)),
        "materials": [m.model_dump() for m in payload.materials],
        "material_cost": cost_res.materials_cost,
        "labour_hours": payload.labour_hours,
        "labour_rate_hr": payload.labour_rate_hr,
        "skill_level": payload.skill_level,
        "packaging_cost": payload.packaging_cost,
        "delivery_cost": payload.delivery_cost,
        "desired_margin_pct": payload.desired_margin_pct,
        "calculated_price": cost_res.calculated_price,
        "margin_amount": cost_res.margin_amount,
        "base_cost": cost_res.base_cost,
        "percentages": cost_res.percentages,
        "display_breakdown": {
            "materials_inr": cost_res.display_breakdown.materials_inr,
            "materials_pct": cost_res.display_breakdown.materials_pct,
            "labour_inr": cost_res.display_breakdown.labour_inr,
            "labour_pct": cost_res.display_breakdown.labour_pct,
            "packaging_delivery_inr": cost_res.display_breakdown.packaging_delivery_inr,
            "packaging_delivery_pct": cost_res.display_breakdown.packaging_delivery_pct,
            "margin_inr": cost_res.display_breakdown.margin_inr,
            "margin_pct": cost_res.display_breakdown.margin_pct,
            "total_price": cost_res.display_breakdown.total_price,
        },
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    # Persist in DB
    memory_db.cost_sheets[cost_sheet_id] = record

    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.from_("cost_sheets").insert(record).execute()
        except Exception:
            pass

    response_data = CostSheetResponse(
        id=cost_sheet_id,
        product_id=payload.product_id,
        materials_cost=cost_res.materials_cost,
        labour_cost=cost_res.labour_cost,
        packaging_delivery_cost=cost_res.packaging_delivery_cost,
        base_cost=cost_res.base_cost,
        desired_margin_pct=cost_res.desired_margin_pct,
        calculated_price=cost_res.calculated_price,
        margin_amount=cost_res.margin_amount,
        percentages=cost_res.percentages,
        display_breakdown=record["display_breakdown"],
        skill_multiplier=cost_res.skill_multiplier_applied,
        created_at=now_iso,
    )

    return ApiResponse(success=True, data=response_data)


@router.post(
    "/v1/pricing/suggest",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_200_OK,
    summary="Get explainable price suggestion from XGBoost & cost-plus"
)
async def suggest_price(
    payload: PricingSuggestRequest,
    current_user: AuthenticatedUser = Depends(require_role("artisan")),
):
    """
    Computes transparent suggested price:
    - XGBoost market model + quantile spread (q10, q90)
    - SHAP top 3 plain language reasons as icon chips
    - Counterfactual ('Lower by ₹X to match market median')
    - Market position ('Below market' | 'Market aligned' | 'Premium')
    - Guardrails (warn below base_cost, clamp to living-wage floor)
    - Persists to price_suggestions table
    """
    # 1. Resolve Cost-Sheet details
    material_cost = 225.0
    labour_hours = 2.5
    labour_rate_hr = 105.0
    skill_level = 1
    packaging_cost = 50.0
    delivery_cost = 25.0
    desired_margin = 25.0
    materials_items = None

    if payload.cost_sheet:
        material_cost = sum(m.qty * m.unit_cost for m in payload.cost_sheet.materials)
        labour_hours = payload.cost_sheet.labour_hours
        labour_rate_hr = payload.cost_sheet.labour_rate_hr
        skill_level = payload.cost_sheet.skill_level
        packaging_cost = payload.cost_sheet.packaging_cost
        delivery_cost = payload.cost_sheet.delivery_cost
        desired_margin = payload.cost_sheet.desired_margin_pct
        materials_items = [
            MaterialItem(name=m.name, qty=m.qty, unit_cost=m.unit_cost, unit=m.unit)
            for m in payload.cost_sheet.materials
        ]
    elif payload.cost_sheet_id and payload.cost_sheet_id in memory_db.cost_sheets:
        cs = memory_db.cost_sheets[payload.cost_sheet_id]
        material_cost = float(cs["material_cost"])
        labour_hours = float(cs["labour_hours"])
        labour_rate_hr = float(cs["labour_rate_hr"])
        skill_level = int(cs.get("skill_level", 1))
        packaging_cost = float(cs.get("packaging_cost", 0))
        delivery_cost = float(cs.get("delivery_cost", 0))
        desired_margin = float(cs.get("desired_margin_pct", 20))

    suggestion = market_pricing_service.suggest_price(
        material_cost=material_cost,
        labour_hours=labour_hours,
        labour_rate_hr=labour_rate_hr,
        skill_level=skill_level,
        packaging_cost=packaging_cost,
        delivery_cost=delivery_cost,
        desired_margin_pct=desired_margin,
        category_slug=payload.category_slug,
        craft_name=payload.craft_name,
        technique_complexity=payload.technique_complexity,
        demand_index=payload.demand_index,
        clip_median_price=payload.clip_median_price,
        product_id=payload.product_id,
        materials_items=materials_items,
    )

    now_iso = datetime.now(timezone.utc).isoformat()
    record = {
        "id": suggestion.suggestion_id,
        "product_id": payload.product_id,
        "cost_sheet_id": payload.cost_sheet_id,
        "artisan_id": getattr(current_user, "id", str(current_user)),
        "suggested_price": suggestion.suggested_price,
        "price_low": suggestion.price_low,
        "price_high": suggestion.price_high,
        "base_cost": suggestion.base_cost,
        "breakdown": suggestion.cost_breakdown,
        "display_breakdown": suggestion.display_breakdown,
        "market_position": suggestion.market_position.model_dump() if hasattr(suggestion.market_position, "model_dump") else suggestion.market_position.dict(),
        "top_shap_reasons": [r.model_dump() if hasattr(r, "model_dump") else r.dict() for r in suggestion.top_shap_reasons],
        "counterfactual": suggestion.market_position.counterfactual,
        "guardrails": suggestion.guardrails,
        "wholesale_tiers": suggestion.wholesale_tiers,
        "model_version": suggestion.model_version,
        "confidence_score": suggestion.confidence_score,
        "accepted": False,
        "final_price": None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    memory_db.price_suggestions[suggestion.suggestion_id] = record

    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.from_("price_suggestions").insert(record).execute()
        except Exception:
            pass

    out_data = dict(record)
    out_data["comparables"] = [c.model_dump() if hasattr(c, "model_dump") else c.dict() for c in suggestion.comparables]
    out_data["histogram"] = [h.model_dump() if hasattr(h, "model_dump") else h.dict() for h in suggestion.histogram]

    return ApiResponse(success=True, data=out_data)


@router.post(
    "/v1/pricing/{id}/accept",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_200_OK,
    summary="Accept or override pricing recommendation"
)
async def accept_pricing_recommendation(
    id: str,
    payload: PriceAcceptRequest,
    current_user: AuthenticatedUser = Depends(require_role("artisan")),
):
    """
    Artisan accepts or sets a custom final price for the product.
    Updates price_suggestions and associated product price.
    Stores accepted/overridden prices for future model retraining.
    """
    now_iso = datetime.now(timezone.utc).isoformat()

    if id not in memory_db.price_suggestions:
        # Create fallback stub if testing directly
        memory_db.price_suggestions[id] = {
            "id": id,
            "artisan_id": getattr(current_user, "id", str(current_user)),
            "suggested_price": payload.final_price,
            "accepted": False,
            "final_price": None,
            "created_at": now_iso,
        }

    rec = memory_db.price_suggestions[id]
    rec["accepted"] = payload.accepted
    rec["final_price"] = payload.final_price
    rec["override_reason"] = payload.override_reason
    rec["updated_at"] = now_iso

    # If linked to a product, update product listing price
    product_id = rec.get("product_id")
    if product_id and product_id in memory_db.products:
        memory_db.products[product_id]["price_inr"] = payload.final_price
        memory_db.products[product_id]["updated_at"] = now_iso

    supabase = get_supabase_client()
    if supabase:
        try:
            supabase.from_("price_suggestions").update({
                "accepted": payload.accepted,
                "final_price": payload.final_price,
                "updated_at": now_iso,
            }).eq("id", id).execute()
        except Exception:
            pass

    return ApiResponse(success=True, data=rec)


@router.get(
    "/v1/pricing/comparables",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_200_OK,
    summary="Get comparable craft listings and market distribution"
)
async def get_pricing_comparables(
    category_slug: str = Query(default="pottery", description="Category slug"),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Returns comparable craft listings, median, p25, p75 percentiles, and distribution histogram.
    Utilises in-process TTL cache to maintain sub-10ms response latency.
    """
    cache_key = f"pricing:comparables:{category_slug}:{limit}"
    cached_data = api_ttl_cache.get(cache_key)
    if cached_data is not None:
        return ApiResponse(success=True, data=cached_data)

    bench = BENCHMARK_COMPARABLES.get(category_slug, BENCHMARK_COMPARABLES["default"])
    samples = bench["samples"][:limit]

    prices = [s["price_inr"] for s in bench["samples"]]
    min_p = min(prices)
    max_p = max(prices)
    p25 = float(bench["p25"])
    p50 = float(bench["p50"])
    p75 = float(bench["p75"])

    histogram = market_pricing_service.generate_histogram(category_slug, user_price=p50)

    data = {
        "category_slug": category_slug,
        "comparables": samples,
        "market_stats": {
            "min_price": min_p,
            "p25": p25,
            "median_price": p50,
            "p75": p75,
            "max_price": max_p,
            "mean_price": round(sum(prices) / len(prices), 2),
            "sample_count": len(prices),
        },
        "histogram": [h.model_dump() if hasattr(h, "model_dump") else h.dict() for h in histogram],
    }
    api_ttl_cache[cache_key] = data

    return ApiResponse(success=True, data=data)
