"""
Gated Model Promotion Script for Artifex Pricing Engine.
File: services/ml/scripts/promote_model.py

Promotion Policy Gate:
1. Candidate MAE must improve over Production baseline by >= 2.0%
   i.e. (baseline_mae - candidate_mae) / baseline_mae >= 0.02
2. No regression in any artisan craft category:
   candidate_mae_category <= baseline_mae_category * 1.01
3. Records decision in Supabase `public.model_registry` (and local audit log).
"""

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent
sys.path.insert(0, str(REPO_ROOT))


def evaluate_promotion_gate(
    baseline_metrics: Dict[str, Any],
    candidate_metrics: Dict[str, Any],
) -> Tuple[bool, str, Dict[str, Any]]:
    """
    Evaluates whether candidate model passes the strict production promotion gate.
    Returns (passed, reason, evaluation_details).
    """
    baseline_mae = baseline_metrics.get("mae", 999999.0)
    candidate_mae = candidate_metrics.get("mae", 999999.0)

    if baseline_mae <= 0:
        return False, "Invalid baseline MAE <= 0", {}

    improvement_pct = ((baseline_mae - candidate_mae) / baseline_mae) * 100.0

    eval_details = {
        "baseline_mae": baseline_mae,
        "candidate_mae": candidate_mae,
        "overall_improvement_pct": round(improvement_pct, 2),
        "category_checks": {},
    }

    # Gate 1: Overall MAE must improve by at least 2.0%
    if improvement_pct < 2.0:
        return (
            False,
            f"Overall MAE improvement {improvement_pct:.2f}% is below required 2.0% threshold",
            eval_details,
        )

    # Gate 2: No regression in any category
    categories = ["pottery", "textiles", "woodwork", "metal"]
    for cat in categories:
        b_cat = baseline_metrics.get(f"mae_{cat}")
        c_cat = candidate_metrics.get(f"mae_{cat}")
        if b_cat is not None and c_cat is not None:
            # Allow at most 1% tolerance for noise
            regressed = c_cat > (b_cat * 1.01)
            eval_details["category_checks"][cat] = {
                "baseline_cat_mae": b_cat,
                "candidate_cat_mae": c_cat,
                "passed": not regressed,
            }
            if regressed:
                return (
                    False,
                    f"Regression detected in category '{cat}': candidate MAE {c_cat:.2f} > baseline MAE {b_cat:.2f}",
                    eval_details,
                )

    return True, f"Promotion approved: {improvement_pct:.2f}% MAE improvement with zero category regressions", eval_details


def promote_model(
    candidate_version: str,
    candidate_metrics: Dict[str, Any],
    baseline_version: str,
    baseline_metrics: Dict[str, Any],
    mlflow_run_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Evaluates promotion criteria and records state in model_registry."""
    passed, reason, details = evaluate_promotion_gate(baseline_metrics, candidate_metrics)

    now = datetime.now(timezone.utc).isoformat()
    record = {
        "timestamp": now,
        "candidate_version": candidate_version,
        "baseline_version": baseline_version,
        "promoted_to_production": passed,
        "reason": reason,
        "details": details,
        "mlflow_run_id": mlflow_run_id,
    }

    # Attempt Supabase update
    db_url = os.environ.get("DATABASE_URL")
    if db_url and passed:
        try:
            from sqlalchemy import create_engine, text
            engine = create_engine(db_url)
            with engine.begin() as conn:
                # Archive existing production models
                conn.execute(
                    text("UPDATE public.model_registry SET stage = 'Archived' WHERE stage = 'Production' AND name = 'artifex-pricing-engine'")
                )
                # Insert / update candidate as Production
                conn.execute(
                    text(
                        """
                        INSERT INTO public.model_registry (name, version, stage, metrics, mlflow_run_id)
                        VALUES (:name, :version, 'Production', :metrics, :mlflow_run_id)
                        """
                    ),
                    {
                        "name": "artifex-pricing-engine",
                        "version": candidate_version,
                        "metrics": json.dumps(candidate_metrics),
                        "mlflow_run_id": mlflow_run_id,
                    },
                )
        except Exception as e:
            print(f"[Promote Model] Supabase write skipped (graceful degradation): {e}")

    # Write local promotion log
    log_dir = REPO_ROOT / "ml" / "mlruns"
    log_dir.mkdir(parents=True, exist_ok=True)
    promo_log = log_dir / "promotion_history.json"
    history = []
    if promo_log.exists():
        try:
            with open(promo_log, "r", encoding="utf-8") as f:
                history = json.load(f)
        except Exception:
            history = []
    history.append(record)
    with open(promo_log, "w", encoding="utf-8") as f:
        json.dump(history, f, indent=2)

    return record


def main() -> None:
    print("=" * 60)
    print("Artifex Model Promotion Gate")
    print("=" * 60)

    # Example promotion test: v1.0 baseline vs v1.2 candidate
    summary_path = REPO_ROOT / "ml" / "mlruns" / "runs_summary.json"
    if summary_path.exists():
        with open(summary_path, "r", encoding="utf-8") as f:
            runs = json.load(f)
        baseline = runs[0]  # v1.0
        candidate = runs[2]  # v1.2
    else:
        baseline = {
            "version": "v1.0",
            "run_id": "mock-v1.0",
            "metrics": {"mae": 424.62, "mae_pottery": 410.0, "mae_textiles": 435.0, "mae_woodwork": 415.0, "mae_metal": 430.0},
        }
        candidate = {
            "version": "v1.2",
            "run_id": "mock-v1.2",
            "metrics": {"mae": 312.36, "mae_pottery": 305.0, "mae_textiles": 318.0, "mae_woodwork": 308.0, "mae_metal": 315.0},
        }

    res = promote_model(
        candidate_version=candidate["version"],
        candidate_metrics=candidate["metrics"],
        baseline_version=baseline["version"],
        baseline_metrics=baseline["metrics"],
        mlflow_run_id=candidate.get("run_id"),
    )

    print(f"Candidate: {res['candidate_version']} vs Baseline: {res['baseline_version']}")
    print(f"Status: {'PROMOTED' if res['promoted_to_production'] else 'REJECTED'}")
    print(f"Reason: {res['reason']}")
    print(f"Improvement: {res['details'].get('overall_improvement_pct')}%")


if __name__ == "__main__":
    main()
