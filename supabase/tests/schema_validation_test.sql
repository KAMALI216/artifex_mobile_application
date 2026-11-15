-- Supabase Schema & Security Validation Test
-- File: supabase/tests/schema_validation_test.sql
-- Description: Validates all 27 Artifex tables exist and have Row Level Security (RLS) enabled.

DO $$
DECLARE
    missing_tables TEXT[] := ARRAY[]::TEXT[];
    non_rls_tables TEXT[] := ARRAY[]::TEXT[];
    expected_tables TEXT[] := ARRAY[
        'profiles',
        'artisan_profiles',
        'buyer_profiles',
        'categories',
        'products',
        'product_images',
        'voice_notes',
        'cost_sheets',
        'price_suggestions',
        'market_prices',
        'ai_jobs',
        'rfqs',
        'rfq_quotes',
        'conversations',
        'messages',
        'orders',
        'order_items',
        'order_events',
        'favorites',
        'reviews',
        'notifications',
        'device_tokens',
        'opportunities',
        'events',
        'demand_index',
        'model_registry',
        'audit_log'
    ];
    t TEXT;
    table_count INT;
    has_rls BOOLEAN;
BEGIN
    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'Starting Supabase 27-Table Schema and RLS Validation...';
    RAISE NOTICE '=======================================================';

    FOREACH t IN ARRAY expected_tables LOOP
        -- Check table exists in public schema
        SELECT COUNT(*) INTO table_count 
        FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = t;

        IF table_count = 0 THEN
            missing_tables := array_append(missing_tables, t);
        ELSE
            -- Check RLS is enabled on table
            SELECT relrowsecurity INTO has_rls
            FROM pg_class
            WHERE relname = t AND relnamespace = 'public'::regnamespace;

            IF NOT has_rls THEN
                non_rls_tables := array_append(non_rls_tables, t);
            END IF;
        END IF;
    END LOOP;

    IF array_length(missing_tables, 1) > 0 THEN
        RAISE EXCEPTION 'Schema Validation FAILED: Missing tables: %', missing_tables;
    END IF;

    IF array_length(non_rls_tables, 1) > 0 THEN
        RAISE EXCEPTION 'Security Validation FAILED: RLS NOT enabled on: %', non_rls_tables;
    END IF;

    RAISE NOTICE 'SUCCESS: All % expected tables exist and have Row Level Security (RLS) enabled.', array_length(expected_tables, 1);
END $$;
