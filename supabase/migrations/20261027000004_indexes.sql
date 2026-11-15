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
