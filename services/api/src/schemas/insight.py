"""
Market Insights and Analytics Schemas.
"""

from typing import Optional

from pydantic import BaseModel


class CraftMarketInsightItem(BaseModel):
    category_id: str
    name_en: str
    name_hi: str
    state_origin: str
    base_hourly_wage: float
    total_products: int
    avg_price: float
    avg_labor_hours: float
    total_units_sold: int
    total_gmv: float


class ArtisanPerformanceResponse(BaseModel):
    artisan_id: str
    name: str
    region: Optional[str] = None
    total_products_listed: int
    total_orders: int
    total_earnings: float
