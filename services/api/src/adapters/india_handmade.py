"""
IndiaHandmade (indiahandmade.com) Bulk-Upload Export Adapter.
Generates compliant CSV and JSON datasets for Ministry of Textiles / IndiaHandmade artisan onboarding.
"""

import csv
import io
from typing import Any, Dict, List


def export_india_handmade_json(products: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Transforms Artifex product models into the IndiaHandmade JSON schema.
    """
    rows: List[Dict[str, Any]] = []

    for p in products:
        title = p.get("title", {})
        title_en = title.get("en") if isinstance(title, dict) else str(title)
        title_hi = title.get("hi") if isinstance(title, dict) else title_en

        desc = p.get("description", {})
        desc_en = desc.get("en") if isinstance(desc, dict) else str(desc)

        attrs = p.get("attributes", {})
        materials = p.get("materials") or attrs.get("materials", ["Craft Material"])
        mat_str = ", ".join(materials) if isinstance(materials, list) else str(materials)

        price = float(p.get("price_inr") or p.get("price") or 0.0)
        img_url = ""
        for img in p.get("images", []):
            if isinstance(img, dict) and img.get("is_primary"):
                img_url = img.get("enhanced_storage_path") or img.get("raw_storage_path") or ""
                break
        if not img_url and p.get("images"):
            first_img = p["images"][0]
            if isinstance(first_img, dict):
                img_url = first_img.get("enhanced_storage_path") or first_img.get("raw_storage_path") or ""

        rows.append({
            "SKU_ID": f"IHM-{str(p['id'])[:8].upper()}",
            "PRODUCT_NAME_EN": title_en,
            "PRODUCT_NAME_HI": title_hi,
            "DESCRIPTION_EN": desc_en,
            "CRAFT_CATEGORY": p.get("category_name") or "Indian Handicrafts",
            "GI_TAGGED": "YES" if p.get("gi_tagged") else "NO",
            "STATE_OF_ORIGIN": p.get("state_origin") or "Uttar Pradesh",
            "PRIMARY_MATERIALS": mat_str,
            "CRAFT_TECHNIQUE": attrs.get("technique") or "Handcrafted",
            "SELLING_PRICE_INR": price,
            "MRP_INR": round(price * 1.15, 2),
            "MIN_ORDER_QTY": int(p.get("moq", 1)),
            "AVAILABLE_STOCK": int(p.get("stock_qty", 1)),
            "DISPATCH_LEAD_DAYS": int(p.get("lead_time_days", 7)),
            "SIZE_DIMENSIONS": attrs.get("size") or "Standard",
            "WEIGHT_GRAMS": attrs.get("weight") or "500",
            "CARE_INSTRUCTIONS": attrs.get("care_instructions") or "Clean with soft dry cloth",
            "ARTISAN_NAME": p.get("artisan_name") or "Verified Craftsperson",
            "PRIMARY_IMAGE_URL": img_url or "https://artifex.market/assets/placeholder.jpg",
        })

    return rows


def export_india_handmade_csv(products: List[Dict[str, Any]]) -> str:
    """
    Transforms Artifex products into an IndiaHandmade compliant CSV string.
    """
    json_rows = export_india_handmade_json(products)
    if not json_rows:
        return ""

    output = io.StringIO()
    headers = list(json_rows[0].keys())
    writer = csv.DictWriter(output, fieldnames=headers)
    writer.writeheader()
    for row in json_rows:
        writer.writerow(row)

    return output.getvalue()
