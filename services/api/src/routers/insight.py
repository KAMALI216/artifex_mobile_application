"""
Market Insights and Artisan Performance Analytics Router.
"""

from typing import List

from fastapi import APIRouter, Depends

from src.database import memory_db
from src.middleware.auth import AuthenticatedUser, require_role
from src.schemas.common import ApiResponse
from src.schemas.insight import ArtisanPerformanceResponse, CraftMarketInsightItem

router = APIRouter(prefix="/insights", tags=["insights"])


@router.get("/market-trends", response_model=ApiResponse[List[CraftMarketInsightItem]])
async def get_market_trends() -> ApiResponse[List[CraftMarketInsightItem]]:
    items: List[CraftMarketInsightItem] = []
    for cat_id, cat in memory_db.categories.items():
        products = [p for p in memory_db.products.values() if p["category_id"] == cat_id]
        total_p = len(products)
        avg_price = sum(p["price"] for p in products) / total_p if total_p > 0 else 0.0
        avg_hours = sum(p["estimated_hours"] for p in products) / total_p if total_p > 0 else 0.0

        items.append(CraftMarketInsightItem(
            category_id=cat_id,
            name_en=cat["name_en"],
            name_hi=cat["name_hi"],
            state_origin=cat["state_origin"],
            base_hourly_wage=cat["base_hourly_wage"],
            total_products=total_p,
            avg_price=round(avg_price, 2),
            avg_labor_hours=round(avg_hours, 1),
            total_units_sold=12,
            total_gmv=round(avg_price * 12, 2)
        ))
    return ApiResponse(data=items)


@router.get("/artisan-summary", response_model=ApiResponse[ArtisanPerformanceResponse])
async def get_artisan_summary(
    user: AuthenticatedUser = Depends(require_role("artisan"))
) -> ApiResponse[ArtisanPerformanceResponse]:
    my_products = [p for p in memory_db.products.values() if p["artisan_id"] == user.id]
    my_orders = [o for o in memory_db.orders.values() if o["artisan_id"] == user.id]
    total_earnings = sum(o["total_amount"] for o in my_orders if o["escrow_status"] in ("milestone_released", "settled"))

    profile = memory_db.profiles.get(user.id, {})
    return ApiResponse(data=ArtisanPerformanceResponse(
        artisan_id=user.id,
        name=profile.get("name", "Artisan"),
        region=profile.get("region", "India"),
        total_products_listed=len(my_products),
        total_orders=len(my_orders),
        total_earnings=round(total_earnings, 2)
    ))
