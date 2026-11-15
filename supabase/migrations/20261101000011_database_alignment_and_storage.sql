-- ============================================================================
-- Migration: 20261101000011_database_alignment_and_storage.sql
-- Description: Hardened operational tables, service-role idempotency, append-only
--              consent audit, partitioned feature flags, and exact-path storage RLS.
-- Safety: Non-destructive, idempotent, preserves all existing tables and data.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. DETERMINISTIC STORAGE PATH NORMALIZATION FUNCTION
-- ----------------------------------------------------------------------------

-- Normalizes relative paths, full public URLs, and signed URLs (with tokens)
-- to a canonical bucket-relative object path for exact equality comparison.
CREATE OR REPLACE FUNCTION public.normalize_storage_path(p_raw_path TEXT, p_bucket TEXT)
RETURNS TEXT AS $$
BEGIN
    IF p_raw_path IS NULL OR trim(p_raw_path) = '' THEN
        RETURN '';
    END IF;
    -- 1. Strip query parameters (e.g. ?token=...)
    -- 2. Strip protocol, host, and storage prefix up to the bucket folder
    -- 3. Strip any leading slashes
    RETURN regexp_replace(
        regexp_replace(split_part(trim(p_raw_path), '?', 1), '^.*[/]' || p_bucket || '[/]', ''),
        '^/+',
        ''
    );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ----------------------------------------------------------------------------
-- 2. OPERATIONAL TABLES
-- ----------------------------------------------------------------------------

-- A. Informed Consent Audit Log (Append-Only DPDP Compliance)
-- Notice: artisan_id preserves historical UUID; profile_id uses ON DELETE SET NULL
-- so profile deletion never cascades to erase legal audit history.
CREATE TABLE IF NOT EXISTS public.consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    artisan_id UUID NOT NULL,
    profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    consent_type TEXT NOT NULL,
    granted BOOLEAN NOT NULL DEFAULT TRUE,
    language TEXT NOT NULL DEFAULT 'hi',
    device_fingerprint TEXT,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consent_records_artisan_created 
ON public.consent_records(artisan_id, created_at DESC);

-- B. Idempotency Keys (Backend Service-Role Exclusive)
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
    key TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    route TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed')),
    status_code INTEGER,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires 
ON public.idempotency_keys(expires_at);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user_route 
ON public.idempotency_keys(user_id, route);

-- C. User Reports & Grievance Queue
CREATE TABLE IF NOT EXISTS public.user_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reported_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'resolved', 'dismissed')),
    admin_note TEXT,
    resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_different_users CHECK (reporter_id != reported_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_reports_status_created 
ON public.user_reports(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_user_reports_updated_at ON public.user_reports;
CREATE TRIGGER trg_user_reports_updated_at
BEFORE UPDATE ON public.user_reports
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- D. Translation Review Queue
CREATE TABLE IF NOT EXISTS public.translation_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_text TEXT NOT NULL,
    source_lang TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    translated_text TEXT NOT NULL,
    confidence NUMERIC(4,3) CHECK (confidence >= 0.0 AND confidence <= 1.0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_translation_reviews_status 
ON public.translation_reviews(status);

DROP TRIGGER IF EXISTS trg_translation_reviews_updated_at ON public.translation_reviews;
CREATE TRIGGER trg_translation_reviews_updated_at
BEFORE UPDATE ON public.translation_reviews
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- E. Craft Terminology Glossary
CREATE TABLE IF NOT EXISTS public.glossary (
    term_key TEXT PRIMARY KEY,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_glossary_updated_at ON public.glossary;
CREATE TRIGGER trg_glossary_updated_at
BEFORE UPDATE ON public.glossary
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- F. Dynamic Platform Feature Flags (Partitioned by Public Visibility)
CREATE TABLE IF NOT EXISTS public.feature_flags (
    key TEXT PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_feature_flags_updated_at ON public.feature_flags;
CREATE TRIGGER trg_feature_flags_updated_at
BEFORE UPDATE ON public.feature_flags
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 3. EXPLICIT ROLE GRANTS & REVOCATIONS
-- ----------------------------------------------------------------------------

-- 1. Idempotency keys: backend service-role only; blocked from all client tokens
REVOKE ALL ON public.idempotency_keys FROM anon, authenticated, public;
GRANT ALL ON public.idempotency_keys TO service_role;

-- 2. Consent records: append-only for users; no client updates or deletes
REVOKE ALL ON public.consent_records FROM anon, authenticated, public;
GRANT SELECT, INSERT ON public.consent_records TO authenticated;
GRANT ALL ON public.consent_records TO service_role;

-- 3. User reports: standard users file/view own; admins update/resolve
REVOKE ALL ON public.user_reports FROM anon, authenticated, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_reports TO authenticated;
GRANT ALL ON public.user_reports TO service_role;

-- 4. Translation reviews: authenticated view; admins mutate
REVOKE ALL ON public.translation_reviews FROM anon, authenticated, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.translation_reviews TO authenticated;
GRANT ALL ON public.translation_reviews TO service_role;

-- 5. Glossary: public read; admin write
REVOKE ALL ON public.glossary FROM anon, authenticated, public;
GRANT SELECT ON public.glossary TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.glossary TO authenticated;
GRANT ALL ON public.glossary TO service_role;

-- 6. Feature flags: public read (filtered by RLS); admin write
REVOKE ALL ON public.feature_flags FROM anon, authenticated, public;
GRANT SELECT ON public.feature_flags TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.feature_flags TO authenticated;
GRANT ALL ON public.feature_flags TO service_role;

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translation_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glossary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

-- A. consent_records
-- Only artisans can record consent. Client DELETE policy removed completely.
DROP POLICY IF EXISTS "consent_records_select" ON public.consent_records;
CREATE POLICY "consent_records_select" ON public.consent_records
FOR SELECT TO authenticated
USING (artisan_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "consent_records_insert" ON public.consent_records;
CREATE POLICY "consent_records_insert" ON public.consent_records
FOR INSERT TO authenticated
WITH CHECK (
    artisan_id = auth.uid() 
    AND public.current_user_role() = 'artisan'
);

-- B. idempotency_keys (Explicitly blocked for client tokens; service_role bypasses RLS)
DROP POLICY IF EXISTS "idempotency_keys_block_clients" ON public.idempotency_keys;
CREATE POLICY "idempotency_keys_block_clients" ON public.idempotency_keys
FOR ALL TO public
USING (false);

-- C. user_reports
DROP POLICY IF EXISTS "user_reports_select" ON public.user_reports;
CREATE POLICY "user_reports_select" ON public.user_reports
FOR SELECT TO authenticated
USING (reporter_id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "user_reports_insert" ON public.user_reports;
CREATE POLICY "user_reports_insert" ON public.user_reports
FOR INSERT TO authenticated
WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS "user_reports_admin_update" ON public.user_reports;
CREATE POLICY "user_reports_admin_update" ON public.user_reports
FOR UPDATE TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "user_reports_admin_delete" ON public.user_reports;
CREATE POLICY "user_reports_admin_delete" ON public.user_reports
FOR DELETE TO authenticated
USING (public.current_user_role() = 'admin');

-- D. translation_reviews
DROP POLICY IF EXISTS "translation_reviews_select" ON public.translation_reviews;
CREATE POLICY "translation_reviews_select" ON public.translation_reviews
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "translation_reviews_admin_mutate" ON public.translation_reviews;
CREATE POLICY "translation_reviews_admin_mutate" ON public.translation_reviews
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- E. glossary
DROP POLICY IF EXISTS "glossary_select" ON public.glossary;
CREATE POLICY "glossary_select" ON public.glossary
FOR SELECT USING (true);

DROP POLICY IF EXISTS "glossary_admin_mutate" ON public.glossary;
CREATE POLICY "glossary_admin_mutate" ON public.glossary
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- F. feature_flags (Partitioned by is_public)
DROP POLICY IF EXISTS "feature_flags_select" ON public.feature_flags;
CREATE POLICY "feature_flags_select" ON public.feature_flags
FOR SELECT
USING (is_public = true OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "feature_flags_admin_mutate" ON public.feature_flags;
CREATE POLICY "feature_flags_admin_mutate" ON public.feature_flags
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- ----------------------------------------------------------------------------
-- 5. STORAGE BUCKETS (Preserving Existing Configuration via ON CONFLICT DO NOTHING)
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES
    ('artifex-media', 'artifex-media', true),
    ('artifex-audio', 'artifex-audio', false),
    ('artifex-documents', 'artifex-documents', false)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. HARDENED STORAGE RLS POLICIES (Normalized Exact-Path Matching)
-- ----------------------------------------------------------------------------

-- ============================================================================
-- A. BUCKET: artifex-media (Public CDN Read, Dual-Segment Owner Mutation)
-- ============================================================================

DROP POLICY IF EXISTS "artifex_media_public_select" ON storage.objects;
CREATE POLICY "artifex_media_public_select" ON storage.objects
FOR SELECT
USING (bucket_id = 'artifex-media');

DROP POLICY IF EXISTS "artifex_media_owner_insert" ON storage.objects;
CREATE POLICY "artifex_media_owner_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "artifex_media_owner_update" ON storage.objects;
CREATE POLICY "artifex_media_owner_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
)
WITH CHECK (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

DROP POLICY IF EXISTS "artifex_media_owner_delete" ON storage.objects;
CREATE POLICY "artifex_media_owner_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'artifex-media' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('raw', 'enhanced', 'thumbs', 'uploads', 'avatars')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

-- ============================================================================
-- B. BUCKET: artifex-audio (Private: Exact Owner, Chat/Quote Participant, Admin)
-- ============================================================================

DROP POLICY IF EXISTS "artifex_audio_select" ON storage.objects;
CREATE POLICY "artifex_audio_select" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'artifex-audio' AND
    (
        -- 1. Direct file owner
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        -- 2. Administrator
        OR public.current_user_role() = 'admin'
        -- 3. Exact conversation participant where audio note was exchanged
        OR EXISTS (
            SELECT 1 FROM public.messages m
            JOIN public.conversations c ON c.id = m.conversation_id
            WHERE (c.buyer_id = auth.uid() OR c.artisan_id = auth.uid())
              AND name = public.normalize_storage_path(m.audio_path, 'artifex-audio')
        )
        -- 4. Exact RFQ quote participant where a voice quote was submitted
        OR EXISTS (
            SELECT 1 FROM public.rfq_quotes q
            JOIN public.rfqs r ON r.id = q.rfq_id
            WHERE (r.buyer_id = auth.uid() OR q.artisan_id = auth.uid())
              AND name = public.normalize_storage_path(q.voice_note_url, 'artifex-audio')
        )
        -- 5. Verified public artisan story audio (Requires artisan verification OR published product)
        OR EXISTS (
            SELECT 1 FROM public.artisan_profiles ap
            WHERE ap.story_audio_path IS NOT NULL 
              AND ap.story_audio_path != ''
              AND (
                  ap.verified = true 
                  OR EXISTS (
                      SELECT 1 FROM public.products p 
                      WHERE p.artisan_id = ap.profile_id AND p.status = 'published'
                  )
              )
              AND name = public.normalize_storage_path(ap.story_audio_path, 'artifex-audio')
        )
    )
);

DROP POLICY IF EXISTS "artifex_audio_owner_insert" ON storage.objects;
CREATE POLICY "artifex_audio_owner_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "artifex_audio_owner_update" ON storage.objects;
CREATE POLICY "artifex_audio_owner_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
)
WITH CHECK (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

DROP POLICY IF EXISTS "artifex_audio_owner_delete" ON storage.objects;
CREATE POLICY "artifex_audio_owner_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'artifex-audio' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('voice', 'raw', 'audio')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

-- ============================================================================
-- C. BUCKET: artifex-documents (Private: Order Participants & Admin Only)
-- ============================================================================

DROP POLICY IF EXISTS "artifex_documents_select" ON storage.objects;
CREATE POLICY "artifex_documents_select" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'artifex-documents' AND
    (
        -- 1. Document uploader
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        -- 2. Administrator
        OR public.current_user_role() = 'admin'
        -- 3. Order buyer or artisan matching exact normalized invoice or dispatch proof path
        OR EXISTS (
            SELECT 1 FROM public.orders o
            WHERE (o.buyer_id = auth.uid() OR o.artisan_id = auth.uid())
              AND (
                  name = public.normalize_storage_path(o.invoice_url, 'artifex-documents')
                  OR name = public.normalize_storage_path(o.photo_proof_url, 'artifex-documents')
              )
        )
    )
);

DROP POLICY IF EXISTS "artifex_documents_owner_insert" ON storage.objects;
CREATE POLICY "artifex_documents_owner_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
    )
);

DROP POLICY IF EXISTS "artifex_documents_owner_update" ON storage.objects;
CREATE POLICY "artifex_documents_owner_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
)
WITH CHECK (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

DROP POLICY IF EXISTS "artifex_documents_owner_delete" ON storage.objects;
CREATE POLICY "artifex_documents_owner_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'artifex-documents' AND
    (
        (storage.foldername(name))[1] = auth.uid()::text
        OR (
            (storage.foldername(name))[1] IN ('documents', 'invoices', 'pos')
            AND (storage.foldername(name))[2] = auth.uid()::text
        )
        OR public.current_user_role() = 'admin'
    )
);

