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
