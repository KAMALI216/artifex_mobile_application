"""
Database Connection & Client Management Module for Artifex Core API.
Provides asyncpg connection pooling and Supabase client access.
"""

from typing import Any, Dict, List, Optional

import asyncpg  # type: ignore[import-untyped]
from supabase import Client, create_client

from src.config import get_settings

_pool: Optional[asyncpg.Pool] = None
_supabase_client: Optional[Client] = None


async def init_db_pool() -> Optional[asyncpg.Pool]:
    global _pool
    settings = get_settings()
    try:
        _pool = await asyncpg.create_pool(
            dsn=settings.DATABASE_URL,
            min_size=2,
            max_size=10,
            timeout=10.0
        )
        return _pool
    except Exception:
        # Fall back gracefully in offline/mock test mode
        return None


async def get_db_pool() -> Optional[asyncpg.Pool]:
    global _pool
    if _pool is None:
        _pool = await init_db_pool()
    return _pool


async def close_db_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_supabase_client() -> Optional[Client]:
    global _supabase_client
    if _supabase_client is None:
        settings = get_settings()
        try:
            _supabase_client = create_client(
                settings.SUPABASE_URL,
                settings.SUPABASE_SERVICE_ROLE_KEY
            )
        except Exception:
            return None
    return _supabase_client


DEFAULT_CRAFT_CATEGORIES: List[Dict[str, Any]] = [
    {
        "id": "11111111-1111-1111-1111-111111111101",
        "name_en": "Madhubani Painting",
        "name_hi": "मधुबनी चित्रकला",
        "gi_tagged": True,
        "state_origin": "Bihar",
        "icon_name": "brush",
        "base_hourly_wage": 95.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111102",
        "name_en": "Channapatna Wooden Toys",
        "name_hi": "चन्नापटना लकड़ी के खिलौने",
        "gi_tagged": True,
        "state_origin": "Karnataka",
        "icon_name": "toy",
        "base_hourly_wage": 85.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111103",
        "name_en": "Kanchipuram Silk Weaving",
        "name_hi": "कांचीपुरम रेशम बुनाई",
        "gi_tagged": True,
        "state_origin": "Tamil Nadu",
        "icon_name": "loom",
        "base_hourly_wage": 140.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111104",
        "name_en": "Dhokra Bell Metal Craft",
        "name_hi": "ढोकरा धातु शिल्प",
        "gi_tagged": True,
        "state_origin": "Chhattisgarh",
        "icon_name": "hammer",
        "base_hourly_wage": 110.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111105",
        "name_en": "Jaipur Blue Pottery",
        "name_hi": "जयपुर ब्लू पॉटरी",
        "gi_tagged": True,
        "state_origin": "Rajasthan",
        "icon_name": "pot",
        "base_hourly_wage": 90.0
    }
]

DEFAULT_OPPORTUNITIES: List[Dict[str, Any]] = [
    {
        "id": "opp-001",
        "title": {
            "en": "National Handicrafts Development Programme (NHDP) Tool-Kit Grant 2026",
            "hi": "राष्ट्रीय हस्तशिल्प विकास कार्यक्रम उपकरण सहायता 2026",
        },
        "kind": "scheme",
        "url": "https://handicrafts.nic.in/schemes/nhdp",
        "region": "Pan-India",
        "deadline": "2027-03-31",
        "created_at": "2026-10-01T00:00:00Z",
    },
    {
        "id": "opp-002",
        "title": {
            "en": "Surajkund International Crafts Mela B2B Pavilion 2027",
            "hi": "सूरजकुंड अंतर्राष्ट्रीय शिल्प मेला 2027",
        },
        "kind": "exhibition",
        "url": "https://haryanatourism.gov.in/surajkund",
        "region": "Faridabad, Haryana",
        "deadline": "2027-02-15",
        "created_at": "2026-10-01T00:00:00Z",
    },
    {
        "id": "opp-003",
        "title": {
            "en": "ONDC Artisan Direct-to-Consumer Export Corridor",
            "hi": "ओएनडीसी कारीगर प्रत्यक्ष निर्यात गलियारा",
        },
        "kind": "marketplace",
        "url": "https://ondc.org/initiatives/artisans",
        "region": "All Clusters",
        "deadline": "2027-06-30",
        "created_at": "2026-10-01T00:00:00Z",
    },
]


class IllegalTransitionError(Exception):
    """Raised when an order transition violates the lifecycle state machine."""
    pass


class InsufficientStockError(Exception):
    """Raised when ordering more units than available inventory."""
    pass


class MoqViolationError(Exception):
    """Raised when order quantity is lower than minimum order quantity."""
    pass


# In-memory mock store for unit testing when testing offline
class MemoryDB:
    def __init__(self) -> None:
        import threading
        self.order_lock = threading.Lock()
        self.profiles: Dict[str, Dict[str, Any]] = {}
        self.categories: Dict[str, Dict[str, Any]] = {str(c["id"]): dict(c) for c in DEFAULT_CRAFT_CATEGORIES}
        self.products: Dict[str, Dict[str, Any]] = {}
        self.images: Dict[str, Dict[str, Any]] = {}
        self.audio: Dict[str, Dict[str, Any]] = {}
        self.ai_jobs: Dict[str, Dict[str, Any]] = {}
        self.pricing: Dict[str, Dict[str, Any]] = {}
        self.rfqs: Dict[str, Dict[str, Any]] = {}
        self.rfq_bids: Dict[str, Dict[str, Any]] = {}
        self.orders: Dict[str, Dict[str, Any]] = {}
        self.order_events: List[Dict[str, Any]] = []
        self.conversations: Dict[str, Dict[str, Any]] = {}
        self.messages: Dict[str, Dict[str, Any]] = {}
        self.notifications: List[Dict[str, Any]] = []
        self.audit_log: List[Dict[str, Any]] = []
        self.events: List[Dict[str, Any]] = []
        self.user_reports: Dict[str, Dict[str, Any]] = {}
        self.blocked_users: set[tuple[str, str]] = set()  # (blocker_id, blocked_id)
        self.translation_reviews: Dict[str, Dict[str, Any]] = {}
        self.feature_flags: Dict[str, bool] = {
            "razorpay_enabled": False,
            "cashfree_enabled": False,
            "offline_invoice_enabled": True,
            "auto_translate_enabled": True,
            "moderation_strict": True,
        }
        self.glossary: Dict[str, Dict[str, Any]] = {
            "madhubani": {"en": "Madhubani Art", "hi": "मधुबनी चित्रकला", "ta": "மதுபானி ஓவியம்"},
            "tussar": {"en": "Tussar Silk", "hi": "तसर सिल्क", "ta": "தசார் பட்டு"},
            "dhokra": {"en": "Dhokra Bell Metal", "hi": "ढोकरा धातु", "ta": "டோக்ரா உலோகம்"},
        }
        self.consent: Dict[str, Dict[str, Any]] = {}
        self.voice_notes: Dict[str, Dict[str, Any]] = {}
        self.cost_sheets: Dict[str, Dict[str, Any]] = {}
        self.price_suggestions: Dict[str, Dict[str, Any]] = {}
        self.market_prices: Dict[str, Dict[str, Any]] = {}
        self.model_registry: Dict[str, Dict[str, Any]] = {}
        self.rate_limits: Dict[str, int] = {}
        self.idempotency_keys: Dict[str, Dict[str, Any]] = {}
        self.opportunities: Dict[str, Dict[str, Any]] = {o["id"]: dict(o) for o in DEFAULT_OPPORTUNITIES}
        self.reviews: Dict[str, Dict[str, Any]] = {}
        self.favorites: Dict[str, Dict[str, Any]] = {}
        self.search_terms: Dict[str, int] = {
            "terracotta": 45,
            "madhubani": 38,
            "silk saree": 52,
            "wooden toys": 29,
            "blue pottery": 34,
            "dhokra": 21,
            "कलश": 19,
            "हस्तनिर्मित": 25,
        }

    def clear(self) -> None:
        self.profiles.clear()
        self.categories = {str(c["id"]): dict(c) for c in DEFAULT_CRAFT_CATEGORIES}
        self.products.clear()
        self.images.clear()
        self.audio.clear()
        self.ai_jobs.clear()
        self.pricing.clear()
        self.rfqs.clear()
        self.rfq_bids.clear()
        self.orders.clear()
        self.order_events.clear()
        self.conversations.clear()
        self.messages.clear()
        self.notifications.clear()
        self.audit_log.clear()
        self.user_reports.clear()
        self.blocked_users.clear()
        self.translation_reviews.clear()
        self.consent.clear()
        self.voice_notes.clear()
        self.cost_sheets.clear()
        self.price_suggestions.clear()
        self.market_prices.clear()
        self.model_registry.clear()
        self.opportunities = {o["id"]: dict(o) for o in DEFAULT_OPPORTUNITIES}
        self.reviews.clear()
        self.favorites.clear()

    def transition_order(
        self,
        order_id: str,
        new_status: str,
        actor_id: Optional[str] = None,
        note: Optional[str] = None,
        tracking_no: Optional[str] = None,
        carrier: Optional[str] = None,
        photo_proof_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Enforces state machine transitions, inventory decrement, MOQ checks,
        and audit trail recording.
        """
        import datetime
        order = self.orders.get(order_id)
        if not order:
            raise KeyError(f"Order not found: {order_id}")

        curr_status = order["status"]
        allowed = {
            "enquiry": ["negotiation", "confirmed", "cancelled"],
            "negotiation": ["confirmed", "cancelled"],
            "confirmed": ["in_production", "cancelled"],
            "in_production": ["ready_to_ship", "cancelled"],
            "ready_to_ship": ["shipped", "cancelled"],
            "shipped": ["delivered", "cancelled"],
            "delivered": [],
            "cancelled": [],
        }

        if new_status not in allowed.get(curr_status, []):
            raise IllegalTransitionError(
                f"Illegal order status transition from '{curr_status}' to '{new_status}'"
            )

        items = order.get("items", [])

        # Atomically check MOQ and decrement inventory when transitioning to 'confirmed'
        if new_status == "confirmed":
            with self.order_lock:
                # 1. Validate MOQ and stock availability across all items
                for it in items:
                    pid = it.get("product_id") if isinstance(it, dict) else getattr(it, "product_id", None)
                    qty = it.get("quantity") if isinstance(it, dict) else getattr(it, "quantity", 1)
                    if pid and pid in self.products:
                        prod = self.products[pid]
                        moq = prod.get("moq", 1)
                        if moq and qty < moq:
                            raise MoqViolationError(
                                f"Order quantity {qty} is below MOQ {moq} for product {pid}"
                            )
                        stock = prod.get("stock_qty", 0)
                        if stock < qty:
                            raise InsufficientStockError(
                                f"Insufficient stock for product {pid}: requested {qty}, available {stock}"
                            )

                # 2. Decrement inventory
                for it in items:
                    pid = it.get("product_id") if isinstance(it, dict) else getattr(it, "product_id", None)
                    qty = it.get("quantity") if isinstance(it, dict) else getattr(it, "quantity", 1)
                    if pid and pid in self.products:
                        self.products[pid]["stock_qty"] -= qty

        # Restore inventory if cancelled from confirmed/in_production/ready_to_ship
        if new_status == "cancelled" and curr_status in ("confirmed", "in_production", "ready_to_ship"):
            with self.order_lock:
                for it in items:
                    pid = it.get("product_id") if isinstance(it, dict) else getattr(it, "product_id", None)
                    qty = it.get("quantity") if isinstance(it, dict) else getattr(it, "quantity", 1)
                    if pid and pid in self.products:
                        self.products[pid]["stock_qty"] += qty

        # Apply update
        order["status"] = new_status
        if tracking_no:
            order["tracking_no"] = tracking_no
        if carrier:
            order["carrier"] = carrier
        if photo_proof_url:
            order["photo_proof_url"] = photo_proof_url
        order["updated_at"] = datetime.datetime.now(datetime.timezone.utc)

        # Record in order_events audit trail
        event = {
            "id": f"evt-{len(self.order_events) + 1:04d}",
            "order_id": order_id,
            "status": new_status,
            "note": note or f"Status transitioned to {new_status}",
            "actor_id": actor_id,
            "created_at": datetime.datetime.now(datetime.timezone.utc),
        }
        self.order_events.append(event)

        # Notify buyer and artisan
        now = datetime.datetime.now(datetime.timezone.utc)
        self.notifications.append({
            "id": f"notif-{len(self.notifications) + 1:04d}",
            "user_id": order["buyer_id"],
            "type": "order_status_updated",
            "payload": {
                "order_id": order_id,
                "old_status": curr_status,
                "new_status": new_status,
                "tracking_no": order.get("tracking_no"),
                "carrier": order.get("carrier"),
                "note": note,
            },
            "read_at": None,
            "created_at": now,
        })
        self.notifications.append({
            "id": f"notif-{len(self.notifications) + 1:04d}",
            "user_id": order["artisan_id"],
            "type": "order_status_updated",
            "payload": {
                "order_id": order_id,
                "old_status": curr_status,
                "new_status": new_status,
                "note": note,
            },
            "read_at": None,
            "created_at": now,
        })

        return order


memory_db = MemoryDB()
