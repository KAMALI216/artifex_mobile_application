-- Migration: 20261125000001_cooperative_orders.sql
-- Description: Schema, Constraints, Indexes, and RLS policies for Cooperative Bulk Orders and Cluster Artisan Groups.

-- ============================================================================
-- 1. ARTISAN GROUPS & SHG CLUSTERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.artisan_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    cluster TEXT NOT NULL,
    craft_type TEXT NOT NULL,
    lead_artisan_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    capacity_monthly INTEGER NOT NULL DEFAULT 1000 CHECK (capacity_monthly > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.artisan_group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.artisan_groups(id) ON DELETE CASCADE,
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member', 'coordinator')),
    capacity_share_pct NUMERIC(5,2) NOT NULL DEFAULT 25.00 CHECK (capacity_share_pct >= 0 AND capacity_share_pct <= 100),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_artisan_group_membership UNIQUE (group_id, artisan_id)
);

-- ============================================================================
-- 2. COOPERATIVE BULK ORDERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cooperative_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID REFERENCES public.artisan_groups(id) ON DELETE SET NULL,
    rfq_id UUID REFERENCES public.rfqs(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    craft_type TEXT NOT NULL,
    total_qty INTEGER NOT NULL CHECK (total_qty > 0),
    target_price_unit NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (target_price_unit >= 0),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
    delivery_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'grouped', 'in_production', 'completed', 'delivered', 'cancelled')),
    specs JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. PER-ARTISAN ALLOCATED SHARES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cooperative_order_shares (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cooperative_order_id UUID NOT NULL REFERENCES public.cooperative_orders(id) ON DELETE CASCADE,
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    allocated_qty INTEGER NOT NULL CHECK (allocated_qty > 0),
    accepted_qty INTEGER DEFAULT 0 CHECK (accepted_qty >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'in_production', 'completed')),
    share_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (share_amount >= 0),
    progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
    notes TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 4. TIMELINE AUDIT EVENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cooperative_order_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cooperative_order_id UUID NOT NULL REFERENCES public.cooperative_orders(id) ON DELETE CASCADE,
    share_id UUID REFERENCES public.cooperative_order_shares(id) ON DELETE SET NULL,
    artisan_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. PERFORMANCE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_artisan_groups_cluster ON public.artisan_groups(cluster);
CREATE INDEX IF NOT EXISTS idx_group_members_artisan ON public.artisan_group_members(artisan_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_orders_buyer ON public.cooperative_orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_orders_group ON public.cooperative_orders(group_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_order_shares_artisan ON public.cooperative_order_shares(artisan_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_order_shares_order ON public.cooperative_order_shares(cooperative_order_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_order_events_order ON public.cooperative_order_events(cooperative_order_id);

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.artisan_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artisan_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_order_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_order_events ENABLE ROW LEVEL SECURITY;

-- Artisan Groups RLS
DROP POLICY IF EXISTS "artisan_groups_select" ON public.artisan_groups;
CREATE POLICY "artisan_groups_select" ON public.artisan_groups
    FOR SELECT TO authenticated
    USING (true);

-- Group Members RLS
DROP POLICY IF EXISTS "artisan_group_members_select" ON public.artisan_group_members;
CREATE POLICY "artisan_group_members_select" ON public.artisan_group_members
    FOR SELECT TO authenticated
    USING (true);

-- Cooperative Orders RLS
DROP POLICY IF EXISTS "coop_orders_buyer_select" ON public.cooperative_orders;
CREATE POLICY "coop_orders_buyer_select" ON public.cooperative_orders
    FOR SELECT TO authenticated
    USING (
        buyer_id = auth.uid() OR
        EXISTS (
            SELECT 1 FROM public.cooperative_order_shares s
            WHERE s.cooperative_order_id = cooperative_orders.id AND s.artisan_id = auth.uid()
        ) OR
        EXISTS (
            SELECT 1 FROM public.artisan_group_members m
            WHERE m.group_id = cooperative_orders.group_id AND m.artisan_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "coop_orders_buyer_insert" ON public.cooperative_orders;
CREATE POLICY "coop_orders_buyer_insert" ON public.cooperative_orders
    FOR INSERT TO authenticated
    WITH CHECK (buyer_id = auth.uid());

DROP POLICY IF EXISTS "coop_orders_buyer_update" ON public.cooperative_orders;
CREATE POLICY "coop_orders_buyer_update" ON public.cooperative_orders
    FOR UPDATE TO authenticated
    USING (buyer_id = auth.uid());

-- Cooperative Shares RLS
DROP POLICY IF EXISTS "coop_shares_select" ON public.cooperative_order_shares;
CREATE POLICY "coop_shares_select" ON public.cooperative_order_shares
    FOR SELECT TO authenticated
    USING (
        artisan_id = auth.uid() OR
        EXISTS (
            SELECT 1 FROM public.cooperative_orders o
            WHERE o.id = cooperative_order_shares.cooperative_order_id AND o.buyer_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "coop_shares_update" ON public.cooperative_order_shares;
CREATE POLICY "coop_shares_update" ON public.cooperative_order_shares
    FOR UPDATE TO authenticated
    USING (artisan_id = auth.uid())
    WITH CHECK (artisan_id = auth.uid());

-- Realtime publication for cooperative tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.cooperative_orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cooperative_order_shares;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cooperative_order_events;
