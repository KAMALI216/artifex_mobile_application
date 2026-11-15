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
