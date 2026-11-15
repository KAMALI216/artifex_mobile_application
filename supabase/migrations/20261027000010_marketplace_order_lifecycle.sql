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
