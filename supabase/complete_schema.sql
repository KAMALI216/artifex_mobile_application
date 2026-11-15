-- ============================================================================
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



-- ############################################################################
-- SECTION 01 OF 11: 20261027000001_extensions_and_enums.sql
-- #################################################================###########

-- Migration: 20261027000001_extensions_and_enums.sql
-- Description: Initialize PostgreSQL extensions and core ENUM types for Artifex
-- Re-runnable: Yes

-- ============================================================================
-- 1. EXTENSIONS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "unaccent";
CREATE EXTENSION IF NOT EXISTS "vector";

-- pg_cron is managed by Supabase; wrapped in a safe block for non-superuser environments
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS "pg_cron";
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron extension initialization deferred: %', SQLERRM;
END $$;

-- ============================================================================
-- 2. ENUM TYPES
-- ============================================================================

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('artisan', 'buyer', 'admin');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'buyer_type') THEN
        CREATE TYPE buyer_type AS ENUM ('retailer', 'wholesaler', 'exporter', 'individual');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_status') THEN
        CREATE TYPE product_status AS ENUM ('draft', 'pending_review', 'published', 'archived');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
        CREATE TYPE order_status AS ENUM (
            'enquiry',
            'negotiation',
            'confirmed',
            'in_production',
            'ready_to_ship',
            'shipped',
            'delivered',
            'cancelled'
        );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rfq_status') THEN
        CREATE TYPE rfq_status AS ENUM ('open', 'quoted', 'accepted', 'closed', 'expired');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_job_type') THEN
        CREATE TYPE ai_job_type AS ENUM (
            'image_enhance',
            'asr',
            'translate',
            'describe',
            'price',
            'embed',
            'insights'
        );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_job_status') THEN
        CREATE TYPE ai_job_status AS ENUM (
            'queued',
            'running',
            'succeeded',
            'failed',
            'cancelled'
        );
    END IF;
END $$;

-- ============================================================================
-- 3. GLOBAL TIMESTAMP TRIGGER FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ############################################################################
-- SECTION 02 OF 11: 20261027000002_core_tables.sql
-- #################################################================###########

-- Migration: 20261027000002_core_tables.sql
-- Description: Core tables: Profiles, Categories, Products, Media, Cost Sheets, and Pricing
-- Re-runnable: Yes

-- ============================================================================
-- 1. PROFILES & PERSONAS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role user_role NOT NULL DEFAULT 'artisan',
    full_name TEXT NOT NULL,
    phone TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'hi',
    avatar_url TEXT,
    state TEXT,
    district TEXT,
    pincode TEXT,
    onboarding_done BOOLEAN NOT NULL DEFAULT FALSE,
    consent_ai_at TIMESTAMPTZ,
    analytics_opt_out BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Artisan Profiles
CREATE TABLE IF NOT EXISTS public.artisan_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
    craft_type TEXT,
    craft_cluster TEXT,
    years_experience INTEGER NOT NULL DEFAULT 0 CHECK (years_experience >= 0),
    bio JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    story_audio_path TEXT,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0.00 CHECK (rating_avg >= 0.00 AND rating_avg <= 5.00),
    rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_artisan_profiles_updated_at
BEFORE UPDATE ON public.artisan_profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Buyer Profiles
CREATE TABLE IF NOT EXISTS public.buyer_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
    business_name TEXT,
    buyer_type buyer_type NOT NULL DEFAULT 'individual',
    gst_number TEXT,
    city TEXT,
    interests TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    monthly_volume_band TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_buyer_profiles_updated_at
BEFORE UPDATE ON public.buyer_profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 2. CATEGORIES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    icon TEXT,
    typical_materials TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON public.categories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Backward compatibility view for legacy endpoints
CREATE OR REPLACE VIEW public.craft_categories AS 
SELECT 
    id, 
    slug, 
    COALESCE(name->>'en', slug) AS name_en, 
    COALESCE(name->>'hi', name->>'en', slug) AS name_hi, 
    icon AS icon_name,
    parent_id,
    typical_materials,
    created_at, 
    updated_at 
FROM public.categories;

-- ============================================================================
-- 3. PRODUCTS & MEDIA
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.categories(id),
    status product_status NOT NULL DEFAULT 'draft',
    title JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    description JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    craft_story JSONB DEFAULT '{"en": ""}'::jsonb,
    tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    attributes JSONB NOT NULL DEFAULT '{"material": "", "size": "", "weight_g": 0, "colour": "", "technique": "", "use": ""}'::jsonb,
    price_inr NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (price_inr >= 0),
    moq INTEGER NOT NULL DEFAULT 1 CHECK (moq >= 1),
    stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    lead_time_days INTEGER NOT NULL DEFAULT 7 CHECK (lead_time_days >= 0),
    source_language TEXT NOT NULL DEFAULT 'hi',
    ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
    ai_confidence NUMERIC(4,3) CHECK (ai_confidence >= 0 AND ai_confidence <= 1.0),
    embedding vector(512),
    search_tsv TSVECTOR,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Product Images
CREATE TABLE IF NOT EXISTS public.product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    original_path TEXT NOT NULL,
    enhanced_path TEXT,
    thumb_path TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    enhancement_meta JSONB NOT NULL DEFAULT '{"steps": [], "psnr": null, "ssim": null, "delta_e": null, "clip_sim": null, "guardrail_passed": null, "model_versions": {}}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_product_images_updated_at
BEFORE UPDATE ON public.product_images
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Voice Notes
CREATE TABLE IF NOT EXISTS public.voice_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    audio_path TEXT NOT NULL,
    duration_s NUMERIC(6,2) CHECK (duration_s >= 0),
    detected_language TEXT,
    transcript TEXT,
    asr_confidence NUMERIC(4,3) CHECK (asr_confidence >= 0 AND asr_confidence <= 1.0),
    asr_model TEXT,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_voice_notes_updated_at
BEFORE UPDATE ON public.voice_notes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. COST SHEETS & PRICING
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cost_sheets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    materials JSONB[] NOT NULL DEFAULT ARRAY[]::JSONB[], -- each: {name, qty, unit, unit_cost}
    material_cost NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (material_cost >= 0),
    labour_hours NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (labour_hours >= 0),
    labour_rate_hr NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (labour_rate_hr >= 0),
    skill_level INTEGER CHECK (skill_level BETWEEN 1 AND 5),
    packaging_cost NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (packaging_cost >= 0),
    delivery_cost NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (delivery_cost >= 0),
    desired_margin_pct NUMERIC(5,2) NOT NULL DEFAULT 20.00 CHECK (desired_margin_pct >= 0 AND desired_margin_pct <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_cost_sheets_updated_at
BEFORE UPDATE ON public.cost_sheets
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Price Suggestions
CREATE TABLE IF NOT EXISTS public.price_suggestions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    cost_sheet_id UUID REFERENCES public.cost_sheets(id) ON DELETE SET NULL,
    suggested_price NUMERIC(12,2) NOT NULL CHECK (suggested_price >= 0),
    price_low NUMERIC(12,2) CHECK (price_low >= 0),
    price_high NUMERIC(12,2) CHECK (price_high >= 0),
    breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    market_comparables JSONB NOT NULL DEFAULT '[]'::jsonb,
    explanation JSONB NOT NULL DEFAULT '{}'::jsonb,
    model_version TEXT,
    accepted BOOLEAN NOT NULL DEFAULT FALSE,
    final_price NUMERIC(12,2) CHECK (final_price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_price_suggestions_updated_at
BEFORE UPDATE ON public.price_suggestions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Market Prices
CREATE TABLE IF NOT EXISTS public.market_prices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id),
    material TEXT NOT NULL,
    region TEXT NOT NULL,
    price_inr NUMERIC(12,2) NOT NULL CHECK (price_inr >= 0),
    unit TEXT NOT NULL,
    source TEXT NOT NULL,
    source_url TEXT,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_market_prices_updated_at
BEFORE UPDATE ON public.market_prices
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();


-- ############################################################################
-- SECTION 03 OF 11: 20261027000003_marketplace_tables.sql
-- #################################################================###########

-- Migration: 20261027000003_marketplace_tables.sql
-- Description: Marketplace tables: AI Jobs Queue, RFQs, Quotes, Messaging, Orders, Reviews, and Governance
-- Re-runnable: Yes

-- ============================================================================
-- 1. AI JOB QUEUE (Replaces Redis / Celery)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ai_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type ai_job_type NOT NULL,
    status ai_job_status NOT NULL DEFAULT 'queued',
    priority INTEGER NOT NULL DEFAULT 0,
    input JSONB NOT NULL DEFAULT '{}'::jsonb,
    output JSONB,
    model_name TEXT,
    model_version TEXT,
    confidence NUMERIC(4,3) CHECK (confidence >= 0 AND confidence <= 1.0),
    latency_ms INTEGER CHECK (latency_ms >= 0),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
    locked_at TIMESTAMPTZ,
    locked_by TEXT,
    error TEXT,
    trace_id TEXT,
    run_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_ai_jobs_updated_at
BEFORE UPDATE ON public.ai_jobs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 2. B2B RFQS & QUOTES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rfqs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.categories(id),
    title TEXT NOT NULL,
    spec JSONB NOT NULL DEFAULT '{}'::jsonb,
    qty INTEGER NOT NULL CHECK (qty > 0),
    target_price NUMERIC(12,2) CHECK (target_price >= 0),
    needed_by DATE,
    status rfq_status NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_rfqs_updated_at
BEFORE UPDATE ON public.rfqs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.rfq_quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rfq_id UUID NOT NULL REFERENCES public.rfqs(id) ON DELETE CASCADE,
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
    qty INTEGER NOT NULL CHECK (qty > 0),
    lead_time_days INTEGER NOT NULL CHECK (lead_time_days >= 0),
    note TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_rfq_quotes_updated_at
BEFORE UPDATE ON public.rfq_quotes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 3. CHAT & MESSAGING
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    rfq_id UUID REFERENCES public.rfqs(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_conversations_updated_at
BEFORE UPDATE ON public.conversations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    body TEXT,
    original_lang TEXT NOT NULL DEFAULT 'en',
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    audio_path TEXT,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_messages_updated_at
BEFORE UPDATE ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. ORDERS & FULFILLMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id UUID NOT NULL REFERENCES public.profiles(id),
    artisan_id UUID NOT NULL REFERENCES public.profiles(id),
    rfq_id UUID REFERENCES public.rfqs(id) ON DELETE SET NULL,
    status order_status NOT NULL DEFAULT 'enquiry',
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
    shipping NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (shipping >= 0),
    total NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (total >= 0),
    ship_address JSONB NOT NULL DEFAULT '{}'::jsonb,
    tracking_no TEXT,
    carrier TEXT,
    expected_delivery DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_orders_updated_at
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id),
    qty INTEGER NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_order_items_updated_at
BEFORE UPDATE ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.order_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    status order_status NOT NULL,
    note TEXT,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_order_events_updated_at
BEFORE UPDATE ON public.order_events
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 5. SOCIAL, FEEDBACK & NOTIFICATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.favorites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, product_id)
);

CREATE TRIGGER trg_favorites_updated_at
BEFORE UPDATE ON public.favorites
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_reviews_updated_at
BEFORE UPDATE ON public.reviews
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_notifications_updated_at
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.device_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    token TEXT NOT NULL,
    platform TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, token)
);

CREATE TRIGGER trg_device_tokens_updated_at
BEFORE UPDATE ON public.device_tokens
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 6. DISCOVERY, TELEMETRY & GOVERNANCE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.opportunities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    kind TEXT NOT NULL CHECK (kind IN ('scheme', 'marketplace', 'exhibition')),
    url TEXT,
    region TEXT,
    deadline DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_opportunities_updated_at
BEFORE UPDATE ON public.opportunities
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- First-party event log (immutable telemetry)
CREATE TABLE IF NOT EXISTS public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    session_id TEXT,
    name TEXT NOT NULL,
    props JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.demand_index (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id),
    week DATE NOT NULL,
    state TEXT NOT NULL,
    score NUMERIC(5,2) NOT NULL CHECK (score >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_demand_index_updated_at
BEFORE UPDATE ON public.demand_index
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.model_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    version TEXT NOT NULL,
    stage TEXT NOT NULL,
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    mlflow_run_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_model_registry_updated_at
BEFORE UPDATE ON public.model_registry
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Audit log (immutable)
CREATE TABLE IF NOT EXISTS public.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id UUID,
    diff JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ############################################################################
-- SECTION 04 OF 11: 20261027000004_indexes.sql
-- #################################################================###########

-- Migration: 20261027000004_indexes.sql
-- Description: Performance, Search, and Vector Indexes across all tables
-- Re-runnable: Yes

-- ============================================================================
-- 1. PRODUCTS: FULL-TEXT, TRIGRAM, AND VECTOR INDEXES
-- ============================================================================

-- GIN on search_tsv for fast lexical full-text search
CREATE INDEX IF NOT EXISTS idx_products_search_tsv 
ON public.products USING gin (search_tsv);

-- GIN on tags for taxonomy array intersection queries
CREATE INDEX IF NOT EXISTS idx_products_tags 
ON public.products USING gin (tags);

-- Trigram indexes on titles for typo-tolerant fuzzy search
CREATE INDEX IF NOT EXISTS idx_products_title_en_trgm 
ON public.products USING gin ((title->>'en') gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_title_hi_trgm 
ON public.products USING gin ((title->>'hi') gin_trgm_ops);

-- HNSW index for sub-millisecond multimodal CLIP similarity search (cosine distance)
CREATE INDEX IF NOT EXISTS idx_products_embedding_hnsw 
ON public.products USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- Composite B-Tree for faceted catalog browsing and price filtering
CREATE INDEX IF NOT EXISTS idx_products_status_category_price 
ON public.products (status, category_id, price_inr);

-- B-Tree on artisan_id for artisan catalog management
CREATE INDEX IF NOT EXISTS idx_products_artisan_id 
ON public.products (artisan_id);

-- ============================================================================
-- 2. AI JOBS QUEUE INDEXES
-- ============================================================================

-- B-Tree composite on (status, run_after, priority) for queue polling
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status_run_after_priority 
ON public.ai_jobs (status, run_after, priority);

-- High-performance partial index specifically for FOR UPDATE SKIP LOCKED claims
CREATE INDEX IF NOT EXISTS idx_ai_jobs_claim_queue 
ON public.ai_jobs (priority DESC, run_after ASC, created_at ASC) 
WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS idx_ai_jobs_user_id 
ON public.ai_jobs (user_id);

-- ============================================================================
-- 3. ORDERS & TRANSACTIONS INDEXES
-- ============================================================================

-- B-Tree on orders(status)
CREATE INDEX IF NOT EXISTS idx_orders_status 
ON public.orders (status);

-- B-Tree on orders(buyer_id)
CREATE INDEX IF NOT EXISTS idx_orders_buyer_id 
ON public.orders (buyer_id);

-- B-Tree on orders(artisan_id)
CREATE INDEX IF NOT EXISTS idx_orders_artisan_id 
ON public.orders (artisan_id);

CREATE INDEX IF NOT EXISTS idx_orders_rfq_id 
ON public.orders (rfq_id);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id 
ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_product_id 
ON public.order_items (product_id);

CREATE INDEX IF NOT EXISTS idx_order_events_order_id 
ON public.order_events (order_id);

-- ============================================================================
-- 4. B2B RFQS & QUOTES INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_rfqs_buyer_id 
ON public.rfqs (buyer_id);

CREATE INDEX IF NOT EXISTS idx_rfqs_category_status 
ON public.rfqs (category_id, status);

CREATE INDEX IF NOT EXISTS idx_rfqs_needed_by 
ON public.rfqs (needed_by) 
WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_rfq_quotes_rfq_id 
ON public.rfq_quotes (rfq_id);

CREATE INDEX IF NOT EXISTS idx_rfq_quotes_artisan_id 
ON public.rfq_quotes (artisan_id);

-- ============================================================================
-- 5. MESSAGING, MEDIA, AND SOCIAL INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_conversations_participants 
ON public.conversations (buyer_id, artisan_id);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created 
ON public.messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_product_images_product_pos 
ON public.product_images (product_id, position ASC);

CREATE INDEX IF NOT EXISTS idx_voice_notes_artisan 
ON public.voice_notes (artisan_id);

CREATE INDEX IF NOT EXISTS idx_voice_notes_product 
ON public.voice_notes (product_id);

CREATE INDEX IF NOT EXISTS idx_cost_sheets_product 
ON public.cost_sheets (product_id);

CREATE INDEX IF NOT EXISTS idx_price_suggestions_product 
ON public.price_suggestions (product_id);

CREATE INDEX IF NOT EXISTS idx_market_prices_category_mat 
ON public.market_prices (category_id, material, region);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread 
ON public.notifications (user_id, read_at) 
WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_events_user_name_created 
ON public.events (user_id, name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_demand_index_category_week 
ON public.demand_index (category_id, week DESC);


-- ############################################################################
-- SECTION 05 OF 11: 20261027000005_functions_and_triggers.sql
-- #################################################================###########

-- Migration: 20261027000005_functions_and_triggers.sql
-- Description: Core functions, triggers, full-text search, queue worker, and semantic search
-- Re-runnable: Yes

-- ============================================================================
-- 1. PRODUCTS SEARCH TSVECTOR GENERATOR TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.compute_products_search_tsv()
RETURNS TRIGGER AS $$
DECLARE
    all_text TEXT := '';
    val TEXT;
BEGIN
    -- Extract all strings from title JSONB (all languages)
    IF NEW.title IS NOT NULL THEN
        FOR val IN SELECT value FROM jsonb_each_text(NEW.title) LOOP
            all_text := all_text || ' ' || val;
        END LOOP;
    END IF;

    -- Extract all strings from description JSONB
    IF NEW.description IS NOT NULL THEN
        FOR val IN SELECT value FROM jsonb_each_text(NEW.description) LOOP
            all_text := all_text || ' ' || val;
        END LOOP;
    END IF;

    -- Extract all strings from craft_story JSONB
    IF NEW.craft_story IS NOT NULL THEN
        FOR val IN SELECT value FROM jsonb_each_text(NEW.craft_story) LOOP
            all_text := all_text || ' ' || val;
        END LOOP;
    END IF;

    -- Append tags
    IF NEW.tags IS NOT NULL AND array_length(NEW.tags, 1) > 0 THEN
        all_text := all_text || ' ' || array_to_string(NEW.tags, ' ');
    END IF;

    -- Convert unaccented multi-language text to simple tsvector
    NEW.search_tsv := to_tsvector('simple', unaccent(all_text));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_products_search_tsv ON public.products;
CREATE TRIGGER trg_products_search_tsv
BEFORE INSERT OR UPDATE OF title, description, craft_story, tags
ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.compute_products_search_tsv();

-- ============================================================================
-- 2. AUTH USER SIGNUP TO PROFILE TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    user_role_val user_role := 'artisan';
    user_name_val TEXT := 'Artisan / User';
BEGIN
    IF NEW.raw_user_meta_data->>'role' IS NOT NULL THEN
        BEGIN
            user_role_val := (NEW.raw_user_meta_data->>'role')::user_role;
        EXCEPTION WHEN OTHERS THEN
            user_role_val := 'artisan';
        END;
    END IF;

    IF NEW.raw_user_meta_data->>'full_name' IS NOT NULL AND length(NEW.raw_user_meta_data->>'full_name') > 0 THEN
        user_name_val := NEW.raw_user_meta_data->>'full_name';
    ELSIF NEW.raw_user_meta_data->>'name' IS NOT NULL AND length(NEW.raw_user_meta_data->>'name') > 0 THEN
        user_name_val := NEW.raw_user_meta_data->>'name';
    END IF;

    INSERT INTO public.profiles (
        id,
        role,
        full_name,
        phone,
        preferred_language,
        avatar_url,
        state,
        district,
        pincode
    )
    VALUES (
        NEW.id,
        user_role_val,
        user_name_val,
        NEW.phone,
        COALESCE(NEW.raw_user_meta_data->>'preferred_language', 'hi'),
        NEW.raw_user_meta_data->>'avatar_url',
        NEW.raw_user_meta_data->>'state',
        NEW.raw_user_meta_data->>'district',
        NEW.raw_user_meta_data->>'pincode'
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

    IF user_role_val = 'artisan' THEN
        INSERT INTO public.artisan_profiles (
            profile_id,
            craft_type,
            craft_cluster,
            years_experience
        )
        VALUES (
            NEW.id,
            NEW.raw_user_meta_data->>'craft_type',
            NEW.raw_user_meta_data->>'craft_cluster',
            COALESCE((NEW.raw_user_meta_data->>'years_experience')::INTEGER, 0)
        )
        ON CONFLICT (profile_id) DO NOTHING;
    ELSIF user_role_val = 'buyer' THEN
        INSERT INTO public.buyer_profiles (
            profile_id,
            business_name,
            buyer_type,
            gst_number,
            city
        )
        VALUES (
            NEW.id,
            COALESCE(NEW.raw_user_meta_data->>'business_name', user_name_val),
            COALESCE((NEW.raw_user_meta_data->>'buyer_type')::buyer_type, 'individual'),
            NEW.raw_user_meta_data->>'gst_number',
            NEW.raw_user_meta_data->>'city'
        )
        ON CONFLICT (profile_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Connect trigger to auth.users if available
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
        DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
        CREATE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
    END IF;
END $$;

-- ============================================================================
-- 3. ORDER STATUS LIFECYCLE & NOTIFICATION TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_order_status_change()
RETURNS TRIGGER AS $$
DECLARE
    event_note TEXT;
BEGIN
    IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) OR (TG_OP = 'INSERT') THEN
        event_note := 'Order status updated to ' || NEW.status::text;

        -- Record in audit order_events
        INSERT INTO public.order_events (order_id, status, note, actor_id)
        VALUES (NEW.id, NEW.status, event_note, auth.uid());

        -- Notify buyer
        INSERT INTO public.notifications (user_id, type, payload)
        VALUES (
            NEW.buyer_id,
            'order_status_updated',
            jsonb_build_object(
                'order_id', NEW.id,
                'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status::text ELSE NULL END,
                'new_status', NEW.status::text,
                'total', NEW.total,
                'message', 'Order #' || substring(NEW.id::text from 1 for 8) || ' is now ' || NEW.status::text
            )
        );

        -- Notify artisan
        INSERT INTO public.notifications (user_id, type, payload)
        VALUES (
            NEW.artisan_id,
            'order_status_updated',
            jsonb_build_object(
                'order_id', NEW.id,
                'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status::text ELSE NULL END,
                'new_status', NEW.status::text,
                'total', NEW.total,
                'message', 'Order #' || substring(NEW.id::text from 1 for 8) || ' updated to ' || NEW.status::text
            )
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_order_status_change ON public.orders;
CREATE TRIGGER trg_order_status_change
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.handle_order_status_change();

-- ============================================================================
-- 4. ATOMIC JOB QUEUE WORKER: claim_next_job
-- ============================================================================

CREATE OR REPLACE FUNCTION public.claim_next_job(
    types text[],
    worker text
)
RETURNS SETOF public.ai_jobs AS $$
DECLARE
    claimed_job public.ai_jobs;
BEGIN
    -- Atomically select the next available queued job using SKIP LOCKED
    SELECT * INTO claimed_job
    FROM public.ai_jobs j
    WHERE j.status = 'queued'
      AND j.type::text = ANY(types)
      AND j.attempts < j.max_attempts
      AND j.run_after <= NOW()
    ORDER BY j.priority DESC, j.run_after ASC, j.created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF claimed_job.id IS NOT NULL THEN
        UPDATE public.ai_jobs
        SET status = 'running',
            locked_at = NOW(),
            locked_by = worker,
            attempts = attempts + 1,
            updated_at = NOW()
        WHERE id = claimed_job.id
        RETURNING * INTO claimed_job;

        RETURN NEXT claimed_job;
    END IF;

    RETURN;
END;
$$ LANGUAGE plpgsql VOLATILE SECURITY DEFINER;

-- Job completion and exponential backoff retry helpers
CREATE OR REPLACE FUNCTION public.fail_or_retry_job(
    job_id UUID,
    err_message TEXT
)
RETURNS VOID AS $$
DECLARE
    current_attempts INT;
    max_att INT;
    next_delay INTERVAL;
BEGIN
    SELECT attempts, max_attempts INTO current_attempts, max_att
    FROM public.ai_jobs WHERE id = job_id;

    IF current_attempts >= max_att THEN
        -- Permanent failure
        UPDATE public.ai_jobs
        SET status = 'failed',
            error = err_message,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = NOW()
        WHERE id = job_id;
    ELSE
        -- Exponential backoff: 5s * 2^attempts (5s, 10s, 20s, 40s...)
        next_delay := (power(2, current_attempts) * 5) * INTERVAL '1 second';
        UPDATE public.ai_jobs
        SET status = 'queued',
            error = err_message,
            run_after = NOW() + next_delay,
            locked_at = NULL,
            locked_by = NULL,
            updated_at = NOW()
        WHERE id = job_id;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.complete_ai_job(
    job_id UUID,
    job_output JSONB,
    latency INT DEFAULT NULL,
    model_conf NUMERIC DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
    UPDATE public.ai_jobs
    SET status = 'succeeded',
        output = job_output,
        latency_ms = COALESCE(latency, latency_ms),
        confidence = COALESCE(model_conf, confidence),
        locked_at = NULL,
        locked_by = NULL,
        updated_at = NOW()
    WHERE id = job_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 5. VECTOR SIMILARITY SEARCH: match_products
-- ============================================================================

CREATE OR REPLACE FUNCTION public.match_products(
    query_embedding vector(512),
    match_count int DEFAULT 10,
    filter jsonb DEFAULT '{}'::jsonb
)
RETURNS TABLE (
    id UUID,
    title JSONB,
    description JSONB,
    price_inr NUMERIC(12,2),
    artisan_id UUID,
    category_id UUID,
    similarity FLOAT
)
LANGUAGE plpgsql STABLE
AS $$
DECLARE
    req_category_id UUID := NULL;
    req_status product_status := 'published';
    min_price NUMERIC(12,2) := NULL;
    max_price NUMERIC(12,2) := NULL;
BEGIN
    IF filter ? 'category_id' AND filter->>'category_id' IS NOT NULL THEN
        req_category_id := (filter->>'category_id')::UUID;
    END IF;
    IF filter ? 'status' AND filter->>'status' IS NOT NULL THEN
        req_status := (filter->>'status')::product_status;
    END IF;
    IF filter ? 'min_price' AND filter->>'min_price' IS NOT NULL THEN
        min_price := (filter->>'min_price')::NUMERIC(12,2);
    END IF;
    IF filter ? 'max_price' AND filter->>'max_price' IS NOT NULL THEN
        max_price := (filter->>'max_price')::NUMERIC(12,2);
    END IF;

    RETURN QUERY
    SELECT 
        p.id,
        p.title,
        p.description,
        p.price_inr,
        p.artisan_id,
        p.category_id,
        (1 - (p.embedding <=> query_embedding))::FLOAT AS similarity
    FROM public.products p
    WHERE p.status = req_status
      AND p.embedding IS NOT NULL
      AND (req_category_id IS NULL OR p.category_id = req_category_id)
      AND (min_price IS NULL OR p.price_inr >= min_price)
      AND (max_price IS NULL OR p.price_inr <= max_price)
    ORDER BY p.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;

-- ============================================================================
-- 6. HYBRID DISCOVERY SEARCH: search_products
-- ============================================================================

CREATE OR REPLACE FUNCTION public.search_products(
    q text DEFAULT NULL,
    filters jsonb DEFAULT '{}'::jsonb,
    lim int DEFAULT 20,
    off int DEFAULT 0
)
RETURNS TABLE (
    id UUID,
    artisan_id UUID,
    category_id UUID,
    status product_status,
    title JSONB,
    description JSONB,
    price_inr NUMERIC(12,2),
    stock_qty INTEGER,
    moq INTEGER,
    tags TEXT[],
    relevance_score FLOAT,
    total_matches BIGINT
)
LANGUAGE plpgsql STABLE
AS $$
DECLARE
    clean_q TEXT := trim(coalesce(q, ''));
    query_tsquery TSQUERY := NULL;
    has_text BOOLEAN := false;
    has_vector BOOLEAN := false;
    vec_query vector(512) := NULL;
    req_category_id UUID := NULL;
    req_artisan_id UUID := NULL;
    min_price NUMERIC(12,2) := NULL;
    max_price NUMERIC(12,2) := NULL;
    req_status product_status := 'published';
BEGIN
    IF clean_q <> '' THEN
        has_text := true;
        query_tsquery := plainto_tsquery('simple', unaccent(clean_q));
    END IF;

    IF filters ? 'category_id' AND filters->>'category_id' IS NOT NULL THEN
        req_category_id := (filters->>'category_id')::UUID;
    END IF;
    IF filters ? 'artisan_id' AND filters->>'artisan_id' IS NOT NULL THEN
        req_artisan_id := (filters->>'artisan_id')::UUID;
    END IF;
    IF filters ? 'status' AND filters->>'status' IS NOT NULL THEN
        req_status := (filters->>'status')::product_status;
    END IF;
    IF filters ? 'min_price' AND filters->>'min_price' IS NOT NULL THEN
        min_price := (filters->>'min_price')::NUMERIC(12,2);
    END IF;
    IF filters ? 'max_price' AND filters->>'max_price' IS NOT NULL THEN
        max_price := (filters->>'max_price')::NUMERIC(12,2);
    END IF;

    IF filters ? 'query_embedding' AND filters->>'query_embedding' IS NOT NULL THEN
        BEGIN
            vec_query := (filters->>'query_embedding')::vector(512);
            has_vector := true;
        EXCEPTION WHEN OTHERS THEN
            has_vector := false;
        END;
    END IF;

    RETURN QUERY
    WITH base AS (
        SELECT 
            p.id,
            p.artisan_id,
            p.category_id,
            p.status,
            p.title,
            p.description,
            p.price_inr,
            p.stock_qty,
            p.moq,
            p.tags,
            p.created_at,
            (
                CASE 
                    WHEN has_text AND has_vector AND p.embedding IS NOT NULL THEN
                        (ts_rank_cd(p.search_tsv, query_tsquery) * 0.4) +
                        (GREATEST(
                            similarity(unaccent(lower(COALESCE(p.title->>'en', ''))), unaccent(lower(clean_q))),
                            similarity(unaccent(lower(COALESCE(p.title->>'hi', ''))), unaccent(lower(clean_q)))
                        ) * 0.3) +
                        ((1 - (p.embedding <=> vec_query)) * 0.3)
                    WHEN has_text THEN
                        (ts_rank_cd(p.search_tsv, query_tsquery) * 0.6) +
                        (GREATEST(
                            similarity(unaccent(lower(COALESCE(p.title->>'en', ''))), unaccent(lower(clean_q))),
                            similarity(unaccent(lower(COALESCE(p.title->>'hi', ''))), unaccent(lower(clean_q)))
                        ) * 0.4)
                    WHEN has_vector AND p.embedding IS NOT NULL THEN
                        (1 - (p.embedding <=> vec_query))
                    ELSE 1.0
                END
            )::FLOAT AS computed_score
        FROM public.products p
        WHERE p.status = req_status
          AND (req_category_id IS NULL OR p.category_id = req_category_id)
          AND (req_artisan_id IS NULL OR p.artisan_id = req_artisan_id)
          AND (min_price IS NULL OR p.price_inr >= min_price)
          AND (max_price IS NULL OR p.price_inr <= max_price)
          AND (
              NOT has_text OR 
              p.search_tsv @@ query_tsquery OR 
              (title->>'en') ILIKE '%' || clean_q || '%' OR 
              (title->>'hi') ILIKE '%' || clean_q || '%'
          )
    ),
    counted AS (
        SELECT count(*) AS total FROM base
    )
    SELECT 
        b.id,
        b.artisan_id,
        b.category_id,
        b.status,
        b.title,
        b.description,
        b.price_inr,
        b.stock_qty,
        b.moq,
        b.tags,
        b.computed_score AS relevance_score,
        c.total AS total_matches
    FROM base b
    CROSS JOIN counted c
    ORDER BY b.computed_score DESC, b.created_at DESC
    LIMIT lim OFFSET off;
END;
$$;


-- ############################################################################
-- SECTION 06 OF 11: 20261027000006_views_and_analytics.sql
-- #################################################================###########

-- Migration: 20261027000006_views_and_analytics.sql
-- Description: Secure public discovery views, 7 analytics materialized views, and refresh routines
-- Re-runnable: Yes

-- ============================================================================
-- 1. SECURE ARTISAN DIRECTORY VIEW: public_artisan_cards
-- ============================================================================

CREATE OR REPLACE VIEW public.public_artisan_cards AS
SELECT 
    p.id AS artisan_id,
    p.full_name,
    p.avatar_url,
    p.state,
    p.district,
    ap.craft_type,
    ap.craft_cluster,
    ap.years_experience,
    ap.bio,
    ap.story_audio_path,
    ap.verified,
    ap.rating_avg,
    ap.rating_count,
    p.created_at
FROM public.profiles p
JOIN public.artisan_profiles ap ON ap.profile_id = p.id
WHERE p.role = 'artisan';

GRANT SELECT ON public.public_artisan_cards TO authenticated, anon;

-- ============================================================================
-- 2. MATERIALIZED VIEW: mv_artisan_daily_sales
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_artisan_daily_sales AS
SELECT 
    o.artisan_id,
    date_trunc('day', o.created_at)::date AS sale_date,
    count(DISTINCT o.id) AS total_orders,
    coalesce(sum(oi.qty), 0)::bigint AS total_units_sold,
    coalesce(sum(o.total), 0)::numeric(12,2) AS gross_revenue_inr,
    coalesce(avg(o.total), 0)::numeric(12,2) AS avg_order_value_inr
FROM public.orders o
LEFT JOIN public.order_items oi ON oi.order_id = o.id
WHERE o.status NOT IN ('cancelled', 'enquiry')
GROUP BY o.artisan_id, date_trunc('day', o.created_at)::date;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_artisan_daily_sales_pk
ON public.mv_artisan_daily_sales (artisan_id, sale_date);

-- ============================================================================
-- 3. MATERIALIZED VIEW: mv_category_demand_weekly
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_category_demand_weekly AS
SELECT 
    c.id AS category_id,
    c.slug AS category_slug,
    date_trunc('week', coalesce(r.created_at, o.created_at, now()))::date AS week_start,
    count(DISTINCT r.id) AS rfq_count,
    count(DISTINCT o.id) AS order_count,
    coalesce(sum(oi.qty), 0)::bigint AS total_units_demanded,
    coalesce(sum(oi.unit_price * oi.qty), 0)::numeric(12,2) AS total_gmv_inr
FROM public.categories c
LEFT JOIN public.rfqs r ON r.category_id = c.id
LEFT JOIN public.products p ON p.category_id = c.id
LEFT JOIN public.order_items oi ON oi.product_id = p.id
LEFT JOIN public.orders o ON o.id = oi.order_id
GROUP BY c.id, c.slug, date_trunc('week', coalesce(r.created_at, o.created_at, now()))::date;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_category_demand_weekly_pk
ON public.mv_category_demand_weekly (category_id, week_start);

-- ============================================================================
-- 4. MATERIALIZED VIEW: mv_search_terms
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_search_terms AS
SELECT 
    lower(trim(props->>'query')) AS search_term,
    count(*) AS search_count,
    count(DISTINCT user_id) AS unique_users,
    max(created_at) AS last_searched_at
FROM public.events
WHERE name = 'search_performed' 
  AND props->>'query' IS NOT NULL 
  AND length(trim(props->>'query')) > 1
GROUP BY lower(trim(props->>'query'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_search_terms_term
ON public.mv_search_terms (search_term);

-- ============================================================================
-- 5. MATERIALIZED VIEW: mv_price_vs_market
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_price_vs_market AS
SELECT 
    c.id AS category_id,
    c.slug AS category_slug,
    coalesce(avg(p.price_inr), 0)::numeric(12,2) AS avg_product_price,
    coalesce(min(p.price_inr), 0)::numeric(12,2) AS min_product_price,
    coalesce(max(p.price_inr), 0)::numeric(12,2) AS max_product_price,
    coalesce(avg(mp.price_inr), 0)::numeric(12,2) AS avg_benchmark_price,
    count(DISTINCT p.id) AS total_catalog_products,
    count(DISTINCT mp.id) AS market_samples_count,
    CASE 
        WHEN coalesce(avg(mp.price_inr), 0) > 0 THEN
            round((((coalesce(avg(p.price_inr), 0) - coalesce(avg(mp.price_inr), 0)) / avg(mp.price_inr)) * 100)::numeric, 2)
        ELSE 0.00
    END AS price_variance_pct
FROM public.categories c
LEFT JOIN public.products p ON p.category_id = c.id AND p.status = 'published'
LEFT JOIN public.market_prices mp ON mp.category_id = c.id
GROUP BY c.id, c.slug;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_price_vs_market_cat
ON public.mv_price_vs_market (category_id);

-- ============================================================================
-- 6. MATERIALIZED VIEW: mv_buyer_funnel
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_buyer_funnel AS
SELECT 
    date_trunc('day', coalesce(r.created_at, o.created_at, now()))::date AS stage_date,
    coalesce(bp.buyer_type, 'individual'::buyer_type) AS buyer_type,
    count(DISTINCT r.buyer_id) AS active_rfq_buyers,
    count(DISTINCT r.id) AS rfqs_created,
    count(DISTINCT rq.id) AS quotes_received,
    count(DISTINCT o.id) AS orders_placed,
    count(DISTINCT CASE WHEN o.status = 'delivered' THEN o.id END) AS orders_delivered
FROM public.buyer_profiles bp
LEFT JOIN public.rfqs r ON r.buyer_id = bp.profile_id
LEFT JOIN public.rfq_quotes rq ON rq.rfq_id = r.id
LEFT JOIN public.orders o ON o.buyer_id = bp.profile_id
GROUP BY date_trunc('day', coalesce(r.created_at, o.created_at, now()))::date, coalesce(bp.buyer_type, 'individual'::buyer_type);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_buyer_funnel_pk
ON public.mv_buyer_funnel (stage_date, buyer_type);

-- ============================================================================
-- 7. MATERIALIZED VIEW: mv_catalog_quality
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_catalog_quality AS
SELECT 
    c.id AS category_id,
    c.slug AS category_slug,
    count(p.id) AS total_products,
    count(CASE WHEN p.embedding IS NOT NULL THEN 1 END) AS products_with_embeddings,
    count(CASE WHEN pi.enhanced_path IS NOT NULL THEN 1 END) AS products_with_enhanced_images,
    count(CASE WHEN vn.id IS NOT NULL THEN 1 END) AS products_with_voice_notes,
    coalesce(round(avg(p.ai_confidence), 3), 0.000) AS avg_ai_confidence,
    count(CASE WHEN p.status = 'published' AND p.embedding IS NOT NULL AND pi.id IS NOT NULL THEN 1 END) AS export_ready_count
FROM public.categories c
LEFT JOIN public.products p ON p.category_id = c.id
LEFT JOIN public.product_images pi ON pi.product_id = p.id AND pi.is_primary = true
LEFT JOIN public.voice_notes vn ON vn.product_id = p.id
GROUP BY c.id, c.slug;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_catalog_quality_cat
ON public.mv_catalog_quality (category_id);

-- ============================================================================
-- 8. MATERIALIZED VIEW: mv_ai_quality
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_ai_quality AS
SELECT 
    coalesce(model_name, 'unknown') AS model_name,
    type AS job_type,
    count(*) AS total_jobs,
    count(CASE WHEN status = 'succeeded' THEN 1 END) AS succeeded_jobs,
    count(CASE WHEN status = 'failed' THEN 1 END) AS failed_jobs,
    round((count(CASE WHEN status = 'succeeded' THEN 1 END)::numeric / NULLIF(count(*), 0) * 100), 2) AS success_rate_pct,
    coalesce(round(avg(latency_ms), 1), 0) AS avg_latency_ms,
    coalesce(round(avg(confidence), 3), 0) AS avg_confidence,
    coalesce(round(avg(attempts), 2), 0) AS avg_attempts
FROM public.ai_jobs
GROUP BY coalesce(model_name, 'unknown'), type;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_ai_quality_pk
ON public.mv_ai_quality (model_name, job_type);

-- ============================================================================
-- 9. ANALYTICS REFRESH PROCEDURE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.refresh_artifex_analytics()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_artisan_daily_sales;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_category_demand_weekly;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_search_terms;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_price_vs_market;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_buyer_funnel;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_catalog_quality;
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_ai_quality;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ############################################################################
-- SECTION 07 OF 11: 20261027000007_rls_policies.sql
-- #################################################================###########

-- Migration: 20261027000007_rls_policies.sql
-- Description: Row Level Security (RLS) policies across all 27 tables
-- Re-runnable: Yes

-- ============================================================================
-- 1. SECURITY HELPER FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ============================================================================
-- 2. ENABLE RLS ON ALL TABLES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artisan_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_sheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfq_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demand_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. PROFILES & PERSONAS POLICIES
-- ============================================================================

-- profiles: own read/update; admin all; buyers read artisans via public_artisan_cards view
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
CREATE POLICY "profiles_select_policy" ON public.profiles FOR SELECT
USING (auth.uid() = id OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "profiles_insert_policy" ON public.profiles;
CREATE POLICY "profiles_insert_policy" ON public.profiles FOR INSERT
WITH CHECK (auth.uid() = id OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "profiles_update_policy" ON public.profiles;
CREATE POLICY "profiles_update_policy" ON public.profiles FOR UPDATE
USING (auth.uid() = id OR public.current_user_role() = 'admin')
WITH CHECK (auth.uid() = id OR public.current_user_role() = 'admin');

-- artisan_profiles
DROP POLICY IF EXISTS "artisan_profiles_select" ON public.artisan_profiles;
CREATE POLICY "artisan_profiles_select" ON public.artisan_profiles FOR SELECT
USING (profile_id = auth.uid() OR public.current_user_role() IN ('buyer', 'admin'));

DROP POLICY IF EXISTS "artisan_profiles_insert" ON public.artisan_profiles;
CREATE POLICY "artisan_profiles_insert" ON public.artisan_profiles FOR INSERT
WITH CHECK (profile_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "artisan_profiles_update" ON public.artisan_profiles;
CREATE POLICY "artisan_profiles_update" ON public.artisan_profiles FOR UPDATE
USING (profile_id = auth.uid() OR public.current_user_role() = 'admin')
WITH CHECK (profile_id = auth.uid() OR public.current_user_role() = 'admin');

-- buyer_profiles
DROP POLICY IF EXISTS "buyer_profiles_select" ON public.buyer_profiles;
CREATE POLICY "buyer_profiles_select" ON public.buyer_profiles FOR SELECT
USING (profile_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "buyer_profiles_insert" ON public.buyer_profiles;
CREATE POLICY "buyer_profiles_insert" ON public.buyer_profiles FOR INSERT
WITH CHECK (profile_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "buyer_profiles_update" ON public.buyer_profiles;
CREATE POLICY "buyer_profiles_update" ON public.buyer_profiles FOR UPDATE
USING (profile_id = auth.uid() OR public.current_user_role() = 'admin')
WITH CHECK (profile_id = auth.uid() OR public.current_user_role() = 'admin');

-- categories
DROP POLICY IF EXISTS "categories_read_public" ON public.categories;
CREATE POLICY "categories_read_public" ON public.categories FOR SELECT
USING (true);

DROP POLICY IF EXISTS "categories_admin_manage" ON public.categories;
CREATE POLICY "categories_admin_manage" ON public.categories FOR ALL
TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- ============================================================================
-- 4. PRODUCTS & ASSETS POLICIES
-- ============================================================================

-- products: public read where status='published'; artisan CRUD on own; admin all
DROP POLICY IF EXISTS "products_select" ON public.products;
CREATE POLICY "products_select" ON public.products FOR SELECT
USING (
    status = 'published' OR 
    artisan_id = auth.uid() OR 
    public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "products_insert" ON public.products;
CREATE POLICY "products_insert" ON public.products FOR INSERT
TO authenticated
WITH CHECK (
    artisan_id = auth.uid() AND 
    public.current_user_role() IN ('artisan', 'admin')
);

DROP POLICY IF EXISTS "products_update" ON public.products;
CREATE POLICY "products_update" ON public.products FOR UPDATE
TO authenticated
USING (artisan_id = auth.uid() OR public.current_user_role() = 'admin')
WITH CHECK (artisan_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "products_delete" ON public.products;
CREATE POLICY "products_delete" ON public.products FOR DELETE
TO authenticated
USING (artisan_id = auth.uid() OR public.current_user_role() = 'admin');

-- product_images: viewable if product is published or viewer owns product
DROP POLICY IF EXISTS "product_images_select" ON public.product_images;
CREATE POLICY "product_images_select" ON public.product_images FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_images.product_id
          AND (p.status = 'published' OR p.artisan_id = auth.uid())
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "product_images_insert" ON public.product_images;
CREATE POLICY "product_images_insert" ON public.product_images FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_images.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "product_images_update" ON public.product_images;
CREATE POLICY "product_images_update" ON public.product_images FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_images.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "product_images_delete" ON public.product_images;
CREATE POLICY "product_images_delete" ON public.product_images FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_images.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

-- voice_notes: owner only; admin read
DROP POLICY IF EXISTS "voice_notes_select" ON public.voice_notes;
CREATE POLICY "voice_notes_select" ON public.voice_notes FOR SELECT
TO authenticated
USING (artisan_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "voice_notes_manage" ON public.voice_notes;
CREATE POLICY "voice_notes_manage" ON public.voice_notes FOR ALL
TO authenticated
USING (artisan_id = auth.uid() OR public.current_user_role() = 'admin')
WITH CHECK (artisan_id = auth.uid() OR public.current_user_role() = 'admin');

-- cost_sheets: owner only; admin read
DROP POLICY IF EXISTS "cost_sheets_select" ON public.cost_sheets;
CREATE POLICY "cost_sheets_select" ON public.cost_sheets FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = cost_sheets.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "cost_sheets_manage" ON public.cost_sheets;
CREATE POLICY "cost_sheets_manage" ON public.cost_sheets FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = cost_sheets.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = cost_sheets.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

-- price_suggestions: owner only; admin read
DROP POLICY IF EXISTS "price_suggestions_select" ON public.price_suggestions;
CREATE POLICY "price_suggestions_select" ON public.price_suggestions FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = price_suggestions.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "price_suggestions_update" ON public.price_suggestions;
CREATE POLICY "price_suggestions_update" ON public.price_suggestions FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = price_suggestions.product_id
          AND p.artisan_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

-- market_prices: public read; admin write
DROP POLICY IF EXISTS "market_prices_select" ON public.market_prices;
CREATE POLICY "market_prices_select" ON public.market_prices FOR SELECT
USING (true);

DROP POLICY IF EXISTS "market_prices_manage" ON public.market_prices;
CREATE POLICY "market_prices_manage" ON public.market_prices FOR ALL
TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- ai_jobs: owner only; admin read
DROP POLICY IF EXISTS "ai_jobs_select" ON public.ai_jobs;
CREATE POLICY "ai_jobs_select" ON public.ai_jobs FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "ai_jobs_insert" ON public.ai_jobs;
CREATE POLICY "ai_jobs_insert" ON public.ai_jobs FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid() OR public.current_user_role() = 'admin');

-- ============================================================================
-- 5. RFQS & QUOTES POLICIES
-- ============================================================================

-- rfqs: buyer owns; artisans read open rfqs matching category; admin all
DROP POLICY IF EXISTS "rfqs_select" ON public.rfqs;
CREATE POLICY "rfqs_select" ON public.rfqs FOR SELECT
TO authenticated
USING (
    buyer_id = auth.uid() OR
    (status = 'open' AND public.current_user_role() = 'artisan') OR
    public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "rfqs_insert" ON public.rfqs;
CREATE POLICY "rfqs_insert" ON public.rfqs FOR INSERT
TO authenticated
WITH CHECK (
    buyer_id = auth.uid() AND 
    public.current_user_role() IN ('buyer', 'admin')
);

DROP POLICY IF EXISTS "rfqs_update" ON public.rfqs;
CREATE POLICY "rfqs_update" ON public.rfqs FOR UPDATE
TO authenticated
USING (buyer_id = auth.uid() OR public.current_user_role() = 'admin')
WITH CHECK (buyer_id = auth.uid() OR public.current_user_role() = 'admin');

-- rfq_quotes: visible to quoting artisan and RFQ buyer
DROP POLICY IF EXISTS "rfq_quotes_select" ON public.rfq_quotes;
CREATE POLICY "rfq_quotes_select" ON public.rfq_quotes FOR SELECT
TO authenticated
USING (
    artisan_id = auth.uid() OR
    EXISTS (
        SELECT 1 FROM public.rfqs r 
        WHERE r.id = rfq_quotes.rfq_id AND r.buyer_id = auth.uid()
    ) OR
    public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "rfq_quotes_insert" ON public.rfq_quotes;
CREATE POLICY "rfq_quotes_insert" ON public.rfq_quotes FOR INSERT
TO authenticated
WITH CHECK (
    artisan_id = auth.uid() AND 
    public.current_user_role() IN ('artisan', 'admin')
);

DROP POLICY IF EXISTS "rfq_quotes_update" ON public.rfq_quotes;
CREATE POLICY "rfq_quotes_update" ON public.rfq_quotes FOR UPDATE
TO authenticated
USING (
    artisan_id = auth.uid() OR
    EXISTS (
        SELECT 1 FROM public.rfqs r 
        WHERE r.id = rfq_quotes.rfq_id AND r.buyer_id = auth.uid()
    ) OR
    public.current_user_role() = 'admin'
);

-- ============================================================================
-- 6. CONVERSATIONS & ORDERS POLICIES
-- ============================================================================

-- conversations: participants + admin only
DROP POLICY IF EXISTS "conversations_select" ON public.conversations;
CREATE POLICY "conversations_select" ON public.conversations FOR SELECT
TO authenticated
USING (buyer_id = auth.uid() OR artisan_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "conversations_insert" ON public.conversations;
CREATE POLICY "conversations_insert" ON public.conversations FOR INSERT
TO authenticated
WITH CHECK (buyer_id = auth.uid() OR artisan_id = auth.uid());

-- messages: conversation participants only
DROP POLICY IF EXISTS "messages_select" ON public.messages;
CREATE POLICY "messages_select" ON public.messages FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND (c.buyer_id = auth.uid() OR c.artisan_id = auth.uid())
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "messages_insert" ON public.messages;
CREATE POLICY "messages_insert" ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND (c.buyer_id = auth.uid() OR c.artisan_id = auth.uid())
    )
);

-- orders: participants + admin only
DROP POLICY IF EXISTS "orders_select" ON public.orders;
CREATE POLICY "orders_select" ON public.orders FOR SELECT
TO authenticated
USING (buyer_id = auth.uid() OR artisan_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "orders_insert" ON public.orders;
CREATE POLICY "orders_insert" ON public.orders FOR INSERT
TO authenticated
WITH CHECK (buyer_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "orders_update" ON public.orders;
CREATE POLICY "orders_update" ON public.orders FOR UPDATE
TO authenticated
USING (buyer_id = auth.uid() OR artisan_id = auth.uid() OR public.current_user_role() = 'admin')
WITH CHECK (buyer_id = auth.uid() OR artisan_id = auth.uid() OR public.current_user_role() = 'admin');

-- order_items: participants only
DROP POLICY IF EXISTS "order_items_select" ON public.order_items;
CREATE POLICY "order_items_select" ON public.order_items FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_items.order_id
          AND (o.buyer_id = auth.uid() OR o.artisan_id = auth.uid())
    ) OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "order_items_insert" ON public.order_items;
CREATE POLICY "order_items_insert" ON public.order_items FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_items.order_id
          AND o.buyer_id = auth.uid()
    ) OR public.current_user_role() = 'admin'
);

-- order_events: participants only
DROP POLICY IF EXISTS "order_events_select" ON public.order_events;
CREATE POLICY "order_events_select" ON public.order_events FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_events.order_id
          AND (o.buyer_id = auth.uid() OR o.artisan_id = auth.uid())
    ) OR public.current_user_role() = 'admin'
);

-- ============================================================================
-- 7. NOTIFICATIONS, REVIEWS, & SOCIAL POLICIES
-- ============================================================================

-- favorites: own only
DROP POLICY IF EXISTS "favorites_manage" ON public.favorites;
CREATE POLICY "favorites_manage" ON public.favorites FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- reviews: public read; buyer of order can insert
DROP POLICY IF EXISTS "reviews_select" ON public.reviews;
CREATE POLICY "reviews_select" ON public.reviews FOR SELECT
USING (true);

DROP POLICY IF EXISTS "reviews_insert" ON public.reviews;
CREATE POLICY "reviews_insert" ON public.reviews FOR INSERT
TO authenticated
WITH CHECK (buyer_id = auth.uid());

-- notifications: own only
DROP POLICY IF EXISTS "notifications_manage" ON public.notifications;
CREATE POLICY "notifications_manage" ON public.notifications FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- device_tokens: own only
DROP POLICY IF EXISTS "device_tokens_manage" ON public.device_tokens;
CREATE POLICY "device_tokens_manage" ON public.device_tokens FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- opportunities: authenticated read; admin write
DROP POLICY IF EXISTS "opportunities_select" ON public.opportunities;
CREATE POLICY "opportunities_select" ON public.opportunities FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "opportunities_admin" ON public.opportunities;
CREATE POLICY "opportunities_admin" ON public.opportunities FOR ALL
TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- events: insert by anyone; select by admin only
DROP POLICY IF EXISTS "events_insert" ON public.events;
CREATE POLICY "events_insert" ON public.events FOR INSERT
WITH CHECK (true);

DROP POLICY IF EXISTS "events_admin_select" ON public.events;
CREATE POLICY "events_admin_select" ON public.events FOR SELECT
TO authenticated
USING (public.current_user_role() = 'admin');

-- demand_index: authenticated read; admin write
DROP POLICY IF EXISTS "demand_index_select" ON public.demand_index;
CREATE POLICY "demand_index_select" ON public.demand_index FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "demand_index_admin" ON public.demand_index;
CREATE POLICY "demand_index_admin" ON public.demand_index FOR ALL
TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- model_registry & audit_log: admin read only, write via service role
DROP POLICY IF EXISTS "model_registry_admin_select" ON public.model_registry;
CREATE POLICY "model_registry_admin_select" ON public.model_registry FOR SELECT
TO authenticated
USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "audit_log_admin_select" ON public.audit_log;
CREATE POLICY "audit_log_admin_select" ON public.audit_log FOR SELECT
TO authenticated
USING (public.current_user_role() = 'admin');


-- ############################################################################
-- SECTION 08 OF 11: 20261027000008_storage.sql
-- #################################################================###########

-- Migration: 20261027000008_storage.sql
-- Description: Supabase Storage Buckets configuration, MIME rules, size limits, and security policies
-- Re-runnable: Yes

-- ============================================================================
-- 1. PROVISION STORAGE BUCKETS
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'product-originals',
        'product-originals',
        false,
        15728640, -- 15 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
    ),
    (
        'product-enhanced',
        'product-enhanced',
        true,
        10485760, -- 10 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'product-thumbs',
        'product-thumbs',
        true,
        2097152, -- 2 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'voice-notes',
        'voice-notes',
        false,
        26214400, -- 25 MB
        ARRAY['audio/mpeg', 'audio/wav', 'audio/m4a', 'audio/ogg', 'audio/webm', 'audio/aac', 'audio/flac']
    ),
    (
        'avatars',
        'avatars',
        true,
        5242880, -- 5 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'chat-media',
        'chat-media',
        false,
        20971520, -- 20 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/wav', 'audio/m4a', 'application/pdf']
    )
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- 2. STORAGE RLS POLICIES ON storage.objects
-- ============================================================================

-- A. PUBLIC READ BUCKETS (avatars, product-enhanced, product-thumbs)
DROP POLICY IF EXISTS "public_bucket_read" ON storage.objects;
CREATE POLICY "public_bucket_read" ON storage.objects FOR SELECT
USING (bucket_id IN ('avatars', 'product-enhanced', 'product-thumbs'));

-- B. PRIVATE STORAGE READ (owner or admin)
-- Files are stored under pattern: `<user_id>/<file_name>`
DROP POLICY IF EXISTS "private_bucket_owner_read" ON storage.objects;
CREATE POLICY "private_bucket_owner_read" ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id IN ('product-originals', 'voice-notes', 'chat-media') AND
    (
        (storage.foldername(name))[1] = auth.uid()::text OR
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    )
);

-- C. USER UPLOADS TO ALL BUCKETS (Scoped to user_id folder prefix)
DROP POLICY IF EXISTS "user_bucket_insert" ON storage.objects;
CREATE POLICY "user_bucket_insert" ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    (storage.foldername(name))[1] = auth.uid()::text AND
    bucket_id IN ('product-originals', 'product-enhanced', 'product-thumbs', 'voice-notes', 'avatars', 'chat-media')
);

-- D. USER MODIFICATIONS (Owner or admin only)
DROP POLICY IF EXISTS "user_bucket_update" ON storage.objects;
CREATE POLICY "user_bucket_update" ON storage.objects FOR UPDATE
TO authenticated
USING (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "user_bucket_delete" ON storage.objects;
CREATE POLICY "user_bucket_delete" ON storage.objects FOR DELETE
TO authenticated
USING (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ============================================================================
-- 3. STORAGE PATH AND SIGNED URL HELPER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.format_storage_path(
    user_id UUID,
    category TEXT,
    filename TEXT
)
RETURNS TEXT AS $$
BEGIN
    RETURN user_id::text || '/' || category || '/' || gen_random_uuid()::text || '_' || filename;
END;
$$ LANGUAGE plpgsql IMMUTABLE;


-- ############################################################################
-- SECTION 09 OF 11: 20261027000009_cron_jobs.sql
-- #################################################================###########

-- Migration: 20261027000009_cron_jobs.sql
-- Description: Scheduled database maintenance, materialized view refreshes, and queue janitor tasks
-- Re-runnable: Yes

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        -- Remove existing cron jobs if previously scheduled to avoid duplicates
        BEGIN
            PERFORM cron.unschedule('refresh_artifex_analytics_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
        BEGIN
            PERFORM cron.unschedule('expire_old_rfqs_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
        BEGIN
            PERFORM cron.unschedule('release_stale_job_locks_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
        BEGIN
            PERFORM cron.unschedule('purge_old_events_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;

        -- 1. Refresh all 7 analytics materialized views every 6 hours
        PERFORM cron.schedule(
            'refresh_artifex_analytics_job',
            '0 */6 * * *',
            'SELECT public.refresh_artifex_analytics();'
        );

        -- 2. Expire old RFQs daily at midnight
        PERFORM cron.schedule(
            'expire_old_rfqs_job',
            '5 0 * * *',
            'UPDATE public.rfqs SET status = ''expired''::public.rfq_status, updated_at = NOW() WHERE status = ''open''::public.rfq_status AND needed_by < CURRENT_DATE;'
        );

        -- 3. Release stale AI job locks (> 10 minutes) every 5 minutes
        PERFORM cron.schedule(
            'release_stale_job_locks_job',
            '*/5 * * * *',
            'UPDATE public.ai_jobs 
             SET status = CASE WHEN attempts >= max_attempts THEN ''failed''::public.ai_job_status ELSE ''queued''::public.ai_job_status END, 
                 locked_at = NULL, 
                 locked_by = NULL, 
                 error = CASE WHEN attempts >= max_attempts THEN ''Job failed: timed out exceeding max attempts'' ELSE ''Stale job lock released; returned to queue'' END, 
                 updated_at = NOW() 
             WHERE status = ''running''::public.ai_job_status 
               AND locked_at < NOW() - INTERVAL ''10 minutes'';'
        );

        -- 4. Purge events older than 13 months weekly on Sunday at 03:00 AM
        PERFORM cron.schedule(
            'purge_old_events_job',
            '0 3 * * 0',
            'DELETE FROM public.events WHERE created_at < NOW() - INTERVAL ''13 months'';'
        );

        RAISE NOTICE 'pg_cron maintenance jobs scheduled successfully.';
    ELSE
        RAISE NOTICE 'pg_cron extension not installed; skipping cron schedule provisioning.';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron scheduling error encountered: %', SQLERRM;
END $$;


-- ############################################################################
-- SECTION 10 OF 11: 20261027000010_marketplace_order_lifecycle.sql
-- #################################################================###########

-- Migration: 20261027000010_marketplace_order_lifecycle.sql
-- Description: Phase 8 & Phase 9 enhancements: Order state machine function, audit trail, reviews aggregation, trust badges, moderation, and schema extensions
-- Re-runnable: Yes

-- ============================================================================
-- 1. EXTEND EXISTING TABLES WITH PHASE 8 & 9 COLUMNS
-- ============================================================================

-- Orders table extensions
ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid',
ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'offline_invoice',
ADD COLUMN IF NOT EXISTS invoice_url TEXT,
ADD COLUMN IF NOT EXISTS photo_proof_url TEXT,
ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

-- Messages table extensions
ALTER TABLE public.messages
ADD COLUMN IF NOT EXISTS attachment_url TEXT,
ADD COLUMN IF NOT EXISTS transcript TEXT;

-- RFQ quotes table extensions
ALTER TABLE public.rfq_quotes
ADD COLUMN IF NOT EXISTS voice_note_url TEXT;

-- Artisan profiles table extensions for ratings and trust badges
ALTER TABLE public.artisan_profiles
ADD COLUMN IF NOT EXISTS avg_rating NUMERIC(3,2) NOT NULL DEFAULT 5.00,
ADD COLUMN IF NOT EXISTS total_reviews INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS trust_badges TEXT[] NOT NULL DEFAULT ARRAY['Verified GI Artisan']::TEXT[],
ADD COLUMN IF NOT EXISTS upi_id TEXT,
ADD COLUMN IF NOT EXISTS bank_details JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS gi_certified BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS monthly_capacity INTEGER NOT NULL DEFAULT 50;

-- Products table extensions for moderation and audit
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved',
ADD COLUMN IF NOT EXISTS moderation_flags JSONB DEFAULT '[]'::jsonb;

-- Profiles table extensions for user blocking & consent timestamps
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS blocked_users UUID[] NOT NULL DEFAULT '{}'::UUID[],
ADD COLUMN IF NOT EXISTS consent_history JSONB NOT NULL DEFAULT '[]'::jsonb;

-- ============================================================================
-- 2. ORDER STATE MACHINE FUNCTION: transition_order_status
-- ============================================================================

CREATE OR REPLACE FUNCTION public.transition_order_status(
    p_order_id UUID,
    p_new_status order_status,
    p_actor_id UUID,
    p_note TEXT DEFAULT NULL,
    p_tracking_no TEXT DEFAULT NULL,
    p_carrier TEXT DEFAULT NULL,
    p_photo_proof_url TEXT DEFAULT NULL
)
RETURNS public.orders AS $$
DECLARE
    curr_order public.orders;
    item RECORD;
    prod_moq INTEGER;
    prod_stock INTEGER;
    is_valid BOOLEAN := false;
BEGIN
    -- Select the order with exclusive row lock
    SELECT * INTO curr_order
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF curr_order.id IS NULL THEN
        RAISE EXCEPTION 'Order not found: %', p_order_id USING ERRCODE = 'P0004';
    END IF;

    -- Validate state transition graph
    -- Enquiry -> Negotiation -> Confirmed -> In Production -> Ready to Ship -> Shipped -> Delivered
    IF curr_order.status = 'enquiry' AND p_new_status IN ('negotiation', 'confirmed', 'cancelled') THEN
        is_valid := true;
    ELSIF curr_order.status = 'negotiation' AND p_new_status IN ('confirmed', 'cancelled') THEN
        is_valid := true;
    ELSIF curr_order.status = 'confirmed' AND p_new_status IN ('in_production', 'cancelled') THEN
        is_valid := true;
    ELSIF curr_order.status = 'in_production' AND p_new_status IN ('ready_to_ship', 'cancelled') THEN
        is_valid := true;
    ELSIF curr_order.status = 'ready_to_ship' AND p_new_status IN ('shipped', 'cancelled') THEN
        is_valid := true;
    ELSIF curr_order.status = 'shipped' AND p_new_status IN ('delivered', 'cancelled') THEN
        is_valid := true;
    END IF;

    IF NOT is_valid THEN
        RAISE EXCEPTION 'Illegal order status transition from % to %', curr_order.status, p_new_status 
            USING ERRCODE = 'P0001';
    END IF;

    -- If transitioning to 'confirmed', check MOQ and decrement inventory
    IF p_new_status = 'confirmed' THEN
        FOR item IN SELECT product_id, qty FROM public.order_items WHERE order_id = p_order_id LOOP
            -- Check MOQ
            SELECT moq, stock_qty INTO prod_moq, prod_stock
            FROM public.products
            WHERE id = item.product_id
            FOR UPDATE;

            IF prod_moq IS NOT NULL AND item.qty < prod_moq THEN
                RAISE EXCEPTION 'Order quantity % is below minimum order quantity (MOQ) of % for product %',
                    item.qty, prod_moq, item.product_id
                    USING ERRCODE = 'P0003';
            END IF;

            -- Check and decrement stock atomically
            IF prod_stock < item.qty THEN
                RAISE EXCEPTION 'Insufficient stock for product %: requested %, available %',
                    item.product_id, item.qty, prod_stock
                    USING ERRCODE = 'P0002';
            END IF;

            UPDATE public.products
            SET stock_qty = stock_qty - item.qty,
                updated_at = NOW()
            WHERE id = item.product_id;
        END LOOP;
    END IF;

    -- If cancelling from an active inventory-holding state, restore stock
    IF p_new_status = 'cancelled' AND curr_order.status IN ('confirmed', 'in_production', 'ready_to_ship') THEN
        FOR item IN SELECT product_id, qty FROM public.order_items WHERE order_id = p_order_id LOOP
            UPDATE public.products
            SET stock_qty = stock_qty + item.qty,
                updated_at = NOW()
            WHERE id = item.product_id;
        END LOOP;
    END IF;

    -- Apply status update to order
    UPDATE public.orders
    SET status = p_new_status,
        tracking_no = COALESCE(p_tracking_no, tracking_no),
        carrier = COALESCE(p_carrier, carrier),
        photo_proof_url = COALESCE(p_photo_proof_url, photo_proof_url),
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO curr_order;

    -- Record in order_events audit trail
    INSERT INTO public.order_events (order_id, status, note, actor_id)
    VALUES (
        p_order_id,
        p_new_status,
        COALESCE(p_note, 'Transitioned to ' || p_new_status::text),
        p_actor_id
    );

    -- Notifications for status update
    INSERT INTO public.notifications (user_id, type, payload)
    VALUES 
    (
        curr_order.buyer_id,
        'order_status_updated',
        jsonb_build_object(
            'order_id', curr_order.id,
            'old_status', curr_order.status::text,
            'new_status', p_new_status::text,
            'note', p_note,
            'tracking_no', curr_order.tracking_no,
            'carrier', curr_order.carrier
        )
    ),
    (
        curr_order.artisan_id,
        'order_status_updated',
        jsonb_build_object(
            'order_id', curr_order.id,
            'old_status', curr_order.status::text,
            'new_status', p_new_status::text,
            'note', p_note
        )
    );

    RETURN curr_order;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 3. REVIEWS & RATINGS AGGREGATION TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.aggregate_artisan_rating()
RETURNS TRIGGER AS $$
DECLARE
    new_avg NUMERIC(3,2);
    review_cnt INTEGER;
    artisan_rec RECORD;
    badges TEXT[] := ARRAY[]::TEXT[];
BEGIN
    SELECT 
        COALESCE(ROUND(AVG(rating)::numeric, 2), 5.00),
        COUNT(*)
    INTO new_avg, review_cnt
    FROM public.reviews
    WHERE artisan_id = NEW.artisan_id;

    SELECT * INTO artisan_rec
    FROM public.artisan_profiles
    WHERE profile_id = NEW.artisan_id;

    -- Compute trust badges
    IF artisan_rec.gi_certified THEN
        badges := array_append(badges, 'Verified GI Artisan');
    END IF;

    IF review_cnt >= 5 AND new_avg >= 4.80 THEN
        badges := array_append(badges, 'Top Rated 4.8+');
    END IF;

    IF artisan_rec.years_experience >= 10 THEN
        badges := array_append(badges, 'Master Craftsman');
    END IF;

    UPDATE public.artisan_profiles
    SET avg_rating = new_avg,
        total_reviews = review_cnt,
        trust_badges = badges
    WHERE profile_id = NEW.artisan_id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_aggregate_artisan_rating ON public.reviews;
CREATE TRIGGER trg_aggregate_artisan_rating
AFTER INSERT OR UPDATE ON public.reviews
FOR EACH ROW
EXECUTE FUNCTION public.aggregate_artisan_rating();


-- ############################################################################
-- SECTION 11 OF 11: 20261101000011_database_alignment_and_storage.sql
-- #################################################================###########

-- ============================================================================
-- Migration: 20261101000011_database_alignment_and_storage.sql
-- Description: Hardened operational tables, service-role idempotency, append-only
--              consent audit, partitioned feature flags, and exact-path storage RLS.
-- Safety: Non-destructive, idempotent, preserves all existing tables and data.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. DETERMINISTIC STORAGE PATH NORMALIZATION FUNCTION
-- ----------------------------------------------------------------------------

-- Normalizes relative paths, full public URLs, and signed URLs (with tokens)
-- to a canonical bucket-relative object path for exact equality comparison.
CREATE OR REPLACE FUNCTION public.normalize_storage_path(p_raw_path TEXT, p_bucket TEXT)
RETURNS TEXT AS $$
BEGIN
    IF p_raw_path IS NULL OR trim(p_raw_path) = '' THEN
        RETURN '';
    END IF;
    -- 1. Strip query parameters (e.g. ?token=...)
    -- 2. Strip protocol, host, and storage prefix up to the bucket folder
    -- 3. Strip any leading slashes
    RETURN regexp_replace(
        regexp_replace(split_part(trim(p_raw_path), '?', 1), '^.*[/]' || p_bucket || '[/]', ''),
        '^/+',
        ''
    );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ----------------------------------------------------------------------------
-- 2. OPERATIONAL TABLES
-- ----------------------------------------------------------------------------

-- A. Informed Consent Audit Log (Append-Only DPDP Compliance)
-- Notice: artisan_id preserves historical UUID; profile_id uses ON DELETE SET NULL
-- so profile deletion never cascades to erase legal audit history.
CREATE TABLE IF NOT EXISTS public.consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    artisan_id UUID NOT NULL,
    profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    consent_type TEXT NOT NULL,
    granted BOOLEAN NOT NULL DEFAULT TRUE,
    language TEXT NOT NULL DEFAULT 'hi',
    device_fingerprint TEXT,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consent_records_artisan_created 
ON public.consent_records(artisan_id, created_at DESC);

-- B. Idempotency Keys (Backend Service-Role Exclusive)
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
    key TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    route TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed')),
    status_code INTEGER,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires 
ON public.idempotency_keys(expires_at);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user_route 
ON public.idempotency_keys(user_id, route);

-- C. User Reports & Grievance Queue
CREATE TABLE IF NOT EXISTS public.user_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reported_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'resolved', 'dismissed')),
    admin_note TEXT,
    resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_different_users CHECK (reporter_id != reported_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_reports_status_created 
ON public.user_reports(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_user_reports_updated_at ON public.user_reports;
CREATE TRIGGER trg_user_reports_updated_at
BEFORE UPDATE ON public.user_reports
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- D. Translation Review Queue
CREATE TABLE IF NOT EXISTS public.translation_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_text TEXT NOT NULL,
    source_lang TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    translated_text TEXT NOT NULL,
    confidence NUMERIC(4,3) CHECK (confidence >= 0.0 AND confidence <= 1.0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_translation_reviews_status 
ON public.translation_reviews(status);

DROP TRIGGER IF EXISTS trg_translation_reviews_updated_at ON public.translation_reviews;
CREATE TRIGGER trg_translation_reviews_updated_at
BEFORE UPDATE ON public.translation_reviews
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- E. Craft Terminology Glossary
CREATE TABLE IF NOT EXISTS public.glossary (
    term_key TEXT PRIMARY KEY,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_glossary_updated_at ON public.glossary;
CREATE TRIGGER trg_glossary_updated_at
BEFORE UPDATE ON public.glossary
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- F. Dynamic Platform Feature Flags (Partitioned by Public Visibility)
CREATE TABLE IF NOT EXISTS public.feature_flags (
    key TEXT PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_feature_flags_updated_at ON public.feature_flags;
CREATE TRIGGER trg_feature_flags_updated_at
BEFORE UPDATE ON public.feature_flags
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 3. EXPLICIT ROLE GRANTS & REVOCATIONS
-- ----------------------------------------------------------------------------

-- 1. Idempotency keys: backend service-role only; blocked from all client tokens
REVOKE ALL ON public.idempotency_keys FROM anon, authenticated, public;
GRANT ALL ON public.idempotency_keys TO service_role;

-- 2. Consent records: append-only for users; no client updates or deletes
REVOKE ALL ON public.consent_records FROM anon, authenticated, public;
GRANT SELECT, INSERT ON public.consent_records TO authenticated;
GRANT ALL ON public.consent_records TO service_role;

-- 3. User reports: standard users file/view own; admins update/resolve
REVOKE ALL ON public.user_reports FROM anon, authenticated, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_reports TO authenticated;
GRANT ALL ON public.user_reports TO service_role;

-- 4. Translation reviews: authenticated view; admins mutate
REVOKE ALL ON public.translation_reviews FROM anon, authenticated, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.translation_reviews TO authenticated;
GRANT ALL ON public.translation_reviews TO service_role;

-- 5. Glossary: public read; admin write
REVOKE ALL ON public.glossary FROM anon, authenticated, public;
GRANT SELECT ON public.glossary TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.glossary TO authenticated;
GRANT ALL ON public.glossary TO service_role;

-- 6. Feature flags: public read (filtered by RLS); admin write
REVOKE ALL ON public.feature_flags FROM anon, authenticated, public;
GRANT SELECT ON public.feature_flags TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.feature_flags TO authenticated;
GRANT ALL ON public.feature_flags TO service_role;

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translation_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glossary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

-- A. consent_records
-- Only artisans can record consent. Client DELETE policy removed completely.
DROP POLICY IF EXISTS "consent_records_select" ON public.consent_records;
CREATE POLICY "consent_records_select" ON public.consent_records
FOR SELECT TO authenticated
USING (artisan_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "consent_records_insert" ON public.consent_records;
CREATE POLICY "consent_records_insert" ON public.consent_records
FOR INSERT TO authenticated
WITH CHECK (
    artisan_id = auth.uid() 
    AND public.current_user_role() = 'artisan'
);

-- B. idempotency_keys (Explicitly blocked for client tokens; service_role bypasses RLS)
DROP POLICY IF EXISTS "idempotency_keys_block_clients" ON public.idempotency_keys;
CREATE POLICY "idempotency_keys_block_clients" ON public.idempotency_keys
FOR ALL TO public
USING (false);

-- C. user_reports
DROP POLICY IF EXISTS "user_reports_select" ON public.user_reports;
CREATE POLICY "user_reports_select" ON public.user_reports
FOR SELECT TO authenticated
USING (reporter_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "user_reports_insert" ON public.user_reports;
CREATE POLICY "user_reports_insert" ON public.user_reports
FOR INSERT TO authenticated
WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS "user_reports_admin_update" ON public.user_reports;
CREATE POLICY "user_reports_admin_update" ON public.user_reports
FOR UPDATE TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "user_reports_admin_delete" ON public.user_reports;
CREATE POLICY "user_reports_admin_delete" ON public.user_reports
FOR DELETE TO authenticated
USING (public.current_user_role() = 'admin');

-- D. translation_reviews
DROP POLICY IF EXISTS "translation_reviews_select" ON public.translation_reviews;
CREATE POLICY "translation_reviews_select" ON public.translation_reviews
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "translation_reviews_admin_mutate" ON public.translation_reviews;
CREATE POLICY "translation_reviews_admin_mutate" ON public.translation_reviews
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- E. glossary
DROP POLICY IF EXISTS "glossary_select" ON public.glossary;
CREATE POLICY "glossary_select" ON public.glossary
FOR SELECT USING (true);

DROP POLICY IF EXISTS "glossary_admin_mutate" ON public.glossary;
CREATE POLICY "glossary_admin_mutate" ON public.glossary
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- F. feature_flags (Partitioned by is_public)
DROP POLICY IF EXISTS "feature_flags_select" ON public.feature_flags;
CREATE POLICY "feature_flags_select" ON public.feature_flags
FOR SELECT
USING (is_public = true OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "feature_flags_admin_mutate" ON public.feature_flags;
CREATE POLICY "feature_flags_admin_mutate" ON public.feature_flags
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- ----------------------------------------------------------------------------
-- 5. STORAGE BUCKETS (Preserving Existing Configuration via ON CONFLICT DO NOTHING)
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES
    ('artifex-media', 'artifex-media', true),
    ('artifex-audio', 'artifex-audio', false),
    ('artifex-documents', 'artifex-documents', false)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. HARDENED STORAGE RLS POLICIES (Normalized Exact-Path Matching)
-- ----------------------------------------------------------------------------

-- ============================================================================
-- A. BUCKET: artifex-media (Public CDN Read, Dual-Segment Owner Mutation)
-- ============================================================================

DROP POLICY IF EXISTS "artifex_media_public_select" ON storage.objects;
CREATE POLICY "artifex_media_public_select" ON storage.objects
FOR SELECT
USING (bucket_id = 'artifex-media');

DROP POLICY IF EXISTS "artifex_media_owner_insert" ON storage.objects;
CREATE POLICY "artifex_media_owner_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "artifex_media_owner_update" ON storage.objects;
CREATE POLICY "artifex_media_owner_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
)
WITH CHECK (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

DROP POLICY IF EXISTS "artifex_media_owner_delete" ON storage.objects;
CREATE POLICY "artifex_media_owner_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

-- ============================================================================
-- B. BUCKET: artifex-audio (Private: Exact Owner, Chat/Quote Participant, Admin)
-- ============================================================================

DROP POLICY IF EXISTS "artifex_audio_select" ON storage.objects;
CREATE POLICY "artifex_audio_select" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'artifex-audio' AND
    (
        -- 1. Direct file owner
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        -- 2. Administrator
        OR public.current_user_role() = 'admin'
        -- 3. Exact conversation participant where audio note was exchanged
        OR EXISTS (
            SELECT 1 FROM public.messages m
            JOIN public.conversations c ON c.id = m.conversation_id
            WHERE (c.buyer_id = auth.uid() OR c.artisan_id = auth.uid())
              AND name = public.normalize_storage_path(m.audio_path, 'artifex-audio')
        )
        -- 4. Exact RFQ quote participant where a voice quote was submitted
        OR EXISTS (
            SELECT 1 FROM public.rfq_quotes q
            JOIN public.rfqs r ON r.id = q.rfq_id
            WHERE (r.buyer_id = auth.uid() OR q.artisan_id = auth.uid())
              AND name = public.normalize_storage_path(q.voice_note_url, 'artifex-audio')
        )
        -- 5. Verified public artisan story audio (Requires artisan verification OR published product)
        OR EXISTS (
            SELECT 1 FROM public.artisan_profiles ap
            WHERE ap.story_audio_path IS NOT NULL 
              AND ap.story_audio_path != ''
              AND (
                  ap.verified = true 
                  OR EXISTS (
                      SELECT 1 FROM public.products p 
                      WHERE p.artisan_id = ap.profile_id AND p.status = 'published'
                  )
              )
              AND name = public.normalize_storage_path(ap.story_audio_path, 'artifex-audio')
        )
    )
);

DROP POLICY IF EXISTS "artifex_audio_owner_insert" ON storage.objects;
CREATE POLICY "artifex_audio_owner_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "artifex_audio_owner_update" ON storage.objects;
CREATE POLICY "artifex_audio_owner_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
)
WITH CHECK (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

DROP POLICY IF EXISTS "artifex_audio_owner_delete" ON storage.objects;
CREATE POLICY "artifex_audio_owner_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

-- ============================================================================
-- C. BUCKET: artifex-documents (Private: Order Participants & Admin Only)
-- ============================================================================

DROP POLICY IF EXISTS "artifex_documents_select" ON storage.objects;
CREATE POLICY "artifex_documents_select" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'artifex-documents' AND
    (
        -- 1. Document uploader
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        -- 2. Administrator
        OR public.current_user_role() = 'admin'
        -- 3. Order buyer or artisan matching exact normalized invoice or dispatch proof path
        OR EXISTS (
            SELECT 1 FROM public.orders o
            WHERE (o.buyer_id = auth.uid() OR o.artisan_id = auth.uid())
              AND (
                  name = public.normalize_storage_path(o.invoice_url, 'artifex-documents')
                  OR name = public.normalize_storage_path(o.photo_proof_url, 'artifex-documents')
              )
        )
    )
);

DROP POLICY IF EXISTS "artifex_documents_owner_insert" ON storage.objects;
CREATE POLICY "artifex_documents_owner_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "artifex_documents_owner_update" ON storage.objects;
CREATE POLICY "artifex_documents_owner_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
)
WITH CHECK (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

DROP POLICY IF EXISTS "artifex_documents_owner_delete" ON storage.objects;
CREATE POLICY "artifex_documents_owner_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);
