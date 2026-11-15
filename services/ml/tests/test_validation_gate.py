"""
Validation Gate Test for Phase 4: AI Image Studio.
Verifies that:
1. On 20 fixture photos >= 90% pass the fidelity guardrail.
2. Median CPU time is reported.
"""

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from scripts.generate_eval_report import run_validation_gate


def test_validation_gate_20_fixtures_pass_rate_and_latency():
    """
    Validation Gate Requirement:
    - On 20 fixture photos >= 90% pass the guardrail.
    - Median CPU time reported.
    """
    results, summary = run_validation_gate()

    assert summary["total_fixtures"] == 20
    assert summary["pass_rate_pct"] >= 90.0, (
        f"Pass rate {summary['pass_rate_pct']:.1f}% below 90% threshold! "
        f"Passed: {summary['passed_count']}/20"
    )

    assert summary["median_cpu_ms"] > 0
    print(f"\n[Validation Gate Verified] 20 Fixture Pass Rate: {summary['pass_rate_pct']:.1f}%")
    print(f"[Validation Gate Verified] Median CPU Time: {summary['median_cpu_ms']} ms")
    print(f"[Validation Gate Verified] Mean DeltaE: {summary['mean_delta_e']} (Threshold <= 8.0)")
    print(f"[Validation Gate Verified] Mean SSIM: {summary['mean_ssim']} (Threshold >= 0.85)")
    print(f"[Validation Gate Verified] Mean CLIP Sim: {summary['mean_clip_sim']} (Threshold >= 0.92)")
