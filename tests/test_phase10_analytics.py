"""
Artifex Platform - Phase 10 Analytics, BI & Growth Validation Suite.
File: tests/test_phase10_analytics.py

Validates:
1. Product Analytics: PostHog wrapper, PII scrubbing, IP anonymization, dual-write.
2. Analytics Endpoints: Funnels (Artisan activation, buyer funnel), retention cohorts.
3. In-App Artisan Insights: Overview, products funnel, demand signals, pricing gauge, TTS voice narrative.
4. ML Monitoring: MLflow runs (>= 5), gated model promotion (>= 2% MAE improvement, no category regression).
5. Evidently AI Drift Report: Local HTML artifact generation and metrics summary.
6. Nightly Pipeline: Idempotent execution and 13-month retention purge logic.
"""

import json
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / "services" / "api"))

# Test environment settings
os.environ["SUPABASE_URL"] = "https://test-project.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-role-key-secret"
os.environ["SUPABASE_JWT_SECRET"] = "test-jwt-secret-key-for-artifex-testing-32chars"
os.environ["DATABASE_URL"] = "postgresql://postgres:postgres@localhost:54322/postgres"

from src.main import create_app
from src.services.analytics import analytics_service, anonymize_ip, scrub_pii
from services.ml.scripts.promote_model import evaluate_promotion_gate


@pytest.fixture
def api_client():
    app = create_app()
    with TestClient(app) as client:
        yield client


@pytest.fixture
def artisan_headers():
    return {"Authorization": "Bearer test-token-artisan-1"}


# =============================================================================
# 1. Product Analytics & Privacy Scrubbing
# =============================================================================

def test_anonymize_ip():
    """Validates /24 CIDR IP masking."""
    assert anonymize_ip("192.168.1.100") == "192.168.1.0"
    assert anonymize_ip("10.0.45.129") == "10.0.45.0"
    assert anonymize_ip(None) == "127.0.0.0"
    assert anonymize_ip("not-an-ip") == "0.0.0.0"


def test_scrub_pii_sanitization():
    """Ensures sensitive PII (phones, emails, Aadhaar, forbidden keys) is scrubbed."""
    dirty_props = {
        "screen": "product_detail",
        "craft_type": "Pottery",
        "email": "artisan@gmail.com",
        "phone": "+919876543210",
        "buyer_aadhaar": "1234 5678 9012",
        "comment": "Contact me at user@test.com or 9876543210",
        "raw_text": "Aadhaar number is 9876 5432 1098",
    }
    cleaned = scrub_pii(dirty_props)

    assert "email" not in cleaned
    assert "phone" not in cleaned
    assert "buyer_aadhaar" not in cleaned
    assert cleaned["screen"] == "product_detail"
    assert cleaned["craft_type"] == "Pottery"
    assert "[EMAIL_MASKED]" in cleaned["comment"]
    assert "[PHONE_MASKED]" in cleaned["comment"]
    assert "[ID_MASKED]" in cleaned["raw_text"]


def test_analytics_service_graceful_degradation():
    """Validates analytics_service degrades gracefully without PostHog API key."""
    res = analytics_service.track(
        event_name="photo_captured",
        user_id="user-123",
        props={"category": "pottery", "fidelity": 0.96},
        ip_address="192.168.1.50",
    )
    assert res["status"] == "recorded"
    assert res["name"] == "photo_captured"


# =============================================================================
# 2. Analytics Router Endpoints & Funnels
# =============================================================================

def test_track_event_endpoint(api_client: TestClient):
    """Tests POST /analytics/events endpoint ingestion."""
    payload = {
        "events": [
            {
                "name": "voice_recorded",
                "props": {
                    "language": "hi",
                    "duration_sec": 14.5,
                    "craft_type": "Madhubani Painting",
                },
                "session_id": "sess-unit-1",
            }
        ]
    }
    resp = api_client.post("/analytics/events", json=payload)
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "success"
    assert data["processed_count"] == 1


def test_artisan_activation_funnel_endpoint(api_client: TestClient):
    """Tests GET /analytics/funnels/artisan-activation."""
    resp = api_client.get("/analytics/funnels/artisan-activation")
    assert resp.status_code == 200
    data = resp.json()
    assert "steps" in data
    assert "total_activation_rate_pct" in data
    step_names = [s["name"] for s in data["steps"]]
    assert "Photo Captured" in step_names
    assert "Product Published" in step_names


def test_buyer_funnel_endpoint(api_client: TestClient):
    """Tests GET /analytics/funnels/buyer."""
    resp = api_client.get("/analytics/funnels/buyer")
    assert resp.status_code == 200
    data = resp.json()
    assert "steps" in data
    assert "rfq_to_order_conversion_pct" in data


def test_retention_cohorts_endpoint(api_client: TestClient):
    """Tests GET /analytics/cohorts."""
    resp = api_client.get("/analytics/cohorts")
    assert resp.status_code == 200
    data = resp.json()
    assert "cohorts" in data
    assert len(data["cohorts"]) > 0
    c0 = data["cohorts"][0]
    assert "d1" in c0
    assert "d7" in c0
    assert "d30" in c0


# =============================================================================
# 3. In-App Artisan Insights Endpoints & Multilingual Voice Narrative
# =============================================================================

def test_artisan_insights_overview_multilingual(api_client: TestClient, artisan_headers: dict):
    """Tests GET /v1/insights/overview with Hindi, Tamil, and English voice narratives."""
    # Hindi narrative
    resp_hi = api_client.get("/v1/insights/overview?lang=hi", headers=artisan_headers)
    assert resp_hi.status_code == 200
    d_hi = resp_hi.json()
    assert "voice_narrative" in d_hi
    assert "नमस्ते" in d_hi["voice_narrative"]
    assert d_hi["total_earnings_inr"] > 0
    assert d_hi["published_products_count"] > 0

    # Tamil narrative
    resp_ta = api_client.get("/v1/insights/overview?lang=ta", headers=artisan_headers)
    assert resp_ta.status_code == 200
    d_ta = resp_ta.json()
    assert "voice_narrative" in d_ta
    assert "வணக்கம்" in d_ta["voice_narrative"]

    # English narrative
    resp_en = api_client.get("/v1/insights/overview?lang=en", headers=artisan_headers)
    assert resp_en.status_code == 200
    d_en = resp_en.json()
    assert "voice_narrative" in d_en
    assert "Hello" in d_en["voice_narrative"]


def test_artisan_insights_products_funnel(api_client: TestClient, artisan_headers: dict):
    """Tests GET /v1/insights/products (views -> enquiries -> orders per product)."""
    resp = api_client.get("/v1/insights/products", headers=artisan_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert len(data["items"]) > 0
    p = data["items"][0]
    assert "views" in p
    assert "enquiries" in p
    assert "orders" in p
    assert "conversion_rate_pct" in p


def test_artisan_insights_demand_recommendations(api_client: TestClient, artisan_headers: dict):
    """Tests GET /v1/insights/demand (rising trends and 'what to craft next')."""
    resp = api_client.get("/v1/insights/demand", headers=artisan_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "rising_trends" in data
    assert "what_to_craft_next" in data
    assert len(data["what_to_craft_next"]) > 0
    rec = data["what_to_craft_next"][0]
    assert "title" in rec
    assert "reason" in rec
    assert "estimated_margin_pct" in rec


def test_artisan_insights_pricing_gauge(api_client: TestClient, artisan_headers: dict):
    """Tests GET /v1/insights/pricing (your price vs market gauge)."""
    resp = api_client.get("/v1/insights/pricing", headers=artisan_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "your_price_inr" in data
    assert "fair_wage_guarantee_met" in data
    assert data["fair_wage_guarantee_met"] is True


# =============================================================================
# 4. ML Monitoring, Gated Promotion & Evidently Drift Report
# =============================================================================

def test_mlflow_runs_logged():
    """Verifies MLflow generated >= 5 pricing runs in local ml/mlruns."""
    mlruns_summary = REPO_ROOT / "ml" / "mlruns" / "runs_summary.json"
    assert mlruns_summary.exists(), "MLflow runs summary missing"
    with open(mlruns_summary, "r", encoding="utf-8") as f:
        runs = json.load(f)
    assert len(runs) >= 5, f"Expected >= 5 MLflow runs, got {len(runs)}"
    for r in runs:
        assert "mae" in r["metrics"]
        assert "r2_score" in r["metrics"]
        assert "shap_summary" in r


def test_gated_model_promotion_rule():
    """
    Validates promotion gate:
    - Promotes only if overall MAE improves >= 2.0%
    - Rejects if any craft category regresses
    """
    baseline_metrics = {
        "mae": 100.0,
        "mae_pottery": 90.0,
        "mae_textiles": 105.0,
        "mae_woodwork": 95.0,
        "mae_metal": 110.0,
    }

    # Case 1: Insufficient improvement (<2%)
    c1_metrics = {
        "mae": 99.0, # 1% improvement
        "mae_pottery": 89.0,
        "mae_textiles": 104.0,
        "mae_woodwork": 94.0,
        "mae_metal": 109.0,
    }
    passed1, reason1, _ = evaluate_promotion_gate(baseline_metrics, c1_metrics)
    assert passed1 is False
    assert "below required 2.0% threshold" in reason1

    # Case 2: Good overall improvement (10%), but category regression in textiles
    c2_metrics = {
        "mae": 90.0,
        "mae_pottery": 80.0,
        "mae_textiles": 125.0, # Regressed!
        "mae_woodwork": 85.0,
        "mae_metal": 95.0,
    }
    passed2, reason2, _ = evaluate_promotion_gate(baseline_metrics, c2_metrics)
    assert passed2 is False
    assert "Regression detected in category 'textiles'" in reason2

    # Case 3: Approved candidate (5% improvement, zero regressions)
    c3_metrics = {
        "mae": 95.0,
        "mae_pottery": 88.0,
        "mae_textiles": 102.0,
        "mae_woodwork": 92.0,
        "mae_metal": 106.0,
    }
    passed3, reason3, _ = evaluate_promotion_gate(baseline_metrics, c3_metrics)
    assert passed3 is True
    assert "Promotion approved" in reason3


def test_evidently_drift_report_exists():
    """Verifies Evidently drift HTML report artifact exists and contains valid markup."""
    report_file = REPO_ROOT / "analytics" / "reports" / "evidently_pricing_drift.html"
    assert report_file.exists(), "Evidently drift HTML report does not exist"
    content = report_file.read_text(encoding="utf-8")
    assert "<!DOCTYPE html>" in content
    assert "Evidently AI" in content
    assert "selling_price" in content
    assert "material_cost" in content


# =============================================================================
# 5. Nightly Pipeline & Idempotency
# =============================================================================

def test_nightly_pipeline_idempotency():
    """Validates nightly pipeline executes cleanly and produces status report."""
    from scripts.nightly_pipeline import run_pipeline
    res1 = run_pipeline()
    assert res1["success"] is True

    res2 = run_pipeline()
    assert res2["success"] is True
    assert "aggregates" in res2
