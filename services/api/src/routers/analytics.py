"""
Analytics & Telemetry API Router.
File: services/api/src/routers/analytics.py
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field

from src.middleware.auth import get_optional_current_user, AuthenticatedUser
from src.services.analytics import analytics_service

router = APIRouter(prefix="/analytics", tags=["analytics"])


class EventPayload(BaseModel):
    name: str = Field(..., description="Event name from taxonomy")
    props: Optional[Dict[str, Any]] = Field(default_factory=dict)
    session_id: Optional[str] = None
    user_props: Optional[Dict[str, Any]] = None
    opt_out: bool = False


class BatchEventsPayload(BaseModel):
    events: List[EventPayload]


@router.post("/events", status_code=status.HTTP_201_CREATED)
async def track_events(
    payload: BatchEventsPayload,
    request: Request,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
) -> Dict[str, Any]:
    """
    Ingests one or more analytics events.
    Applies PII scrubbing, IP anonymization, and PostHog/Supabase dual persistence.
    """
    client_ip = request.client.host if request.client else None
    results = []

    for ev in payload.events:
        res = analytics_service.track(
            event_name=ev.name,
            user_id=user.id if user else None,
            session_id=ev.session_id,
            props=ev.props,
            user_props=ev.user_props,
            ip_address=client_ip,
            opt_out=ev.opt_out,
        )
        results.append(res)

    return {"status": "success", "processed_count": len(results), "events": results}


@router.get("/funnels/artisan-activation")
async def get_artisan_activation() -> Dict[str, Any]:
    """Returns the artisan activation funnel (app_opened -> photo_captured -> product_published)."""
    return analytics_service.get_artisan_activation_funnel()


@router.get("/funnels/buyer")
async def get_buyer_funnel() -> Dict[str, Any]:
    """Returns the buyer conversion funnel (views -> RFQs -> orders confirmed -> delivered)."""
    return analytics_service.get_buyer_funnel()


@router.get("/cohorts")
async def get_retention_cohorts() -> Dict[str, Any]:
    """Returns D1, D7, and D30 user retention metrics."""
    return analytics_service.get_retention_cohorts()
