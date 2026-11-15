"""
Reviews, Rating Aggregation, and Trust Badges Router for Artifex.
Enforces post-delivery review gating and dynamic trust badge calculation.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status

from src.database import memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.schemas.common import ApiResponse
from src.schemas.reviews import ArtisanRatingSummary, ReviewCreateRequest, ReviewResponse

router = APIRouter(prefix="/reviews", tags=["reviews"])


def _calculate_artisan_trust_badges(artisan_id: str) -> tuple[float, int, List[str]]:
    """
    Computes avg_rating, total_reviews, and dynamic trust badges:
    - 'Verified GI Artisan'
    - 'Top Rated 4.8+' (avg_rating >= 4.8 and total_reviews >= 5)
    - 'Master Craftsman' (years_experience >= 10)
    """
    artisan_reviews = [r for r in memory_db.reviews.values() if r["artisan_id"] == artisan_id]
    total_reviews = len(artisan_reviews)

    if total_reviews > 0:
        avg_rating = round(sum(r["rating"] for r in artisan_reviews) / total_reviews, 2)
    else:
        avg_rating = 5.0

    artisan_prof = memory_db.profiles.get(artisan_id, {})
    badges: List[str] = []

    # GI Certified
    if artisan_prof.get("gi_certified", True):
        badges.append("Verified GI Artisan")

    # High rating
    if avg_rating >= 4.8 and total_reviews >= 5:
        badges.append("Top Rated 4.8+")

    # Master craftsman
    years = artisan_prof.get("years_experience", 0)
    if years >= 10:
        badges.append("Master Craftsman")

    # Fair Wage Certified
    badges.append("Fair Wage Certified")

    # Update profile store
    artisan_prof["avg_rating"] = avg_rating
    artisan_prof["total_reviews"] = total_reviews
    artisan_prof["trust_badges"] = badges

    return avg_rating, total_reviews, badges


@router.post("", response_model=ApiResponse[ReviewResponse], status_code=status.HTTP_201_CREATED)
async def create_review(
    req: ReviewCreateRequest,
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[ReviewResponse]:
    """
    Submits a review for an order.
    GUARD: Review can ONLY be submitted after order has been delivered!
    """
    order = memory_db.orders.get(req.order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["buyer_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only review your own orders.")

    if order["status"] != "delivered":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Reviews can only be submitted after delivery. Current status is '{order['status']}'.",
        )

    # Prevent duplicate reviews on the same order
    for r in memory_db.reviews.values():
        if r["order_id"] == req.order_id and r["buyer_id"] == user.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You have already submitted a review for this order.",
            )

    review_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    buyer_prof = memory_db.profiles.get(user.id, {})

    rev_dict: Dict[str, Any] = {
        "id": review_id,
        "order_id": req.order_id,
        "buyer_id": user.id,
        "buyer_name": buyer_prof.get("full_name") or buyer_prof.get("name", "Verified Buyer"),
        "artisan_id": order["artisan_id"],
        "rating": req.rating,
        "comment": req.comment,
        "created_at": now,
    }
    memory_db.reviews[review_id] = rev_dict

    # Re-calculate artisan ratings and trust badges
    _calculate_artisan_trust_badges(order["artisan_id"])

    return ApiResponse(data=ReviewResponse(**rev_dict))


@router.get("/artisan/{artisan_id}", response_model=ApiResponse[ArtisanRatingSummary])
async def get_artisan_rating_summary(
    artisan_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[ArtisanRatingSummary]:
    """Returns aggregated rating, review count, trust badges, and recent reviews."""
    artisan_prof = memory_db.profiles.get(artisan_id, {})
    avg_rating, total_cnt, badges = _calculate_artisan_trust_badges(artisan_id)

    artisan_reviews = [r for r in memory_db.reviews.values() if r["artisan_id"] == artisan_id]
    artisan_reviews.sort(key=lambda r: r["created_at"], reverse=True)

    return ApiResponse(
        data=ArtisanRatingSummary(
            artisan_id=artisan_id,
            artisan_name=artisan_prof.get("full_name") or artisan_prof.get("name", "Artisan"),
            avg_rating=avg_rating,
            total_reviews=total_cnt,
            trust_badges=badges,
            recent_reviews=[ReviewResponse(**r) for r in artisan_reviews[:10]],
        )
    )
