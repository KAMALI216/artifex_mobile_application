"""
ONDC (Open Network for Digital Commerce) Seller Adapter.
Feature-flagged behind ONDC_ENABLED=false with empty credential keys.
Implements Beckn Protocol schema translation for Indian handicraft catalogs.
"""

import os
from datetime import datetime, timezone
from typing import Any, Dict, List

# Feature Flag & Empty Credential Keys
ONDC_ENABLED: bool = os.getenv("ONDC_ENABLED", "false").lower() == "true"
ONDC_SUBSCRIBER_ID: str = os.getenv("ONDC_SUBSCRIBER_ID", "")
ONDC_SUBSCRIBER_URL: str = os.getenv("ONDC_SUBSCRIBER_URL", "")
ONDC_SIGNING_PRIVATE_KEY: str = os.getenv("ONDC_SIGNING_PRIVATE_KEY", "")
ONDC_SIGNING_PUBLIC_KEY: str = os.getenv("ONDC_SIGNING_PUBLIC_KEY", "")
ONDC_GATEWAY_URL: str = os.getenv("ONDC_GATEWAY_URL", "")


class ONDCSellerAdapter:
    """
    Translates Artifex handicraft product catalog into ONDC Beckn-compliant schema.
    Provides standard handlers for on_search, on_select, on_init, and on_confirm.
    """

    def __init__(self, is_enabled: bool = ONDC_ENABLED) -> None:
        self.is_enabled = is_enabled
        self.subscriber_id = ONDC_SUBSCRIBER_ID
        self.subscriber_url = ONDC_SUBSCRIBER_URL

    def check_active(self) -> bool:
        return self.is_enabled and bool(self.subscriber_id)

    def generate_bpp_catalog(
        self,
        artisan_id: str,
        artisan_name: str,
        products: List[Dict[str, Any]],
        domain: str = "nic2004:52110",  # Retail / Handicrafts
    ) -> Dict[str, Any]:
        """
        Converts published Artifex products into an ONDC BPP Catalog.
        """
        items: List[Dict[str, Any]] = []
        categories: List[Dict[str, Any]] = []
        category_set = set()

        for p in products:
            if p.get("status") != "published":
                continue

            cat_id = str(p.get("category_id", "craft-general"))
            if cat_id not in category_set:
                category_set.add(cat_id)
                categories.append({
                    "id": cat_id,
                    "descriptor": {
                        "name": p.get("category_name", "Handcrafted Products"),
                        "code": cat_id,
                    }
                })

            title_dict = p.get("title", {})
            title_str = title_dict.get("en") if isinstance(title_dict, dict) else str(title_dict)
            desc_dict = p.get("description", {})
            desc_str = desc_dict.get("en") if isinstance(desc_dict, dict) else str(desc_dict)

            price_inr = float(p.get("price_inr") or p.get("price") or 0.0)
            items.append({
                "id": str(p["id"]),
                "parent_item_id": "",
                "descriptor": {
                    "name": title_str or "Handmade Indian Craft",
                    "code": f"ARTIFEX-P-{p['id'][:8]}",
                    "short_desc": desc_str[:120] if desc_str else "Authentic Indian handicraft",
                    "long_desc": desc_str,
                    "images": [img.get("enhanced_storage_path") or img.get("raw_storage_path") for img in p.get("images", []) if isinstance(img, dict)] or ["https://artifex.market/assets/placeholder.jpg"]
                },
                "price": {
                    "currency": "INR",
                    "value": f"{price_inr:.2f}",
                    "minimum_value": f"{price_inr:.2f}",
                },
                "category_id": cat_id,
                "fulfillment_id": "F-STANDARD",
                "quantity": {
                    "available": {"count": int(p.get("stock_qty", 1))},
                    "maximum": {"count": min(50, int(p.get("stock_qty", 1)))},
                },
                "tags": {
                    "gi_tagged": "true" if p.get("gi_tagged") else "false",
                    "artisan_id": str(p.get("artisan_id", artisan_id)),
                    "origin_country": "IND",
                    "moq": str(p.get("moq", 1)),
                }
            })

        return {
            "bpp/descriptor": {
                "name": f"Artifex - {artisan_name}",
                "symbol": "https://artifex.market/logo.png",
                "short_desc": "Authentic GI-Certified Indian Artisan Collective",
            },
            "bpp/providers": [
                {
                    "id": f"artisan-{artisan_id}",
                    "descriptor": {
                        "name": artisan_name,
                        "short_desc": "Empowered GI artisan",
                    },
                    "categories": categories,
                    "items": items,
                    "fulfillments": [
                        {
                            "id": "F-STANDARD",
                            "type": "Home-Delivery",
                            "tracking": True,
                        }
                    ]
                }
            ]
        }

    def handle_search(self, query: str) -> Dict[str, Any]:
        """Skeleton mock response for BAP search event."""
        return {
            "context": {
                "domain": "nic2004:52110",
                "action": "on_search",
                "bpp_id": self.subscriber_id or "artifex.market",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
            "message": {
                "catalog": self.generate_bpp_catalog("demo-artisan", "Artifex Master Craftsman", [])
            }
        }


ondc_adapter = ONDCSellerAdapter()
