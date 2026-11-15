-- Migration: 20261027000008_storage.sql
-- Description: Supabase Storage Buckets configuration, MIME rules, size limits, and security policies
-- Re-runnable: Yes

-- ============================================================================
-- 1. PROVISION STORAGE BUCKETS
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'product-originals',
        'product-originals',
        false,
        15728640, -- 15 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
    ),
    (
        'product-enhanced',
        'product-enhanced',
        true,
        10485760, -- 10 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'product-thumbs',
        'product-thumbs',
        true,
        2097152, -- 2 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'voice-notes',
        'voice-notes',
        false,
        26214400, -- 25 MB
        ARRAY['audio/mpeg', 'audio/wav', 'audio/m4a', 'audio/ogg', 'audio/webm', 'audio/aac', 'audio/flac']
    ),
    (
        'avatars',
        'avatars',
        true,
        5242880, -- 5 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'chat-media',
        'chat-media',
        false,
        20971520, -- 20 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/wav', 'audio/m4a', 'application/pdf']
    )
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- 2. STORAGE RLS POLICIES ON storage.objects
-- ============================================================================

-- A. PUBLIC READ BUCKETS (avatars, product-enhanced, product-thumbs)
DROP POLICY IF EXISTS "public_bucket_read" ON storage.objects;
CREATE POLICY "public_bucket_read" ON storage.objects FOR SELECT
USING (bucket_id IN ('avatars', 'product-enhanced', 'product-thumbs'));

-- B. PRIVATE STORAGE READ (owner or admin)
-- Files are stored under pattern: `<user_id>/<file_name>`
DROP POLICY IF EXISTS "private_bucket_owner_read" ON storage.objects;
CREATE POLICY "private_bucket_owner_read" ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id IN ('product-originals', 'voice-notes', 'chat-media') AND
    (
        (storage.foldername(name))[1] = auth.uid()::text OR
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    )
);

-- C. USER UPLOADS TO ALL BUCKETS (Scoped to user_id folder prefix)
DROP POLICY IF EXISTS "user_bucket_insert" ON storage.objects;
CREATE POLICY "user_bucket_insert" ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    (storage.foldername(name))[1] = auth.uid()::text AND
    bucket_id IN ('product-originals', 'product-enhanced', 'product-thumbs', 'voice-notes', 'avatars', 'chat-media')
);

-- D. USER MODIFICATIONS (Owner or admin only)
DROP POLICY IF EXISTS "user_bucket_update" ON storage.objects;
CREATE POLICY "user_bucket_update" ON storage.objects FOR UPDATE
TO authenticated
USING (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "user_bucket_delete" ON storage.objects;
CREATE POLICY "user_bucket_delete" ON storage.objects FOR DELETE
TO authenticated
USING (
    (storage.foldername(name))[1] = auth.uid()::text OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ============================================================================
-- 3. STORAGE PATH AND SIGNED URL HELPER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.format_storage_path(
    user_id UUID,
    category TEXT,
    filename TEXT
)
RETURNS TEXT AS $$
BEGIN
    RETURN user_id::text || '/' || category || '/' || gen_random_uuid()::text || '_' || filename;
END;
$$ LANGUAGE plpgsql IMMUTABLE;
