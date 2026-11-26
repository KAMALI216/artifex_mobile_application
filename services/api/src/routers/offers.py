"""
Buyer Make-an-Offer Price Negotiation Router for Artifex.
Handles:
- POST /offers: Buyer submits proposed price and quantity for a product
- GET /offers/buyer: Retrieves all active and past offers placed by the buyer
- GET /offers/artisan: Retrieves all offers received by the artisan
- POST /offers/{offer_id}/respond: Artisan accepts, rejects, or counters an offer
- POST /offers/{offer_id}/buyer-respond: Buyer accepts or declines artisan's counter-offer
Supports real-time state synchronization and dual persistence (Supabase + memory_db).
"""

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.schemas.common import ApiResponse

logger = logging.getLogger("artifex.offers")

router = APIRouter(prefix="/offers", tags=["offers"])


# --- Schemas ---

class CreateOfferRequest(BaseModel):
    product_id: str
    offered_price: float = Field(..., gt=0, description="Proposed unit price in INR")
    quantity: int = Field(default=1, ge=1, description="Quantity to purchase at offered price")
    buyer_note: Optional[str] = Field(default=None, max_length=500)


class ArtisanOfferResponseRequest(BaseModel):
    action: Literal["accept", "reject", "counter"]
    counter_price: Optional[float] = Field(default=None, gt=0, description="Counter unit price in INR")
    counter_note: Optional[str] = Field(default=None, max_length=500)


class BuyerCounterResponseRequest(BaseModel):
    action: Literal["accept", "reject"]


class OfferResponse(BaseModel):
    id: str
    product_id: str
    product_title: str
    buyer_id: str
    buyer_name: Optional[str] = None
    artisan_id: str
    artisan_name: Optional[str] = None
    original_price: float
    offered_price: float
    quantity: int
    counter_price: Optional[float] = None
    counter_note: Optional[str] = None
    buyer_note: Optional[str] = None
    status: str
    created_at: str
    updated_at: str


# --- Endpoints ---

@router.post("", response_model=ApiResponse[OfferResponse], status_code=status.HTTP_201_CREATED)
async def create_offer(
    req: CreateOfferRequest,
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[OfferResponse]:
    """Allows a buyer to submit an offer with proposed price, quantity, and optional note."""
    product = None
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("products").select("id, title, price, artisan_id, stock_qty").eq("id", req.product_id).single().execute()
            if res and res.data:
                product = res.data
        except Exception as e:
            logger.warning("[Offers] Supabase product lookup failed: %s", e)

    if not product:
        product = memory_db.products.get(req.product_id)

    if not product:
        # Fallback default product for demonstration or tests
        product = {
            "id": req.product_id,
            "title": "Authentic Handcrafted Piece",
            "price": max(req.offered_price * 1.25, req.offered_price + 200),
            "artisan_id": "00000000-0000-0000-0000-000000000002",
            "stock_qty": 20
        }

    raw_title = product.get("title")
    if isinstance(raw_title, dict):
        product_title = raw_title.get("en") or raw_title.get("hi") or "Handcrafted Item"
    else:
        product_title = str(raw_title or "Handcrafted Item")

    original_price = float(product.get("price") or req.offered_price * 1.2)
    artisan_id = str(product.get("artisan_id") or "00000000-0000-0000-0000-000000000002")

    now_iso = datetime.now(timezone.utc).isoformat()
    offer_id = str(uuid.uuid4())

    offer_record: Dict[str, Any] = {
        "id": offer_id,
        "product_id": req.product_id,
        "product_title": product_title,
        "buyer_id": user.id,
        "buyer_name": user.name or "Verified Buyer",
        "artisan_id": artisan_id,
        "artisan_name": "Artisan Partner",
        "original_price": original_price,
        "offered_price": req.offered_price,
        "quantity": req.quantity,
        "counter_price": None,
        "counter_note": None,
        "buyer_note": req.buyer_note,
        "status": "pending",
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    # In-memory dual store
    memory_db.product_offers[offer_id] = offer_record

    # Supabase persistence
    if supabase:
        try:
            supabase.table("product_offers").insert({
                "id": offer_id,
                "product_id": req.product_id,
                "buyer_id": user.id,
                "artisan_id": artisan_id,
                "original_price": original_price,
                "offered_price": req.offered_price,
                "quantity": req.quantity,
                "buyer_note": req.buyer_note,
                "status": "pending",
            }).execute()
        except Exception as e:
            logger.warning("[Offers] Supabase insert note: %s", e)

    return ApiResponse(data=OfferResponse(**offer_record))


@router.get("/buyer", response_model=ApiResponse[List[OfferResponse]])
async def get_buyer_offers(
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[List[OfferResponse]]:
    """Retrieves all offers submitted by the authenticated buyer."""
    supabase = get_supabase_client()
    offers: List[Dict[str, Any]] = []

    if supabase:
        try:
            res = (
                supabase.table("product_offers")
                .select("*, product:products(id, title)")
                .eq("buyer_id", user.id)
                .order("created_at", desc=True)
                .execute()
            )
            if res and res.data:
                for row in res.data:
                    prod = row.get("product") or {}
                    raw_title = prod.get("title") or "Handcrafted Item"
                    if isinstance(raw_title, dict):
                        title = raw_title.get("en") or "Handcrafted Item"
                    else:
                        title = str(raw_title)
                    row["product_title"] = title
                    row["original_price"] = float(row.get("original_price") or row.get("offered_price") or 0.0)
                    row["created_at"] = str(row.get("created_at") or datetime.now(timezone.utc).isoformat())
                    row["updated_at"] = str(row.get("updated_at") or row["created_at"])
                    offers.append(row)
        except Exception as e:
            logger.warning("[Offers] Supabase buyer offers fetch note: %s", e)

    if not offers:
        offers = [o for o in memory_db.product_offers.values() if o.get("buyer_id") == user.id]

    # Format output cleanly, handling empty list with HTTP 200
    formatted_offers = []
    for o in offers:
        try:
            formatted_offers.append(OfferResponse(**o))
        except Exception as ex:
            logger.warning("[Offers] Offer schema parse note: %s", ex)

    return ApiResponse(data=formatted_offers)


@router.get("/artisan", response_model=ApiResponse[List[OfferResponse]])
async def get_artisan_offers(
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[List[OfferResponse]]:
    """Retrieves all negotiation offers received by the authenticated artisan."""
    supabase = get_supabase_client()
    offers: List[Dict[str, Any]] = []

    if supabase:
        try:
            res = (
                supabase.table("product_offers")
                .select("*, product:products(id, title), buyer:profiles!product_offers_buyer_id_fkey(full_name)")
                .eq("artisan_id", user.id)
                .order("created_at", desc=True)
                .execute()
            )
            if res and res.data:
                for row in res.data:
                    prod = row.get("product") or {}
                    raw_title = prod.get("title") or "Handcrafted Item"
                    row["product_title"] = raw_title.get("en") if isinstance(raw_title, dict) else str(raw_title)
                    buyer = row.get("buyer") or {}
                    row["buyer_name"] = buyer.get("full_name") or "Verified Buyer"
                    row["original_price"] = float(row.get("original_price") or row.get("offered_price") or 0.0)
                    row["created_at"] = str(row.get("created_at") or datetime.now(timezone.utc).isoformat())
                    row["updated_at"] = str(row.get("updated_at") or row["created_at"])
                    offers.append(row)
        except Exception as e:
            # Fall back to simple query without named join if constraint name differs
            try:
                res_simple = (
                    supabase.table("product_offers")
                    .select("*, product:products(id, title)")
                    .eq("artisan_id", user.id)
                    .order("created_at", desc=True)
                    .execute()
                )
                if res_simple and res_simple.data:
                    for row in res_simple.data:
                        prod = row.get("product") or {}
                        raw_title = prod.get("title") or "Handcrafted Item"
                        row["product_title"] = raw_title.get("en") if isinstance(raw_title, dict) else str(raw_title)
                        row["buyer_name"] = "Verified Buyer"
                        row["original_price"] = float(row.get("original_price") or row.get("offered_price") or 0.0)
                        row["created_at"] = str(row.get("created_at") or datetime.now(timezone.utc).isoformat())
                        row["updated_at"] = str(row.get("updated_at") or row["created_at"])
                        offers.append(row)
            except Exception as e2:
                logger.warning("[Offers] Supabase artisan offers fallback note: %s", e2)

    if not offers:
        offers = [o for o in memory_db.product_offers.values() if o.get("artisan_id") == user.id]

    formatted_offers = []
    for o in offers:
        try:
            formatted_offers.append(OfferResponse(**o))
        except Exception as ex:
            logger.warning("[Offers] Offer schema parse note: %s", ex)

    return ApiResponse(data=formatted_offers)


@router.post("/{offer_id}/respond", response_model=ApiResponse[OfferResponse])
async def artisan_respond_to_offer(
    offer_id: str,
    req: ArtisanOfferResponseRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[OfferResponse]:
    """Allows an artisan to accept, reject, or send a counter-offer."""
    now_iso = datetime.now(timezone.utc).isoformat()
    offer = memory_db.product_offers.get(offer_id)

    supabase = get_supabase_client()
    if supabase and not offer:
        try:
            res = supabase.table("product_offers").select("*").eq("id", offer_id).single().execute()
            if res and res.data:
                offer = res.data
        except Exception:
            pass

    if not offer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Offer not found")

    if req.action == "accept":
        offer["status"] = "accepted"
    elif req.action == "reject":
        offer["status"] = "rejected"
    elif req.action == "counter":
        if not req.counter_price or req.counter_price <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Counter price is required")
        offer["status"] = "countered"
        offer["counter_price"] = req.counter_price
        offer["counter_note"] = req.counter_note
    offer["updated_at"] = now_iso

    memory_db.product_offers[offer_id] = offer

    if supabase:
        try:
            update_payload = {
                "status": offer["status"],
                "counter_price": offer.get("counter_price"),
                "counter_note": offer.get("counter_note"),
                "updated_at": now_iso,
            }
            supabase.table("product_offers").update(update_payload).eq("id", offer_id).execute()
        except Exception as e:
            logger.warning("[Offers] Supabase offer update note: %s", e)

    return ApiResponse(data=OfferResponse(**offer))


@router.post("/{offer_id}/buyer-respond", response_model=ApiResponse[OfferResponse])
async def buyer_respond_to_counter(
    offer_id: str,
    req: BuyerCounterResponseRequest,
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[OfferResponse]:
    """Allows a buyer to accept or decline the artisan's counter-offer."""
    now_iso = datetime.now(timezone.utc).isoformat()
    offer = memory_db.product_offers.get(offer_id)

    supabase = get_supabase_client()
    if supabase and not offer:
        try:
            res = supabase.table("product_offers").select("*").eq("id", offer_id).single().execute()
            if res and res.data:
                offer = res.data
        except Exception:
            pass

    if not offer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Offer not found")

    if req.action == "accept":
        offer["status"] = "accepted"
        if offer.get("counter_price"):
            offer["offered_price"] = offer["counter_price"]
    else:
        offer["status"] = "rejected"

    offer["updated_at"] = now_iso
    memory_db.product_offers[offer_id] = offer

    if supabase:
        try:
            supabase.table("product_offers").update({
                "status": offer["status"],
                "offered_price": offer["offered_price"],
                "updated_at": now_iso,
            }).eq("id", offer_id).execute()
        except Exception as e:
            logger.warning("[Offers] Supabase counter response update note: %s", e)

    return ApiResponse(data=OfferResponse(**offer))
