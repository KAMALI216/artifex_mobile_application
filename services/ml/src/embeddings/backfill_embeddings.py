"""
Backfill CLIP Embeddings Script.
Scans the products table for records missing 512-d embeddings,
computes multimodal CLIP vectors from titles, descriptions, and materials,
and persists them to products.embedding.
"""

import os
import sys
from typing import Any, Dict, List, Optional

# Ensure services/ml is in path
current_dir = os.path.dirname(os.path.abspath(__file__))
ml_src_path = os.path.abspath(os.path.join(current_dir, ".."))
if ml_src_path not in sys.path:
    sys.path.insert(0, ml_src_path)

from embeddings.clip_embedder import clip_embedder


def get_supabase():
    try:
        from supabase import create_client
        supabase_url = os.getenv("SUPABASE_URL", "http://127.0.0.1:54321")
        service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "local-dev-service-role-key")
        return create_client(supabase_url, service_key)
    except Exception:
        return None


def backfill_product_embeddings(
    products: Optional[List[Dict[str, Any]]] = None,
    batch_size: int = 50
) -> Dict[str, Any]:
    """
    Backfills 512-d CLIP embeddings for given products or from Supabase.
    Returns audit statistics (total_processed, backfilled_count, errors).
    """
    client = get_supabase()
    backfilled_count = 0
    errors: List[str] = []

    # If products list not supplied, load from database
    if products is None:
        if client:
            try:
                res = client.table("products").select("id, title, description, attributes, embedding").is_("embedding", "null").limit(500).execute()
                products = res.data or []
            except Exception as e:
                errors.append(f"Failed to query database: {e}")
                products = []
        else:
            products = []

    for item in products:
        try:
            prod_id = item.get("id")
            title_obj = item.get("title", {})
            title_text = title_obj.get("en") if isinstance(title_obj, dict) else str(title_obj)
            desc_obj = item.get("description", {})
            desc_text = desc_obj.get("en") if isinstance(desc_obj, dict) else str(desc_obj)
            attrs = item.get("attributes", {})
            materials = attrs.get("materials", [])
            mat_text = " ".join(materials) if isinstance(materials, list) else str(materials)

            combined_text = f"{title_text} {desc_text} {mat_text}".strip()
            if not combined_text:
                combined_text = "Authentic handcrafted Indian craft"

            # Compute 512-d vector
            vector_512 = clip_embedder.embed_text(combined_text)

            item["embedding"] = vector_512
            backfilled_count += 1

            if client and prod_id:
                client.table("products").update({"embedding": vector_512}).eq("id", prod_id).execute()

        except Exception as exc:
            errors.append(f"Product {item.get('id')}: {exc}")

    return {
        "total_scanned": len(products),
        "backfilled_count": backfilled_count,
        "errors_count": len(errors),
        "errors": errors[:5],
    }


if __name__ == "__main__":
    print("Starting CLIP embeddings backfill...")
    stats = backfill_product_embeddings()
    print(f"Backfill complete: {stats}")
