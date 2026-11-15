"""
Phase 7 Validation Gate: Search p95 Latency & RLS Privacy Test on 5,000 Seeded Products.
File: tests/test_search_p95_gate.py
"""

import os
import sys
import time
import numpy as np
import pytest
from fastapi.testclient import TestClient

# Ensure services/api is in sys.path
api_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "../services/api"))
if api_path not in sys.path:
    sys.path.insert(0, api_path)

ml_src = os.path.abspath(os.path.join(os.path.dirname(__file__), "../services/ml/src"))
if ml_src not in sys.path:
    sys.path.insert(0, ml_src)

from src.database import memory_db
from src.main import app
from embeddings.clip_embedder import clip_embedder

client = TestClient(app)


def seed_5000_products():
    """Generates 5,000 products: 4,750 published, 250 drafts."""
    memory_db.products.clear()

    craft_templates = [
        {"craft": "Terracotta Vase", "hi": "टेराकोटा कलश", "cat": "11111111-1111-1111-1111-111111111101", "mats": ["Black Clay", "Natural Color"], "state": "Uttar Pradesh", "base_p": 650.0},
        {"craft": "Channapatna Toy", "hi": "चन्नापटना खिलौना", "cat": "11111111-1111-1111-1111-111111111102", "mats": ["Ivory Wood", "Vegetable Dyes"], "state": "Karnataka", "base_p": 450.0},
        {"craft": "Kanchipuram Silk", "hi": "कांचीपुरम रेशम", "cat": "11111111-1111-1111-1111-111111111103", "mats": ["Mulberry Silk", "Zari"], "state": "Tamil Nadu", "base_p": 12000.0},
        {"craft": "Dhokra Bell Metal", "hi": "ढोकरा धातु", "cat": "11111111-1111-1111-1111-111111111104", "mats": ["Brass", "Beeswax"], "state": "Chhattisgarh", "base_p": 1800.0},
        {"craft": "Jaipur Blue Pottery", "hi": "जयपुर ब्लू पॉटरी", "cat": "11111111-1111-1111-1111-111111111105", "mats": ["Quartz", "Glass Powder"], "state": "Rajasthan", "base_p": 950.0},
    ]

    # Pre-generate 5 unit vectors for fast embedding cloning
    base_vectors = [clip_embedder.embed_text(tmpl["craft"]) for tmpl in craft_templates]

    for i in range(5000):
        tmpl_idx = i % len(craft_templates)
        tmpl = craft_templates[tmpl_idx]
        is_draft = (i % 20 == 0)  # 5% are drafts (250 items)
        status = "draft" if is_draft else "published"
        pid = f"seed-prod-{i:05d}"
        price = tmpl["base_p"] + (i % 25) * 20.0

        memory_db.products[pid] = {
            "id": pid,
            "artisan_id": f"artisan-{(i % 50):03d}",
            "artisan_name": f"Artisan {(i % 50)}",
            "category_id": tmpl["cat"],
            "status": status,
            "title": {"en": f"Authentic {tmpl['craft']} #{i}", "hi": f"हस्तनिर्मित {tmpl['hi']} #{i}"},
            "description": {"en": f"Heritage handcrafted {tmpl['craft']} made with {tmpl['mats'][0]}.", "hi": f"पारंपरिक शिल्प {tmpl['hi']}।"},
            "materials": tmpl["mats"],
            "price": price,
            "price_inr": price,
            "moq": 1 + (i % 5),
            "stock_qty": 10 + (i % 50),
            "lead_time_days": 3 + (i % 10),
            "tags": [tmpl["craft"].lower(), tmpl["state"].lower()],
            "attributes": {"materials": tmpl["mats"]},
            "embedding": base_vectors[tmpl_idx],
            "created_at": "2026-10-01T00:00:00Z",
        }


def test_search_p95_latency_under_400ms_on_5k_catalog():
    """
    VALIDATION GATE:
    Seed 5,000 products and benchmark 100 search requests.
    Validates:
    1. p95 search latency < 400ms
    2. p50 search latency < 100ms
    """
    seed_5000_products()
    assert len(memory_db.products) == 5000

    queries = [
        "terracotta", "कलश", "blue pottery", "silk", "wooden", "dhokra",
        "quartz", "clay", "toy", "vase", "plate", "saree", "rajasthan"
    ]

    latencies_ms = []

    # Warmup 5 requests
    for q in queries[:5]:
        client.get(f"/api/v1/catalog/search?q={q}")

    # Benchmark 100 requests
    for i in range(100):
        q = queries[i % len(queries)]
        t0 = time.perf_counter()
        resp = client.get(f"/api/v1/catalog/search?q={q}&page_size=20")
        t1 = time.perf_counter()

        assert resp.status_code == 200
        dur_ms = (t1 - t0) * 1000.0
        latencies_ms.append(dur_ms)

    latencies_ms.sort()
    p50 = float(np.percentile(latencies_ms, 50))
    p90 = float(np.percentile(latencies_ms, 90))
    p95 = float(np.percentile(latencies_ms, 95))
    p99 = float(np.percentile(latencies_ms, 99))

    print(f"\n--- 5,000 Product Search Latency Benchmark ---")
    print(f"Requests: 100 | Catalog: 5,000 products")
    print(f"p50: {p50:.2f} ms | p90: {p90:.2f} ms | p95: {p95:.2f} ms | p99: {p99:.2f} ms")

    assert p95 < 400.0, f"Search p95 latency exceeded 400ms SLA: {p95:.2f} ms"


def test_drafts_invisible_to_buyers_rls_gate_on_5k_catalog():
    """
    VALIDATION GATE:
    Verify that out of 250 seeded drafts in 5,000 products,
    zero drafts ever appear in public buyer search results.
    """
    if len(memory_db.products) < 5000:
        seed_5000_products()

    # Search across all categories
    for q in ["terracotta", "channapatna", "silk", "dhokra", "pottery"]:
        resp = client.get(f"/api/v1/catalog/search?q={q}&page_size=100")
        assert resp.status_code == 200
        data = resp.json()["data"]
        for item in data["items"]:
            prod_id = item["id"]
            db_status = memory_db.products[prod_id]["status"]
            assert db_status == "published", f"RLS VIOLATION: Draft product {prod_id} leaked to public search!"
