# Artifex Operational Runbook

Production operations, incident triage, and maintenance guide for Artifex services.

---

## 1. Worker Lifecycle Management

Artifex utilizes an atomic, Postgres-backed queue (`ai_jobs`) with row locking (`FOR UPDATE SKIP LOCKED`). No Redis or Celery dependencies are required.

### 1.1 Starting and Restarting the Worker
The background worker executes as a Python service:

```bash
# From workspace root
cd services/ml
python -m src.worker
```

#### Running as a Persistent Systemd Service (Linux)
Create `/etc/systemd/system/artifex-worker.service`:
```ini
[Unit]
Description=Artifex ML Background Worker
After=network.target

[Service]
Type=simple
User=artifex
WorkingDirectory=/opt/artifex/services/ml
EnvironmentFile=/opt/artifex/services/ml/.env
ExecStart=/opt/artifex/.venv/bin/python -m src.worker
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```
Commands to manage the service:
```bash
sudo systemctl daemon-reload
sudo systemctl start artifex-worker
sudo systemctl restart artifex-worker
sudo systemctl status artifex-worker
```

---

## 2. Inspecting and Clearing Stuck AI Jobs

If a worker crashes while processing an image enhancement or ASR job, the job may remain marked as `running` or `processing`.

### 2.1 Identifying Stuck Jobs
Execute in Supabase SQL Editor:
```sql
-- Find jobs locked for more than 10 minutes
SELECT id, type, user_id, status, attempts, locked_at, locked_by, created_at
FROM public.ai_jobs
WHERE status = 'running'
  AND locked_at < NOW() - INTERVAL '10 minutes';
```

### 2.2 Unlocking Stuck Jobs for Worker Re-claim
To release locks and allow active workers to pick them up again:
```sql
-- Reset stuck running jobs back to queued state
UPDATE public.ai_jobs
SET status = 'queued',
    locked_at = NULL,
    locked_by = NULL,
    updated_at = NOW()
WHERE status = 'running'
  AND locked_at < NOW() - INTERVAL '10 minutes';
```

### 2.3 Handling Permanently Failed Jobs
To fail jobs that exceeded max retry attempts (`attempts >= 3`):
```sql
UPDATE public.ai_jobs
SET status = 'failed',
    error = 'Exceeded maximum retry attempts during execution',
    locked_at = NULL,
    locked_by = NULL,
    updated_at = NOW()
WHERE attempts >= max_attempts
  AND status != 'succeeded';
```

---

## 3. Secret and Key Rotation Procedures

### 3.1 Supabase JWT Secret Rotation
1. Generate a new high-entropy 64-character secret:
   ```bash
   python -c "import secrets; print(secrets.token_hex(32))"
   ```
2. In Supabase Dashboard: Go to **Project Settings > API > JWT Settings**, update the **JWT Secret**.
3. Update `services/api/.env`:
   ```bash
   SUPABASE_JWT_SECRET=new-generated-secret-value
   ```
4. Restart the API service:
   ```bash
   # API will immediately begin validating tokens with the new secret
   python scripts/dev.py
   ```

### 3.2 Service Role Key Rotation
1. In Supabase Dashboard: Navigate to **API > Service Role Key > Generate New Key**.
2. Update `services/api/.env` and `services/ml/.env`:
   ```bash
   SUPABASE_SERVICE_ROLE_KEY=new-service-role-key
   ```
3. Restart both API and ML services.

### 3.3 Shipping Carrier Webhook Secret Rotation
1. Generate new webhook signature secret.
2. In Delhivery / Shiprocket partner portal, update the webhook signing secret.
3. Update `services/api/.env`:
   ```bash
   SHIPPING_WEBHOOK_SECRET=new-carrier-webhook-secret
   ```

---

## 4. Refreshing Materialized Views & Search Indices

Artifex caches high-throughput catalog aggregations and analytics funnels in PostgreSQL views and HNSW vector indices.

### 4.1 Manual Analytics Views Refresh
Execute in Supabase SQL editor:
```sql
-- Refresh analytics cohorts and activation funnels
SELECT refresh_analytics_views();

-- Or refresh individual views directly
REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_artisan_activation_funnel;
REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_buyer_conversion_funnel;
REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_daily_order_metrics;
```

### 4.2 Rebuilding HNSW CLIP Vector Embeddings Index
If search recall degrades or after bulk seeding > 10,000 products:
```sql
-- Rebuild pgvector HNSW cosine index for sub-50ms visual & text search
REINDEX INDEX CONCURRENTLY idx_products_embedding_hnsw;
```

---

## 5. Circuit Breaker & Incident Triage

### 5.1 External Translation API Outage
If third-party translation APIs (AI4Bharat / Google Cloud Translation) experience downtime:
- The internal **Circuit Breaker** automatically trips to `OPEN` after 3 consecutive failures.
- Artifex automatically falls back to curated offline Indic craft dictionaries and glossary mappings without dropping chat messages.
- The circuit enters `HALF_OPEN` after 15 seconds to probe downstream health.

### 5.2 Rate Limit 429 Alerts
If legitimate wholesale buyers report HTTP 429 Too Many Requests:
1. Check `services/api/.env`:
   ```bash
   # Increase default throughput from 120 to 240 requests/min
   RATE_LIMIT_PER_MINUTE=240
   ```
2. Restart API service.

### 5.3 Low-Memory Storage Cleanup on Mobile
If an artisan device reports storage exhaustion:
1. In `apps/mobile`: Cached thumbnails are managed with an LRU cache capped at 150 MB.
2. Draft images in `SecureStore` are purged immediately upon confirmed cloud sync.

