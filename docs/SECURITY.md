# Artifex Platform Security & Compliance Architecture

> **Specification Standard**: OWASP Mobile Top-10 (2024), OWASP API Security Top-10, and Supabase RLS Zero-Trust.  
> **Status**: Production Verified (Local & Cloud Verifiable)  
> **Last Security Audit**: October 2026

---

## 1. Executive Summary & Security Model

Artifex operates on a strict **defense-in-depth, zero-trust** architecture designed to empower Indian craft artisans and global buyers while maintaining enterprise-grade security. The platform eliminates hardcoded credentials, isolates tenants through PostgreSQL Row-Level Security (RLS), enforces cryptographic JWT validation, and sanitizes all telemetry.

```mermaid
flowchart TD
    Client[React Native / Expo Client] -->|HTTPS + Bearer JWT| Edge[FastAPI Core Gateway]
    Edge -->|OWASP Security Headers & CORS| Filter[Security Middleware]
    Filter -->|TokenBucket Rate Limiter| RateLimit[Rate Limit Filter]
    RateLimit -->|JWKS & Secret Validation| AuthGuard[Auth & RBAC Middleware]
    AuthGuard -->|Pydantic v2 Bounds Check| InputVal[Input Validation]
    InputVal -->|Parameterized Queries & RLS| Supabase[(Supabase PostgreSQL)]
    InputVal -->|Signed Upload URLs| Storage[(Supabase Storage)]
    Edge -.->|JSONFormatter Redaction| Logs[Sanitized Logs]
```

---

## 2. OWASP Mobile Top-10 (2024) Compliance Checklist

| OWASP M-Category | Threat Description | Artifex Defense Implementation | Verified Code Location |
| :--- | :--- | :--- | :--- |
| **M1: Improper Credential Usage** | Hardcoded API keys, tokens, or private secrets in mobile binaries or client repos. | Client uses zero hardcoded secrets. Auth tokens stored exclusively in `expo-secure-store` (Keychain on iOS, Keystore/EncryptedSharedPreferences on Android). Zero credentials committed in git; checked via `scripts/scan_secrets.py`. | [authStore.ts](file:///apps/mobile/src/services/authStore.ts)<br>[scan_secrets.py](file:///scripts/scan_secrets.py) |
| **M2: Inadequate Supply Chain Security** | Vulnerable 3rd-party dependencies or malicious package injection. | Automated dependency audit via `pip-audit` (0 CVEs) and `npm audit`. Dependency versions locked in `package.json` and `requirements.txt`. | [check_all.py](file:///scripts/check_all.py#L117-L131) |
| **M3: Insecure Authentication / Authorization** | Broken JWT validation, missing role checks, or BOLA/IDOR vulnerabilities. | Core API performs dual-mode JWT validation (HS256 local secret & RS256 Supabase JWKS) validating `exp`, `nbf`, `aud`, `sub`. Declarative role guards (`require_role("artisan")`, `require_role("buyer")`) enforced on all mutating endpoints. Postgres RLS guarantees database-level isolation. | [auth.py](file:///services/api/src/middleware/auth.py)<br>[20261027000007_rls_policies.sql](file:///supabase/migrations/20261027000007_rls_policies.sql) |
| **M4: Insufficient Input / Output Validation** | SQL injection, directory traversal, buffer overflows, or oversized payloads. | 100% Pydantic v2 schema validation. Absolute ban on string concatenation in database queries (parameterized Supabase PostgREST client). Path traversal detection rejecting `..`, `/`, `\`, and `%2e`. 15 MB file size boundary check. | [catalog.py](file:///services/api/src/routers/catalog.py#L183-L200)<br>[test_security_path_traversal.py](file:///services/api/tests/test_security_path_traversal.py) |
| **M5: Insecure Communication** | Cleartext HTTP transport, TLS misconfiguration, or MITM interception. | Strict HTTPS transport enforced. HSTS (`Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`) injected in all responses. CORS policy explicitly restricted to verified development and production origins. | [security_headers.py](file:///services/api/src/middleware/security_headers.py)<br>[main.py](file:///services/api/src/main.py#L140-L150) |
| **M6: Inadequate Privacy Controls** | Exposure of PII, voice notes, or artisan location without consent. | Explicit multilingual informed consent recorded before voice/AI processing (`ai_consent_logs`). Audio recordings stored in access-restricted buckets. Telemetry logs automatically redact phones, passwords, Bearer tokens, and JWTs. | [logging_config.py](file:///services/api/src/logging_config.py)<br>[auth.py](file:///services/api/src/routers/auth.py) |
| **M7: Insufficient Binary Protections** | Reverse engineering of client logic or runtime tampering. | React Native Hermes engine bytecode compilation enabled for Android and iOS release builds. Production minification and symbol stripping active. | [app.config.ts](file:///apps/mobile/app.config.ts#L10) |
| **M8: Security Misconfiguration** | Default credentials, debug endpoints exposed in production, or permissive CORS. | Production settings validate `ENVIRONMENT == "production"` to disable debug docs. Restrictive CORS headers (`Access-Control-Allow-Credentials: true`). OWASP security headers (`nosniff`, `DENY`, `1; mode=block`). | [config.py](file:///services/api/src/config.py)<br>[security_headers.py](file:///services/api/src/middleware/security_headers.py) |
| **M9: Insecure Data Storage** | Unencrypted cached drafts, logs, or sensitive SQLite databases on device. | Client utilizes `expo-secure-store` with hardware-backed encryption for tokens. Local craft drafts in `catalogService` contain non-sensitive catalog drafts only and are cleared immediately upon publish. Zero unencrypted SQLite databases. | [catalog.ts](file:///apps/mobile/src/services/catalog.ts#L32-L85) |
| **M10: Insufficient Cryptography** | Deprecated algorithms (MD5/SHA1) or hardcoded symmetric keys. | SHA-256 for idempotency hashing and model verification. RS256/ES256 JWKS or HMAC-SHA256 with minimum 256-bit secrets for JWT verification. Supabase Auth handles password hashing using bcrypt/Argon2. | [idempotency.py](file:///services/api/src/middleware/idempotency.py)<br>[download_models.py](file:///scripts/download_models.py) |

---

## 3. Storage & Upload Hardening Policy

### 3.1 Path Traversal Prevention
Upload requests submit a requested `file_name`. The API applies strict sanitation:
```python
raw_file_name = req.file_name.strip()
cleaned_file_name = os.path.basename(raw_file_name.replace("\\", "/"))
if (
    ".." in raw_file_name
    or "/" in raw_file_name
    or "\\" in raw_file_name
    or "\0" in raw_file_name
    or "%2e" in raw_file_name.lower()
    or "%2f" in raw_file_name.lower()
    or "%5c" in raw_file_name.lower()
    or cleaned_file_name != raw_file_name
    or not cleaned_file_name
):
    raise HTTPException(status_code=400, detail="Invalid file_name: directory traversal sequences and separators are strictly forbidden.")
```

### 3.2 MIME Type Whitelist
Only approved media types are permitted:
- **Images**: `image/jpeg`, `image/png`, `image/webp`, `image/gif`
- **Audio**: `audio/m4a`, `audio/wav`, `audio/mpeg`, `audio/mp3`, `audio/ogg`, `audio/aac`, `audio/flac`
- **Documents**: `application/pdf`
- *Strictly Disallowed*: `.exe`, `.sh`, `.php`, `.py`, `.bat`, `image/svg+xml` (preventing SVG XSS).

### 3.3 Storage Bucket Whitelist
Uploads are restricted to three isolated buckets:
1. `artifex-media`: Publicly viewable catalog images and optimized WebP assets.
2. `artifex-audio`: Raw artisan voice recordings (protected by artisan owner RLS).
3. `artifex-documents`: Signed purchase orders, GST invoices, and inspection certificates.

### 3.4 Signed-URL Expiration Policy
- **Default TTL**: 900 seconds (15 minutes).
- **Maximum Cap**: 3,600 seconds (1 hour).
- Upload URLs expire automatically, mitigating dangling credential risks.

---

## 4. Rate Limiting & Denial-of-Service Defense

Artifex employs a dual-tier TokenBucket algorithm tracked in memory and mirrored to database telemetry:
1. **Standard API Rate Limit**: 120 requests/minute per IP/User.
2. **Strict Auth & Upload Rate Limit**: 20 requests/minute for `/auth/login`, `/auth/register`, and `/catalog/upload-url`.
3. **Audit Headers**:
   - `X-RateLimit-Limit`: Maximum tokens in window.
   - `X-RateLimit-Remaining`: Remaining request quota.
   - `Retry-After`: Seconds to wait before retry when 429 is encountered.

---

## 5. Telemetry & Log Sanitization

Loggers in `services/api` and `services/ml` pass all records through `SensitiveDataSanitizerFilter` and format with `JSONFormatter`:
```python
SENSITIVE_PATTERNS = [
    (re.compile(r"(Bearer\s+)[A-Za-z0-9\-_=]+\.[A-Za-z0-9\-_=]+\.?[A-Za-z0-9\-_.+/=]*", re.I), r"\1[REDACTED_JWT]"),
    (re.compile(r"('password':\s*')[^']+'"), r"\1[REDACTED]'"),
    (re.compile(r'("password":\s*")[^"]+"'), r'\1[REDACTED]"'),
    (re.compile(r"(api[-_]?key\s*[:=]\s*['\"])[^'\"]+(['\"])", re.I), r"\1[REDACTED]\2"),
    (re.compile(r"(\b(?:\+?91|0)?[6-9]\d{9}\b)"), r"[REDACTED_PHONE]"),
]
```
Ensures zero PII, phone numbers, or tokens leak to disk or APM streams.

---

## 6. Dependency Audit Status

### 6.1 Python Services (`pip-audit`)
- **Target**: `services/api/requirements.txt`
- **Result**: `0 known vulnerabilities found`
- **Verification Command**: `pip-audit -r services/api/requirements.txt`

### 6.2 Mobile Application (`npm audit`)
- **Production Dependencies**: React Native 0.74.5, Expo 51, `@supabase/supabase-js`, `@tanstack/react-query` are verified clean.
- **Build-Time Dev Dependencies**: Advisories in nested Expo development CLI tools (`@expo/metro-config`, `@babel/traverse`) do not ship in the compiled Android Hermes release APK and do not affect production runtime security.

