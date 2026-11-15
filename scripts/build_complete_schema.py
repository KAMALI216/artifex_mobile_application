import os
from pathlib import Path

def main():
    root = Path(__file__).resolve().parent.parent
    migrations_dir = root / "supabase" / "migrations"
    output_file = root / "supabase" / "complete_schema.sql"

    migration_files = sorted(migrations_dir.glob("*.sql"))
    print(f"[*] Found {len(migration_files)} migration files in {migrations_dir}")

    header = """-- ============================================================================
-- ARTIFEX COMPLETE POSTGRESQL / SUPABASE PRODUCTION DATABASE SCHEMA
-- ============================================================================
-- Purpose: Complete, unified, single-file schema initialization for the Artifex
--          platform. Can be executed directly in the Supabase Dashboard SQL Editor
--          or via psql / asyncpg migration scripts.
--
-- Components Included:
--   1. Extensions & Enums (pgvector, pgcrypto, citext, role/order/job enums)
--   2. Core Identity & User Tables (profiles, artisan_profiles, buyer_profiles, craft_clusters)
--   3. Marketplace Tables (products, images, cost_sheets, price_suggestions, rfqs, orders, ai_jobs)
--   4. Performance Indexes (B-tree, GIN full-text search, HNSW vector embeddings)
--   5. Business Functions & State Triggers (updated_at, order state machine, job leasing)
--   6. Analytics Views & Materialized Views (artisan leaderboards, craft demand)
--   7. Core Row Level Security (RLS) Policies (Buyer/Artisan isolation)
--   8. Supabase Storage Buckets & Policies
--   9. Scheduled Cron Jobs (pg_cron queue janitor & analytics refresh)
--  10. Marketplace Order Lifecycle & Dispute Resolution
--  11. Hardened Operational Tables, DPDP Consent Records, Feature Flags & Exact Storage RLS
-- ============================================================================

"""
    sections = [header]

    for idx, f in enumerate(migration_files, 1):
        content = f.read_text(encoding="utf-8").strip()
        banner = f"""
-- ############################################################################
-- SECTION {idx:02d} OF {len(migration_files):02d}: {f.name}
-- #################################################================###########

"""
        sections.append(banner + content + "\n")

    output_file.write_text("\n".join(sections), encoding="utf-8")
    print(f"[+] Successfully generated complete schema at: {output_file}")
    print(f"[+] Total size: {output_file.stat().st_size:,} bytes")

if __name__ == "__main__":
    main()

