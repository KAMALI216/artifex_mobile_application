-- Migration: 20261125000002_price_negotiation_offers.sql
-- Description: Buyer Make-an-Offer price negotiation schema with counter-offers, RLS policies, indexes, and Realtime replication.

-- ============================================================================
-- 1. PRODUCT OFFERS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.product_offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    original_price NUMERIC(12,2) NOT NULL CHECK (original_price >= 0),
    offered_price NUMERIC(12,2) NOT NULL CHECK (offered_price > 0),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    counter_price NUMERIC(12,2) CHECK (counter_price IS NULL OR counter_price > 0),
    counter_note TEXT,
    buyer_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'countered', 'accepted', 'rejected', 'ordered', 'expired')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger for updated_at
CREATE TRIGGER trg_product_offers_updated_at
BEFORE UPDATE ON public.product_offers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_product_offers_buyer ON public.product_offers(buyer_id);
CREATE INDEX IF NOT EXISTS idx_product_offers_artisan ON public.product_offers(artisan_id);
CREATE INDEX IF NOT EXISTS idx_product_offers_product ON public.product_offers(product_id);
CREATE INDEX IF NOT EXISTS idx_product_offers_status ON public.product_offers(status);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.product_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offers_select" ON public.product_offers;
CREATE POLICY "offers_select" ON public.product_offers FOR SELECT
TO authenticated
USING (
    buyer_id = auth.uid() OR
    artisan_id = auth.uid() OR
    public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "offers_insert" ON public.product_offers;
CREATE POLICY "offers_insert" ON public.product_offers FOR INSERT
TO authenticated
WITH CHECK (
    buyer_id = auth.uid() OR
    public.current_user_role() IN ('buyer', 'admin')
);

DROP POLICY IF EXISTS "offers_update" ON public.product_offers;
CREATE POLICY "offers_update" ON public.product_offers FOR UPDATE
TO authenticated
USING (
    buyer_id = auth.uid() OR
    artisan_id = auth.uid() OR
    public.current_user_role() = 'admin'
)
WITH CHECK (
    buyer_id = auth.uid() OR
    artisan_id = auth.uid() OR
    public.current_user_role() = 'admin'
);

-- ============================================================================
-- 4. REALTIME REPLICATION
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'product_offers'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.product_offers;
    END IF;
END $$;
