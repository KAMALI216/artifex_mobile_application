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
