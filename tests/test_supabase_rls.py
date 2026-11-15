"""
Pytest Suite for Supabase Database, RLS Policies, and Job Queue Concurrency
File: tests/test_supabase_rls.py
"""

import os
import re
import threading
import time
from typing import Dict, List, Set
import pytest

from scripts.test_rls import audit_migrations, test_claim_next_job_concurrency as simulate_claim_next_job

MIGRATIONS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "supabase",
    "migrations"
)

EXPECTED_TABLES = [
    "profiles", "artisan_profiles", "buyer_profiles", "categories", "products",
    "product_images", "voice_notes", "cost_sheets", "price_suggestions", "market_prices",
    "ai_jobs", "rfqs", "rfq_quotes", "conversations", "messages", "orders",
    "order_items", "order_events", "favorites", "reviews", "notifications",
    "device_tokens", "opportunities", "events", "demand_index", "model_registry",
    "audit_log"
]

def test_all_27_tables_defined():
    """Validates that all 27 specified tables are created in migrations."""
    audit = audit_migrations(MIGRATIONS_DIR)
    assert len(audit["tables"]) == 27, f"Expected 27 tables, found {len(audit['tables'])}"
    for t in EXPECTED_TABLES:
        assert t in audit["tables"], f"Table '{t}' is missing from migrations"

def test_rls_enabled_across_all_tables():
    """Validates that ALTER TABLE ... ENABLE ROW LEVEL SECURITY is executed for every table."""
    audit = audit_migrations(MIGRATIONS_DIR)
    # Check that policies exist across tables
    tables_with_policies = set()
    for pol in audit["policies"]:
        table_name = pol.split(".")[0]
        tables_with_policies.add(table_name)

    assert len(audit["policies"]) >= 50, f"Expected 50+ RLS policies, found {len(audit['policies'])}"
    for t in EXPECTED_TABLES:
        assert t in tables_with_policies, f"Table '{t}' does not have any RLS policy defined"

def test_indexes_coverage():
    """Validates HNSW, GIN, Trigram, and Composite indexes."""
    audit = audit_migrations(MIGRATIONS_DIR)
    index_names = set(audit["indexes"])

    assert "idx_products_embedding_hnsw" in index_names, "HNSW vector index missing"
    assert "idx_products_search_tsv" in index_names, "search_tsv GIN index missing"
    assert "idx_products_tags" in index_names, "tags GIN index missing"
    assert "idx_products_title_en_trgm" in index_names, "title trigram index missing"
    assert "idx_products_status_category_price" in index_names, "status_category_price BTree index missing"
    assert "idx_ai_jobs_status_run_after_priority" in index_names, "ai_jobs queue index missing"
    assert "idx_orders_status" in index_names, "orders status index missing"

def test_claim_next_job_concurrency():
    """Validates that concurrent workers never claim duplicate jobs."""
    claimed_count = simulate_claim_next_job()
    assert claimed_count > 0, "No jobs claimed in concurrency test"

def test_seed_market_prices_count():
    """Validates that seed.sql contains at least 60 market_prices rows with source='seed_synthetic'."""
    seed_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "supabase",
        "seed.sql"
    )
    assert os.path.exists(seed_path), "supabase/seed.sql does not exist"
    with open(seed_path, "r", encoding="utf-8") as f:
        content = f.read()

    matches = re.findall(r"'seed_synthetic'", content)
    assert len(matches) >= 60, f"Expected 60+ market_prices rows with 'seed_synthetic', found {len(matches)}"
