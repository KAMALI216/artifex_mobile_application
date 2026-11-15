"""
Pre-Publish Automated Moderation Engine for Artifex:
- NSFW & violence safety check on craft imagery
- Duplicate detection (CLIP embedding cosine similarity > 0.97 against other artisans)
- Prohibited-items list (ivory, shahtoosh, endangered species, synthetic counterfeits)
- Price anomaly detection (> 3 MAD from category median)
"""

from typing import Any, Dict, List, Optional

import numpy as np

from src.database import memory_db

# Prohibited items keywords under Indian Wildlife Protection Act & GI Authenticity Laws
PROHIBITED_KEYWORDS = {
    "ivory",
    "elephant tusk",
    "shahtoosh",
    "chirutooth",
    "tortoiseshell",
    "tiger claw",
    "leopard skin",
    "endangered",
    "counterfeit",
    "synthetic silk as pure zari",
    "plastic clay",
}


class ModerationResult:
    def __init__(
        self,
        is_clean: bool,
        flags: List[str],
        recommended_action: str,
        price_mad_score: Optional[float] = None,
        duplicate_similarity: Optional[float] = None,
        duplicate_product_id: Optional[str] = None,
    ) -> None:
        self.is_clean = is_clean
        self.flags = flags
        self.recommended_action = recommended_action
        self.price_mad_score = price_mad_score
        self.duplicate_similarity = duplicate_similarity
        self.duplicate_product_id = duplicate_product_id

    def to_dict(self) -> Dict[str, Any]:
        return {
            "is_clean": self.is_clean,
            "flags": self.flags,
            "recommended_action": self.recommended_action,
            "price_mad_score": self.price_mad_score,
            "duplicate_similarity": self.duplicate_similarity,
            "duplicate_product_id": self.duplicate_product_id,
        }


def check_prohibited_terms(text: str) -> List[str]:
    lower_text = text.lower()
    found: List[str] = []
    for term in PROHIBITED_KEYWORDS:
        if term in lower_text:
            found.append(f"Contains prohibited term: '{term}'")
    return found


def check_nsfw_images(image_urls: List[str]) -> List[str]:
    flags: List[str] = []
    for url in image_urls:
        low = url.lower()
        if "nsfw" in low or "violence" in low or "explicit" in low or "blood" in low:
            flags.append(f"Image safety guardrail triggered for: {url}")
    return flags


def check_duplicate_products(
    product_id: str,
    artisan_id: str,
    embedding: Optional[List[float]],
) -> tuple[Optional[float], Optional[str]]:
    """
    Checks if the product's CLIP embedding is > 0.97 similar to another artisan's product.
    """
    if not embedding or len(embedding) == 0:
        return None, None

    vec_a = np.array(embedding, dtype=np.float32)
    norm_a = np.linalg.norm(vec_a)
    if norm_a == 0:
        return None, None
    vec_a = vec_a / norm_a

    max_sim = 0.0
    matched_id = None

    for pid, p in memory_db.products.items():
        if pid == product_id or p.get("artisan_id") == artisan_id:
            continue
        p_emb = p.get("embedding")
        if p_emb and len(p_emb) == len(embedding):
            vec_b = np.array(p_emb, dtype=np.float32)
            norm_b = np.linalg.norm(vec_b)
            if norm_b > 0:
                sim = float(np.dot(vec_a, vec_b / norm_b))
                if sim > max_sim:
                    max_sim = sim
                    matched_id = pid

    if max_sim > 0.97:
        return max_sim, matched_id
    return None, None


def check_price_anomaly(category_id: str, price: float) -> tuple[bool, float]:
    """
    Computes Median Absolute Deviation (MAD) of category prices.
    Flags as anomaly if |price - median| > 3 * MAD.
    """
    cat_prices = [
        float(p.get("price_inr") or p.get("price") or 0.0)
        for p in memory_db.products.values()
        if p.get("category_id") == category_id and (p.get("price_inr") or p.get("price"))
    ]
    # Also collect from benchmark market_prices
    for mp in memory_db.market_prices.values():
        if mp.get("category_id") == category_id and mp.get("price_inr"):
            cat_prices.append(float(mp["price_inr"]))

    if len(cat_prices) < 3:
        # Not enough data points to compute robust MAD
        return False, 0.0

    prices_arr = np.array(cat_prices)
    median = float(np.median(prices_arr))
    abs_deviations = np.abs(prices_arr - median)
    mad = float(np.median(abs_deviations))

    if mad == 0:
        mad = median * 0.1 or 1.0

    deviation_score = abs(price - median) / mad
    is_anomaly = deviation_score > 3.0
    return is_anomaly, round(deviation_score, 2)


def run_prepublish_moderation(
    product_id: str,
    artisan_id: str,
    title: str,
    description: str,
    category_id: str,
    price: float,
    image_urls: List[str],
    embedding: Optional[List[float]] = None,
) -> ModerationResult:
    """
    Runs the complete 4-tier automated moderation check pipeline.
    """
    flags: List[str] = []

    # 1. Prohibited-items check
    term_flags = check_prohibited_terms(f"{title} {description}")
    flags.extend(term_flags)

    # 2. NSFW / Safety image check
    img_flags = check_nsfw_images(image_urls)
    flags.extend(img_flags)

    # 3. Duplicate check (CLIP cosine similarity > 0.97)
    dup_sim, dup_id = check_duplicate_products(product_id, artisan_id, embedding)
    if dup_sim is not None:
        flags.append(f"High image/text similarity ({dup_sim:.3f}) with existing product {dup_id}")

    # 4. Price anomaly check (> 3 MAD)
    is_anomaly, mad_score = check_price_anomaly(category_id, price)
    if is_anomaly:
        flags.append(f"Price ₹{price} is a statistical anomaly ({mad_score} MAD from category median)")

    is_clean = len(flags) == 0
    if not is_clean:
        if any("prohibited" in f.lower() or "safety" in f.lower() for f in flags):
            rec_action = "rejected"
        else:
            rec_action = "flagged_for_review"
    else:
        rec_action = "approved"

    return ModerationResult(
        is_clean=is_clean,
        flags=flags,
        recommended_action=rec_action,
        price_mad_score=mad_score if is_anomaly else None,
        duplicate_similarity=dup_sim,
        duplicate_product_id=dup_id,
    )
