# Supabase Setup Guide: Artifex Local & Hosted Configuration

This guide provides step-by-step instructions to create, configure, and migrate a hosted Supabase project (or local Supabase instance) for Artifex.

---

## 1. Create a Hosted Supabase Project

1. Navigate to [Supabase Cloud](https://app.supabase.com/) and sign in with your GitHub or organization account.
2. Click **New Project** and select your organization.
3. Configure project details:
   - **Name**: `artifex-production` (or `artifex-dev`)
   - **Database Password**: Generate a secure, 32-character password. Store this securely in your password manager.
   - **Region**: Choose the region closest to Indian artisan clusters and buyers (e.g., `ap-south-1` Mumbai).
   - **Pricing Plan**: Free tier or Pro tier (both support all necessary extensions).
4. Click **Create new project** and wait 1–2 minutes for provisioning.

---

## 2. Enable Required PostgreSQL Extensions

Artifex relies on 4 core PostgreSQL extensions for multimodal search, scheduled rollups, and fuzzy search:

1. In the Supabase Dashboard left navigation bar, open **Database** -> **Extensions**.
2. Search and toggle **ON** each of the following:
   - **`vector`** (`pgvector`): Stores and indexes 512-dimensional CLIP multimodal craft embeddings for visual and semantic search.
   - **`pg_cron`**: Runs scheduled background rollups for artisan demand insights and periodic health checks.
   - **`pg_trgm`**: Trigram matching for Indic craft name search and spelling error tolerance.
   - **`unaccent`**: Diacritic-insensitive string comparisons.

> *Alternatively*, you can enable these directly via the SQL Editor using:
> ```sql
> CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
> CREATE EXTENSION IF NOT EXISTS "pgcrypto";
> CREATE EXTENSION IF NOT EXISTS "vector";
> CREATE EXTENSION IF NOT EXISTS "pg_trgm";
> CREATE EXTENSION IF NOT EXISTS "unaccent";
> ```

---

## 3. Retrieve API Keys & Connection Strings

Navigate to **Project Settings** -> **API** in the Supabase Dashboard:

1. **Project URL**:
   - Label: `Project URL`
   - Example format: `https://abcdefghijklm.supabase.co`
2. **Anon Public Key**:
   - Label: `anon` `public`
   - Used by the mobile app for unauthenticated or artisan client requests.
3. **Service Role Secret**:
   - Label: `service_role` `secret` (Click "Reveal")
   - Used by `services/api` and `services/ml` for background worker tasks and administrative operations that bypass Row Level Security.
4. **JWT Secret**:
   - Label: `JWT Secret`
   - Used by `services/api` to verify incoming user Bearer tokens locally without making round-trip network calls to Supabase.
5. **Database Connection String**:
   - Go to **Project Settings** -> **Database**.
   - Under **Connection string**, select **URI**.
   - Select **Mode: Session** (Port 5432) or **Transaction** (Port 6543).
   - Example: `postgresql://postgres.[REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres`

---

## 4. Configure Local `.env` Files

> [!IMPORTANT]
> All `.env.example` files in the repository must remain **100% EMPTY**. Never commit credentials or secrets to git.

Copy the `.env.example` files to active `.env` files in your local workspace:

### 4.1 Mobile Application (`apps/mobile/.env`)
```bash
cp apps/mobile/.env.example apps/mobile/.env
```
Fill in the values:
```env
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000
EXPO_PUBLIC_POSTHOG_KEY=
EXPO_PUBLIC_POSTHOG_HOST=https://app.posthog.com
EXPO_PUBLIC_SENTRY_DSN=
```
*(For physical devices, change `EXPO_PUBLIC_API_BASE_URL` to `http://<YOUR_LAN_IP>:8000`)*

### 4.2 Core API Service (`services/api/.env`)
```bash
cp services/api/.env.example services/api/.env
```
Fill in the values:
```env
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
SUPABASE_JWT_SECRET=your-32-char-jwt-secret
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
ML_SERVICE_URL=http://localhost:8001
ALLOWED_ORIGINS=*
SENTRY_DSN=
POSTHOG_API_KEY=
POSTHOG_HOST=
EXPO_ACCESS_TOKEN=
PAYMENT_PROVIDER_KEY_ID=
PAYMENT_PROVIDER_KEY_SECRET=
ONDC_ENABLED=false
ONDC_SUBSCRIBER_ID=
ONDC_SIGNING_KEY=
```

### 4.3 ML Service (`services/ml/.env`)
```bash
cp services/ml/.env.example services/ml/.env
```
Fill in the values:
```env
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
LLM_PROVIDER=ollama
LLM_API_KEY=
LLM_MODEL=llama3
OLLAMA_BASE_URL=http://localhost:11434
HF_TOKEN=
MLFLOW_TRACKING_URI=./mlruns
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_HOST=
MODEL_CACHE_DIR=
DEVICE=cpu
```

---

## 5. Applying Database Migrations

All schema definitions, tables, vector indices, RLS policies, and triggers are located in:
`supabase/migrations/`

The migrations are sequentially numbered:
1. `20261026000001_core_extensions.sql` - `vector`, `uuid-ossp`, `pg_trgm`, `pgcrypto`
2. `20261026000002_profiles_and_auth.sql` - Artisans, buyers, cooperatives, RLS
3. `20261026000003_craft_categories.sql` - GI craft taxonomy, Fair Wage indices
4. `20261026000004_products_and_media.sql` - Products, drafts, 512-dim vectors, HNSW index
5. `20261026000005_audio_and_speech.sql` - Audio recordings, Indic transcripts
6. `20261026000006_ai_jobs_queue.sql` - PostgreSQL SKIP LOCKED worker queue
7. `20261026000007_pricing_recommendations.sql` - XGBoost/SHAP price decompositions
8. `20261026000008_rfq_and_orders.sql` - B2B RFQs, escrow milestones, tracking
9. `20261026000009_consent_and_telemetry.sql` - Explicit AI consent logs
10. `20261026000010_materialized_views_and_functions.sql` - Demand rollups, search functions

### Option A: Via Supabase SQL Editor (Recommended for Quick Setup)
1. In Supabase Dashboard, open **SQL Editor**.
2. Click **New Query**.
3. Open each migration file from `supabase/migrations/` in sequence (1 through 10), paste its SQL into the editor, and click **Run**.
4. Once all 10 migrations complete, paste the contents of `supabase/seed.sql` to populate authentic Indian GI craft categories (Madhubani, Channapatna, Kanchipuram, Dhokra, etc.) and sample test data.

### Option B: Via `psql` Command Line
If you have `psql` installed locally, run:
```bash
# Set your hosted database URI
DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"

# Apply all migrations sequentially
for file in supabase/migrations/*.sql; do
    echo "Applying $file..."
    psql "$DATABASE_URL" -f "$file"
done

# Seed initial craft taxonomy and sample test data
psql "$DATABASE_URL" -f supabase/seed.sql
```

---

## 6. Create Supabase Storage Buckets

In the Supabase Dashboard, go to **Storage** -> **Create new bucket**:
1. Bucket name: **`artifex-media`**
   - Public: Disabled (Strict private access via signed URLs)
   - File size limit: 25 MB
   - Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`
2. Bucket name: **`artifex-audio`**
   - Public: Disabled
   - File size limit: 50 MB
   - Allowed MIME types: `audio/m4a`, `audio/aac`, `audio/wav`, `audio/mpeg`

---

## 7. Verify Schema and Policies

To verify that all tables, RLS policies, and vector columns are installed correctly, run the validation assertion suite:
```bash
psql "$DATABASE_URL" -f supabase/tests/schema_validation_test.sql
```
Expected output:
```
Schema validation passed: All tables, vector columns, and RLS policies are active.
```
