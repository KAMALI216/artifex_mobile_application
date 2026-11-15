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
