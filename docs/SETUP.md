# Artifex Native Setup Guide (Windows, Linux, macOS)

A complete, production-grade guide to setting up the **Artifex** platform natively in under **20 minutes** without Docker or containers.

---

## 1. Prerequisites (< 5 Minutes)

Ensure the following runtimes and tools are installed on your host system:

| Component | Minimum Version | Installation / Verification Command |
| :--- | :--- | :--- |
| **Node.js** | `v18.x` or `v20.x` LTS | `node -v` && `npm -v` |
| **Python** | `3.11.x` or `3.12.x` | `python --version` (or `py -3.12 --version`) |
| **Git** | `2.x+` | `git --version` |
| **Android Studio** | Hedgehog / Iguana / Jellyfish | Required for Android SDK 34, Android Emulator, and APK builds |
| **Java JDK** | OpenJDK 17 LTS | `javac -version` (bundled with Android Studio or standalone) |

### Environment Variables Setup
Ensure your system PATH contains:
- **Android SDK**:
  - Windows: `%LOCALAPPDATA%\Android\Sdk\platform-tools`
  - Linux/macOS: `$HOME/Android/Sdk/platform-tools`
- **Java**:
  - `JAVA_HOME` pointing to JDK 17 (e.g. `C:\Program Files\Android\Android Studio\jbr` on Windows).

---

## 2. Repository & Workspace Initialization (< 3 Minutes)

Clone the repository and enter the workspace root:

```bash
git clone https://github.com/artifex-org/artifex.git
cd artifex
```

### Install Python Dependencies
```bash
# Services Core API
python -m pip install -r services/api/requirements.txt

# Services ML & Modeling
python -m pip install -r services/ml/requirements.txt
```

### Install Mobile App Dependencies
```bash
cd apps/mobile
npm install
cd ../..
```

---

## 3. Supabase Project Setup (< 4 Minutes)

Artifex utilizes Supabase PostgreSQL, Storage, and Row-Level Security (RLS). You can use either a free cloud project at [supabase.com](https://supabase.com) or the native Supabase CLI.

### Option A: Hosted Supabase Project (Recommended)
1. Go to [database.new](https://database.new) and create a project named **Artifex**.
2. Note down your project credentials from **Project Settings > API**:
   - `Project URL` (e.g., `https://xyzproject.supabase.co`)
   - `anon public key`
   - `service_role secret key`
   - `JWT Secret`
3. Retrieve your direct PostgreSQL connection string from **Database Settings**:
   - `postgresql://postgres:[YOUR-PASSWORD]@db.xyzproject.supabase.co:5432/postgres`

### Option B: Local Supabase CLI
```bash
# Initialize and start native local Supabase stack
npx supabase init
npx supabase start
```

### Applying Migrations & Storage Buckets
Apply all 10 SQL migrations sequentially (or execute `supabase/migrations/*.sql` in the Supabase SQL Editor):
```bash
# Using Supabase CLI:
npx supabase migration up
```
The migration files automatically create:
- All core tables (`profiles`, `craft_categories`, `products`, `product_images`, `cost_sheets`, `price_suggestions`, `rfqs`, `orders`, `ai_jobs`, `rate_limits`, `idempotency_keys`).
- Real-time notification triggers and state machine checks.
- Storage buckets (`artifex-media`, `artifex-audio`, `artifex-documents`) with strict RLS storage policies.

---

## 4. Environment Configuration (.env Files) (< 2 Minutes)

Copy each `.env.example` to `.env` in their respective directories:

### 4.1 Services Core API (`services/api/.env`)
```bash
# Mandatory Database & Auth
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_JWT_SECRET=your-supabase-jwt-secret-minimum-32-chars
DATABASE_URL=postgresql://postgres:password@db.your-project.supabase.co:5432/postgres

# API Server Settings
API_HOST=0.0.0.0
API_PORT=8000
ENVIRONMENT=development
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:8081,http://127.0.0.1:8081,http://10.0.2.2:8000
ML_SERVICE_URL=http://localhost:8001

# Observability (Optional)
SENTRY_DSN=
POSTHOG_API_KEY=
```

### 4.2 Services ML Pipeline (`services/ml/.env`)
```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ML_HOST=0.0.0.0
ML_PORT=8001
MODEL_CACHE_DIR=~/.cache/artifex/models
HF_TOKEN=
```

### 4.3 Mobile Client (`apps/mobile/.env`)
```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# For Android Emulator use: http://10.0.2.2:8000/api/v1
# For Physical Phone over Wi-Fi use: http://<YOUR-LAN-IP>:8000/api/v1
EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8000/api/v1
EXPO_PUBLIC_POSTHOG_KEY=
EXPO_PUBLIC_SENTRY_DSN=
```

---

## 5. Model Weights & Demo Data Seeding (< 3 Minutes)

### 5.1 Download AI Model Weights
Downloads CPU-quantized and FP32 weights for Zero-DCE++, CLIP, IndicConformer, IndicTrans2, and XGBoost:
```bash
python scripts/download_models.py
```

### 5.2 Seed Realistic Indian Handicraft Demo Data
Populates the database with 5 verified Indian artisans (including Tamil potter Murugan Velar) and 5 B2B buyers (including Delhi retailer Arjun Mehta):
```bash
python scripts/seed_demo.py --demo
```

---

## 6. Running the Development Suite (< 1 Minute)

Run the cross-platform development orchestrator:
```bash
python scripts/dev.py
```
This automatically:
1. Detects your host machine's Wi-Fi IPv4 address (e.g. `192.168.1.45`).
2. Boots **Core API** on `http://0.0.0.0:8000` with hot-reload.
3. Boots **ML Service** on `http://0.0.0.0:8001`.
4. Boots **ML In-Process Worker** polling `ai_jobs`.
5. Starts **Expo Metro Bundler** on `http://0.0.0.0:8081`.

---

## 7. Connecting Mobile Devices & Building Android Release

### 7.1 Testing in Android Studio Emulator
1. Launch Android Studio > **Virtual Device Manager**.
2. Start any Pixel / Android 11+ AVD.
3. In `apps/mobile/.env`, set:
   ```bash
   EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8000/api/v1
   ```
4. Press `a` in the terminal running `scripts/dev.py` to open the app on the emulator.

### 7.2 Testing on a Physical Phone Over Local Wi-Fi
1. Connect your Android or iOS phone to the **same Wi-Fi network** as your development PC.
2. `scripts/dev.py` prints your exact LAN URL, for example: `http://192.168.1.45:8000`.
3. In `apps/mobile/.env`, update:
   ```bash
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.45:8000/api/v1
   ```
4. Install **Expo Go** from Google Play Store or Apple App Store.
5. Scan the QR code displayed in the Expo Metro console.

### 7.3 Generating a Local Android Release APK
To create a standalone release build natively on your machine:
```bash
cd apps/mobile

# 1. Generate native android folder
npx expo prebuild --platform android

# 2. Build release APK locally
cd android
./gradlew assembleRelease

# 3. Locate generated APK:
# android/app/build/outputs/apk/release/app-release.apk
```

#### Keystore Signing Instructions (Production)
Generate a private release keystore:
```bash
keytool -genkey -v -keystore artifex-release.keystore -alias artifex-key-alias -keyalg RSA -keysize 2048 -validity 10000
```
Add signing credentials to `android/gradle.properties`:
```properties
MYAPP_UPLOAD_STORE_FILE=artifex-release.keystore
MYAPP_UPLOAD_KEY_ALIAS=artifex-key-alias
MYAPP_UPLOAD_STORE_PASSWORD=*****
MYAPP_UPLOAD_KEY_PASSWORD=*****
```

---

## 8. Final Handover Environment Variables Checklist

Ensure each key has been populated before production promotion:

| Variable | Location | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `SUPABASE_URL` | API & ML `.env` | **Yes** | Project endpoint URL |
| `SUPABASE_ANON_KEY` | Mobile `.env` | **Yes** | Public client anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | API & ML `.env` | **Yes** | Elevated database & storage key |
| `SUPABASE_JWT_SECRET` | API `.env` | **Yes** | Validates client auth tokens (HS256) |
| `DATABASE_URL` | API `.env` | **Yes** | Direct PostgreSQL connection pool |
| `EXPO_PUBLIC_API_BASE_URL` | Mobile `.env` | **Yes** | Backend URL (`10.0.2.2` or LAN IP) |
| `HF_TOKEN` | ML `.env` | Optional | HuggingFace access token for model download |
| `MODEL_CACHE_DIR` | ML `.env` | Optional | Custom model storage directory |
| `SENTRY_DSN` | API & Mobile `.env` | Optional | Error and crash reporting |
| `POSTHOG_API_KEY` | API & Mobile `.env` | Optional | Product analytics and telemetry |
| `RAZORPAY_KEY_ID` | API `.env` | Optional | B2B payment gateway integration |
| `RAZORPAY_KEY_SECRET` | API `.env` | Optional | B2B payment gateway secret |
| `DELHIVERY_API_KEY` | API `.env` | Optional | Logistics & shipment label generation |

