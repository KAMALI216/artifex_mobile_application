-- Migration: 20261119000012_messaging_notifications_rfq.sql
-- Description: Triggers, RLS policies and optimizations for real-time messaging, notifications and RFQ quotation lifecycle.

-- ============================================================================
-- 1. NOTIFICATIONS RLS POLICIES
-- ============================================================================

-- Allow users to read and manage their own notifications
DROP POLICY IF EXISTS "notifications_manage" ON public.notifications;
CREATE POLICY "notifications_manage" ON public.notifications FOR SELECT
TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_update" ON public.notifications;
CREATE POLICY "notifications_update" ON public.notifications FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_delete" ON public.notifications;
CREATE POLICY "notifications_delete" ON public.notifications FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- Allow authenticated users or triggers to insert notifications for recipients
DROP POLICY IF EXISTS "notifications_insert" ON public.notifications;
CREATE POLICY "notifications_insert" ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (true);

-- Enable Realtime replication for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rfqs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rfq_quotes;

-- ============================================================================
-- 2. MESSAGES UPDATE POLICY (Mark as read)
-- ============================================================================

DROP POLICY IF EXISTS "messages_update" ON public.messages;
CREATE POLICY "messages_update" ON public.messages FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND (c.buyer_id = auth.uid() OR c.artisan_id = auth.uid())
    ) OR public.current_user_role() = 'admin'
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND (c.buyer_id = auth.uid() OR c.artisan_id = auth.uid())
    ) OR public.current_user_role() = 'admin'
);

-- ============================================================================
-- 3. RFQS & RFQ_QUOTES POLICIES
-- ============================================================================

DROP POLICY IF EXISTS "rfqs_select" ON public.rfqs;
CREATE POLICY "rfqs_select" ON public.rfqs FOR SELECT
TO authenticated
USING (
    buyer_id = auth.uid() OR
    public.current_user_role() IN ('artisan', 'admin')
);

DROP POLICY IF EXISTS "rfqs_update" ON public.rfqs;
CREATE POLICY "rfqs_update" ON public.rfqs FOR UPDATE
TO authenticated
USING (
    buyer_id = auth.uid() OR public.current_user_role() = 'admin'
)
WITH CHECK (
    buyer_id = auth.uid() OR public.current_user_role() = 'admin'
);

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
)
WITH CHECK (
    artisan_id = auth.uid() OR
    EXISTS (
        SELECT 1 FROM public.rfqs r 
        WHERE r.id = rfq_quotes.rfq_id AND r.buyer_id = auth.uid()
    ) OR
    public.current_user_role() = 'admin'
);

-- ============================================================================
-- 4. NOTIFICATION TRIGGERS
-- ============================================================================

-- Trigger 4.1: New Message Notification
CREATE OR REPLACE FUNCTION public.fn_trg_notify_new_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_conv RECORD;
    v_sender_name TEXT;
    v_recipient_id UUID;
BEGIN
    SELECT buyer_id, artisan_id INTO v_conv FROM public.conversations WHERE id = NEW.conversation_id;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    IF NEW.sender_id = v_conv.buyer_id THEN
        v_recipient_id := v_conv.artisan_id;
    ELSE
        v_recipient_id := v_conv.buyer_id;
    END IF;

    SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = NEW.sender_id;

    -- Update conversation updated_at for ordering
    UPDATE public.conversations SET updated_at = NOW() WHERE id = NEW.conversation_id;

    INSERT INTO public.notifications (user_id, type, payload)
    VALUES (
        v_recipient_id,
        'new_message',
        jsonb_build_object(
            'conversation_id', NEW.conversation_id,
            'message_id', NEW.id,
            'sender_id', NEW.sender_id,
            'sender_name', COALESCE(v_sender_name, 'Artifex User'),
            'title', 'New message from ' || COALESCE(v_sender_name, 'User'),
            'body', substring(COALESCE(NEW.body, 'Sent an attachment') from 1 for 100),
            'created_at', NEW.created_at
        )
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_message ON public.messages;
CREATE TRIGGER trg_notify_new_message
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.fn_trg_notify_new_message();

-- Trigger 4.2: New RFQ Quotation Notification
CREATE OR REPLACE FUNCTION public.fn_trg_notify_new_rfq_quote()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rfq RECORD;
    v_artisan_name TEXT;
BEGIN
    SELECT id, buyer_id, title INTO v_rfq FROM public.rfqs WHERE id = NEW.rfq_id;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    SELECT full_name INTO v_artisan_name FROM public.profiles WHERE id = NEW.artisan_id;

    -- Update rfq status to 'quoted' if currently 'open'
    UPDATE public.rfqs SET status = 'quoted', updated_at = NOW() WHERE id = NEW.rfq_id AND status = 'open';

    INSERT INTO public.notifications (user_id, type, payload)
    VALUES (
        v_rfq.buyer_id,
        'rfq_quote_received',
        jsonb_build_object(
            'rfq_id', NEW.rfq_id,
            'quote_id', NEW.id,
            'artisan_id', NEW.artisan_id,
            'artisan_name', COALESCE(v_artisan_name, 'Artisan'),
            'title', 'New Quotation Received: ' || v_rfq.title,
            'body', COALESCE(v_artisan_name, 'An artisan') || ' quoted ₹' || NEW.unit_price || ' for ' || v_rfq.title,
            'unit_price', NEW.unit_price,
            'qty', NEW.qty,
            'lead_time_days', NEW.lead_time_days,
            'created_at', NEW.created_at
        )
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_rfq_quote ON public.rfq_quotes;
CREATE TRIGGER trg_notify_new_rfq_quote
AFTER INSERT ON public.rfq_quotes
FOR EACH ROW
EXECUTE FUNCTION public.fn_trg_notify_new_rfq_quote();

-- Trigger 4.3: Quotation Accepted / Rejected Status Change
CREATE OR REPLACE FUNCTION public.fn_trg_notify_rfq_quote_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rfq RECORD;
BEGIN
    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    SELECT id, title INTO v_rfq FROM public.rfqs WHERE id = NEW.rfq_id;

    IF NEW.status = 'accepted' THEN
        UPDATE public.rfqs SET status = 'accepted', updated_at = NOW() WHERE id = NEW.rfq_id;

        INSERT INTO public.notifications (user_id, type, payload)
        VALUES (
            NEW.artisan_id,
            'rfq_quote_accepted',
            jsonb_build_object(
                'rfq_id', NEW.rfq_id,
                'quote_id', NEW.id,
                'title', 'Quotation Accepted! 🎉',
                'body', 'Your quotation for "' || COALESCE(v_rfq.title, 'RFQ') || '" was accepted by the buyer.',
                'status', 'accepted',
                'created_at', NOW()
            )
        );
    ELSIF NEW.status = 'rejected' THEN
        INSERT INTO public.notifications (user_id, type, payload)
        VALUES (
            NEW.artisan_id,
            'rfq_quote_rejected',
            jsonb_build_object(
                'rfq_id', NEW.rfq_id,
                'quote_id', NEW.id,
                'title', 'Quotation Status Update',
                'body', 'Your quotation for "' || COALESCE(v_rfq.title, 'RFQ') || '" was declined.',
                'status', 'rejected',
                'created_at', NOW()
            )
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_rfq_quote_status ON public.rfq_quotes;
CREATE TRIGGER trg_notify_rfq_quote_status
AFTER UPDATE OF status ON public.rfq_quotes
FOR EACH ROW
EXECUTE FUNCTION public.fn_trg_notify_rfq_quote_status();

-- Trigger 4.4: Notify Cluster Artisans on New RFQ
CREATE OR REPLACE FUNCTION public.fn_trg_notify_rfq_cluster_artisans()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_cluster TEXT;
    v_buyer_name TEXT;
    v_artisan RECORD;
BEGIN
    v_cluster := NEW.spec->>'cluster';
    SELECT full_name INTO v_buyer_name FROM public.profiles WHERE id = NEW.buyer_id;

    FOR v_artisan IN
        SELECT ap.profile_id
        FROM public.artisan_profiles ap
        WHERE (v_cluster IS NOT NULL AND ap.craft_cluster ILIKE '%' || v_cluster || '%')
           OR (v_cluster IS NULL)
    LOOP
        INSERT INTO public.notifications (user_id, type, payload)
        VALUES (
            v_artisan.profile_id,
            'new_rfq_opportunity',
            jsonb_build_object(
                'rfq_id', NEW.id,
                'title', 'New RFQ Opportunity: ' || NEW.title,
                'body', COALESCE(v_buyer_name, 'A buyer') || ' requested ' || NEW.qty || ' units in ' || COALESCE(v_cluster, 'craft category') || '.',
                'cluster', v_cluster,
                'target_price', NEW.target_price,
                'qty', NEW.qty,
                'needed_by', NEW.needed_by,
                'created_at', NEW.created_at
            )
        );
    END LOOP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_rfq_cluster_artisans ON public.rfqs;
CREATE TRIGGER trg_notify_rfq_cluster_artisans
AFTER INSERT ON public.rfqs
FOR EACH ROW
EXECUTE FUNCTION public.fn_trg_notify_rfq_cluster_artisans();

-- ============================================================================
-- 5. PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON public.messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_unread ON public.messages (conversation_id, read_at) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications (user_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rfqs_buyer_status ON public.rfqs (buyer_id, status);
CREATE INDEX IF NOT EXISTS idx_rfq_quotes_rfq_artisan ON public.rfq_quotes (rfq_id, artisan_id);
