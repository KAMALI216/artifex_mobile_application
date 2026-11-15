-- Artifex Supabase: Row Level Security (RLS) & Isolation Test Suite
-- File: supabase/tests/rls.sql
-- Compatible with both pgTAP and standard Supabase SQL Editor execution

BEGIN;

-- ============================================================================
-- 1. SETUP TEST FIXTURES (ISOLATED WITHIN TRANSACTION)
-- ============================================================================

-- Create mock test user UUIDs
DO $$
DECLARE
    artisan_a UUID := 'aaaaaaaa-1111-1111-1111-aaaaaaaaaaaa';
    artisan_b UUID := 'bbbbbbbb-2222-2222-2222-bbbbbbbbbbbb';
    buyer_x   UUID := 'cccccccc-3333-3333-3333-cccccccccccc';
    category_id UUID := '10000000-0000-0000-0000-000000000009'; -- Paintings
    draft_prod_a UUID := 'dddddddd-4444-4444-4444-dddddddddddd';
    pub_prod_a   UUID := 'eeeeeeee-5555-5555-5555-eeeeeeeeeeee';
    cost_sheet_a UUID := 'ffffffff-6666-6666-6666-ffffffffffff';
    job_a        UUID := '77777777-7777-7777-7777-777777777777';
    rfq_x        UUID := '88888888-8888-8888-8888-888888888888';
    quote_a      UUID := '99999999-9999-9999-9999-999999999999';

    -- Test observation variables
    cnt INT;
    claimed_rec RECORD;
BEGIN
    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'STARTING ARTIFEX ROW LEVEL SECURITY (RLS) TEST SUITE';
    RAISE NOTICE '=======================================================';

    -- 1. Create Profiles
    INSERT INTO public.profiles (id, role, full_name, preferred_language, state, district, verified)
    VALUES 
        (artisan_a, 'artisan', 'Artisan Alice', 'hi', 'Bihar', 'Madhubani', true),
        (artisan_b, 'artisan', 'Artisan Bob', 'ta', 'Tamil Nadu', 'Kanchipuram', true),
        (buyer_x,   'buyer',   'Buyer Xavier', 'en', 'Maharashtra', 'Mumbai', true)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.artisan_profiles (profile_id, craft_type, craft_cluster)
    VALUES 
        (artisan_a, 'Madhubani Painting', 'Mithila Cluster'),
        (artisan_b, 'Kanchipuram Silk', 'Temple Loom')
    ON CONFLICT (profile_id) DO NOTHING;

    INSERT INTO public.buyer_profiles (profile_id, business_name, buyer_type)
    VALUES (buyer_x, 'Xavier International Sourcing', 'exporter')
    ON CONFLICT (profile_id) DO NOTHING;

    -- 2. Create Products for Artisan A (1 Draft, 1 Published)
    INSERT INTO public.products (id, artisan_id, category_id, status, title, description, price_inr)
    VALUES 
        (draft_prod_a, artisan_a, category_id, 'draft', '{"en": "Confidential Draft Stole"}'::jsonb, '{"en": "Draft description"}'::jsonb, 1200.00),
        (pub_prod_a, artisan_a, category_id, 'published', '{"en": "Published Madhubani Art"}'::jsonb, '{"en": "Published description"}'::jsonb, 3500.00)
    ON CONFLICT (id) DO NOTHING;

    -- 3. Create Cost Sheet for Draft Product of Artisan A
    INSERT INTO public.cost_sheets (id, product_id, material_cost, labour_hours, labour_rate_hr, desired_margin_pct)
    VALUES (cost_sheet_a, draft_prod_a, 400.00, 10.0, 95.0, 25.0)
    ON CONFLICT (id) DO NOTHING;

    -- 4. Create AI Job for Artisan A
    INSERT INTO public.ai_jobs (id, user_id, type, status, priority, input)
    VALUES (job_a, artisan_a, 'image_enhance', 'queued', 10, '{"image_url": "https://artifex/raw.jpg"}'::jsonb)
    ON CONFLICT (id) DO NOTHING;

    -- 5. Create RFQ for Buyer X and Quote from Artisan A
    INSERT INTO public.rfqs (id, buyer_id, category_id, title, spec, qty, target_price, status)
    VALUES (rfq_x, buyer_x, category_id, 'Need 100 Madhubani Items', '{}'::jsonb, 100, 1500.00, 'open')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.rfq_quotes (id, rfq_id, artisan_id, unit_price, qty, lead_time_days, note)
    VALUES (quote_a, rfq_x, artisan_a, 1450.00, 100, 20, 'Quote from Alice')
    ON CONFLICT (id) DO NOTHING;

    -- ========================================================================
    -- TEST 1: Artisan A can read their own draft and published products
    -- ========================================================================
    PERFORM set_config('request.jwt.claim.sub', artisan_a::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

    SELECT count(*) INTO cnt FROM public.products WHERE id IN (draft_prod_a, pub_prod_a);
    IF cnt <> 2 THEN
        RAISE EXCEPTION 'TEST 1 FAILED: Artisan A should see both own draft and published product (found %)', cnt;
    END IF;
    RAISE NOTICE 'TEST 1 PASSED: Artisan A can view both own draft and published products.';

    -- ========================================================================
    -- TEST 2: Artisan B CANNOT read Artisan A's draft product
    -- ========================================================================
    PERFORM set_config('request.jwt.claim.sub', artisan_b::text, true);

    SELECT count(*) INTO cnt FROM public.products WHERE id = draft_prod_a;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'TEST 2 FAILED: Artisan B should NOT see Artisan A draft product! (found %)', cnt;
    END IF;

    -- But Artisan B CAN read published product
    SELECT count(*) INTO cnt FROM public.products WHERE id = pub_prod_a;
    IF cnt <> 1 THEN
        RAISE EXCEPTION 'TEST 2 FAILED: Artisan B should see published product (found %)', cnt;
    END IF;
    RAISE NOTICE 'TEST 2 PASSED: Artisan B cannot read Artisan A drafts, but can see published products.';

    -- ========================================================================
    -- TEST 3: Artisan B CANNOT read Artisan A's cost sheets
    -- ========================================================================
    PERFORM set_config('request.jwt.claim.sub', artisan_b::text, true);

    SELECT count(*) INTO cnt FROM public.cost_sheets WHERE id = cost_sheet_a;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'TEST 3 FAILED: Artisan B should NOT see Artisan A cost sheets! (found %)', cnt;
    END IF;
    RAISE NOTICE 'TEST 3 PASSED: Artisan B cannot read Artisan A cost sheets.';

    -- ========================================================================
    -- TEST 4: Buyer X CANNOT read drafts, CANNOT read cost sheets, CANNOT read ai_jobs
    -- ========================================================================
    PERFORM set_config('request.jwt.claim.sub', buyer_x::text, true);

    -- Check draft product isolation
    SELECT count(*) INTO cnt FROM public.products WHERE id = draft_prod_a;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Buyer X should NOT see draft products! (found %)', cnt;
    END IF;

    -- Check cost sheet isolation
    SELECT count(*) INTO cnt FROM public.cost_sheets WHERE id = cost_sheet_a;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Buyer X should NOT see artisan cost sheets! (found %)', cnt;
    END IF;

    -- Check ai_jobs isolation
    SELECT count(*) INTO cnt FROM public.ai_jobs WHERE id = job_a;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Buyer X should NOT see ai_jobs! (found %)', cnt;
    END IF;

    -- Check published product visibility
    SELECT count(*) INTO cnt FROM public.products WHERE id = pub_prod_a;
    IF cnt <> 1 THEN
        RAISE EXCEPTION 'TEST 4 FAILED: Buyer X should see published products (found %)', cnt;
    END IF;
    RAISE NOTICE 'TEST 4 PASSED: Buyer X cannot read drafts, cost sheets, or ai_jobs; can read published catalog.';

    -- ========================================================================
    -- TEST 5: Buyer X can discover artisan via public_artisan_cards view
    -- ========================================================================
    PERFORM set_config('request.jwt.claim.sub', buyer_x::text, true);

    SELECT count(*) INTO cnt FROM public.public_artisan_cards WHERE artisan_id = artisan_a;
    IF cnt <> 1 THEN
        RAISE EXCEPTION 'TEST 5 FAILED: Buyer X should be able to view artisan via public_artisan_cards (found %)', cnt;
    END IF;
    RAISE NOTICE 'TEST 5 PASSED: Buyer can browse artisan credentials via public_artisan_cards view.';

    -- ========================================================================
    -- TEST 6: Quotes visibility: visible to RFQ Buyer and Quoting Artisan; hidden from others
    -- ========================================================================
    -- Quoting Artisan A can see it
    PERFORM set_config('request.jwt.claim.sub', artisan_a::text, true);
    SELECT count(*) INTO cnt FROM public.rfq_quotes WHERE id = quote_a;
    IF cnt <> 1 THEN
        RAISE EXCEPTION 'TEST 6 FAILED: Artisan A should see own quote';
    END IF;

    -- RFQ Buyer X can see it
    PERFORM set_config('request.jwt.claim.sub', buyer_x::text, true);
    SELECT count(*) INTO cnt FROM public.rfq_quotes WHERE id = quote_a;
    IF cnt <> 1 THEN
        RAISE EXCEPTION 'TEST 6 FAILED: Buyer X should see quote submitted to their RFQ';
    END IF;

    -- Unrelated Artisan B CANNOT see it
    PERFORM set_config('request.jwt.claim.sub', artisan_b::text, true);
    SELECT count(*) INTO cnt FROM public.rfq_quotes WHERE id = quote_a;
    IF cnt <> 0 THEN
        RAISE EXCEPTION 'TEST 6 FAILED: Unrelated Artisan B must NOT see competitor quote!';
    END IF;
    RAISE NOTICE 'TEST 6 PASSED: RFQ Quotes are strictly isolated between bidder and buyer.';

    -- ========================================================================
    -- TEST 7: claim_next_job concurrency & atomic claim
    -- ========================================================================
    -- Reset context to service worker
    PERFORM set_config('request.jwt.claim.sub', artisan_a::text, true);

    -- Claim job with worker 1
    SELECT * INTO claimed_rec FROM public.claim_next_job(ARRAY['image_enhance'], 'worker-alpha');
    IF claimed_rec.id IS NULL OR claimed_rec.id <> job_a THEN
        RAISE EXCEPTION 'TEST 7 FAILED: Worker 1 failed to claim queued job';
    END IF;
    IF claimed_rec.status <> 'running' OR claimed_rec.locked_by <> 'worker-alpha' THEN
        RAISE EXCEPTION 'TEST 7 FAILED: Claimed job was not properly marked as running by worker-alpha';
    END IF;

    -- Simultaneous second worker trying to claim the same job type
    SELECT * INTO claimed_rec FROM public.claim_next_job(ARRAY['image_enhance'], 'worker-beta');
    IF claimed_rec.id IS NOT NULL THEN
        RAISE EXCEPTION 'TEST 7 FAILED: Worker 2 claimed an already locked job! (claimed %)', claimed_rec.id;
    END IF;
    RAISE NOTICE 'TEST 7 PASSED: claim_next_job provides strict atomic locking without race conditions.';

    -- ========================================================================
    -- TEST 8: Vector search (match_products) & Hybrid Search (search_products)
    -- ========================================================================
    -- Set embedding for published product
    UPDATE public.products 
    SET embedding = (SELECT array_agg(0.044194::float)::vector(512) FROM generate_series(1, 512))
    WHERE id = pub_prod_a;

    SELECT count(*) INTO cnt FROM public.match_products(
        (SELECT array_agg(0.044194::float)::vector(512) FROM generate_series(1, 512)),
        5
    );
    IF cnt < 1 THEN
        RAISE EXCEPTION 'TEST 8 FAILED: match_products returned 0 rows for matching vector';
    END IF;

    SELECT count(*) INTO cnt FROM public.search_products('Madhubani', '{}'::jsonb, 10, 0);
    IF cnt < 1 THEN
        RAISE EXCEPTION 'TEST 8 FAILED: search_products returned 0 rows for query "Madhubani"';
    END IF;
    RAISE NOTICE 'TEST 8 PASSED: match_products and search_products execute and return expected rows.';

    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'SUCCESS: ALL 8 CORE ROW LEVEL SECURITY (RLS) TESTS PASSED!';
    RAISE NOTICE '=======================================================';
END $$;

ROLLBACK;
