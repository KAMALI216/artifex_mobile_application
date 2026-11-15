-- Migration: 20261027000002_core_tables.sql
-- Description: Core tables: Profiles, Categories, Products, Media, Cost Sheets, and Pricing
-- Re-runnable: Yes

-- ============================================================================
-- 1. PROFILES & PERSONAS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role user_role NOT NULL DEFAULT 'artisan',
    full_name TEXT NOT NULL,
    phone TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'hi',
    avatar_url TEXT,
    state TEXT,
    district TEXT,
    pincode TEXT,
    onboarding_done BOOLEAN NOT NULL DEFAULT FALSE,
    consent_ai_at TIMESTAMPTZ,
    analytics_opt_out BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Artisan Profiles
CREATE TABLE IF NOT EXISTS public.artisan_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
    craft_type TEXT,
    craft_cluster TEXT,
    years_experience INTEGER NOT NULL DEFAULT 0 CHECK (years_experience >= 0),
    bio JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    story_audio_path TEXT,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0.00 CHECK (rating_avg >= 0.00 AND rating_avg <= 5.00),
    rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_artisan_profiles_updated_at
BEFORE UPDATE ON public.artisan_profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Buyer Profiles
CREATE TABLE IF NOT EXISTS public.buyer_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
    business_name TEXT,
    buyer_type buyer_type NOT NULL DEFAULT 'individual',
    gst_number TEXT,
    city TEXT,
    interests TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    monthly_volume_band TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_buyer_profiles_updated_at
BEFORE UPDATE ON public.buyer_profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 2. CATEGORIES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    icon TEXT,
    typical_materials TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON public.categories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Backward compatibility view for legacy endpoints
CREATE OR REPLACE VIEW public.craft_categories AS 
SELECT 
    id, 
    slug, 
    COALESCE(name->>'en', slug) AS name_en, 
    COALESCE(name->>'hi', name->>'en', slug) AS name_hi, 
    icon AS icon_name,
    parent_id,
    typical_materials,
    created_at, 
    updated_at 
FROM public.categories;

-- ============================================================================
-- 3. PRODUCTS & MEDIA
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.categories(id),
    status product_status NOT NULL DEFAULT 'draft',
    title JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    description JSONB NOT NULL DEFAULT '{"en": ""}'::jsonb,
    craft_story JSONB DEFAULT '{"en": ""}'::jsonb,
    tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    attributes JSONB NOT NULL DEFAULT '{"material": "", "size": "", "weight_g": 0, "colour": "", "technique": "", "use": ""}'::jsonb,
    price_inr NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (price_inr >= 0),
    moq INTEGER NOT NULL DEFAULT 1 CHECK (moq >= 1),
    stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    lead_time_days INTEGER NOT NULL DEFAULT 7 CHECK (lead_time_days >= 0),
    source_language TEXT NOT NULL DEFAULT 'hi',
    ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
    ai_confidence NUMERIC(4,3) CHECK (ai_confidence >= 0 AND ai_confidence <= 1.0),
    embedding vector(512),
    search_tsv TSVECTOR,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Product Images
CREATE TABLE IF NOT EXISTS public.product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    original_path TEXT NOT NULL,
    enhanced_path TEXT,
    thumb_path TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    enhancement_meta JSONB NOT NULL DEFAULT '{"steps": [], "psnr": null, "ssim": null, "delta_e": null, "clip_sim": null, "guardrail_passed": null, "model_versions": {}}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_product_images_updated_at
BEFORE UPDATE ON public.product_images
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Voice Notes
CREATE TABLE IF NOT EXISTS public.voice_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    artisan_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    audio_path TEXT NOT NULL,
    duration_s NUMERIC(6,2) CHECK (duration_s >= 0),
    detected_language TEXT,
    transcript TEXT,
    asr_confidence NUMERIC(4,3) CHECK (asr_confidence >= 0 AND asr_confidence <= 1.0),
    asr_model TEXT,
    translations JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_voice_notes_updated_at
BEFORE UPDATE ON public.voice_notes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. COST SHEETS & PRICING
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cost_sheets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    materials JSONB[] NOT NULL DEFAULT ARRAY[]::JSONB[], -- each: {name, qty, unit, unit_cost}
    material_cost NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (material_cost >= 0),
    labour_hours NUMERIC(6,2) NOT NULL DEFAULT 0.00 CHECK (labour_hours >= 0),
    labour_rate_hr NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (labour_rate_hr >= 0),
    skill_level INTEGER CHECK (skill_level BETWEEN 1 AND 5),
    packaging_cost NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (packaging_cost >= 0),
    delivery_cost NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (delivery_cost >= 0),
    desired_margin_pct NUMERIC(5,2) NOT NULL DEFAULT 20.00 CHECK (desired_margin_pct >= 0 AND desired_margin_pct <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_cost_sheets_updated_at
BEFORE UPDATE ON public.cost_sheets
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Price Suggestions
CREATE TABLE IF NOT EXISTS public.price_suggestions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    cost_sheet_id UUID REFERENCES public.cost_sheets(id) ON DELETE SET NULL,
    suggested_price NUMERIC(12,2) NOT NULL CHECK (suggested_price >= 0),
    price_low NUMERIC(12,2) CHECK (price_low >= 0),
    price_high NUMERIC(12,2) CHECK (price_high >= 0),
    breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    market_comparables JSONB NOT NULL DEFAULT '[]'::jsonb,
    explanation JSONB NOT NULL DEFAULT '{}'::jsonb,
    model_version TEXT,
    accepted BOOLEAN NOT NULL DEFAULT FALSE,
    final_price NUMERIC(12,2) CHECK (final_price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_price_suggestions_updated_at
BEFORE UPDATE ON public.price_suggestions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Market Prices
CREATE TABLE IF NOT EXISTS public.market_prices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id),
    material TEXT NOT NULL,
    region TEXT NOT NULL,
    price_inr NUMERIC(12,2) NOT NULL CHECK (price_inr >= 0),
    unit TEXT NOT NULL,
    source TEXT NOT NULL,
    source_url TEXT,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_market_prices_updated_at
BEFORE UPDATE ON public.market_prices
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
