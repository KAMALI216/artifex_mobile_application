"""
Latency Benchmark Script for Artifex AI Image Studio (Phase 4).
Measures step-by-step latency telemetry across multiple runs and reports median CPU time.
"""

import argparse
import os
import statistics
import sys
from typing import Dict, List

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import cv2
import numpy as np

from src.image.pipeline import run_image_studio_pipeline


def generate_benchmark_fixture(size: int = 600) -> bytes:
    """Generates a realistic craft image for benchmark execution."""
    canvas = np.full((size, size, 3), (218, 228, 238), dtype=np.uint8)
    cx, cy = size // 2, int(size * 0.55)
    rx, ry = int(size * 0.25), int(size * 0.32)

    # Terracotta craft body
    cv2.ellipse(canvas, (cx, cy), (rx, ry), 0, 0, 360, (28, 65, 194), -1)
    # Neck and rim
    cv2.rectangle(
        canvas,
        (cx - int(rx * 0.4), cy - ry - int(ry * 0.35)),
        (cx + int(rx * 0.4), cy - ry),
        (28, 65, 194),
        -1,
    )
    cv2.ellipse(
        canvas,
        (cx, cy - ry - int(ry * 0.35)),
        (int(rx * 0.4), int(ry * 0.1)),
        0,
        0,
        360,
        (18, 52, 160),
        -1,
    )
    # Etched lines
    for y in range(cy - int(ry * 0.4), cy + int(ry * 0.5), 18):
        cv2.line(canvas, (cx - int(rx * 0.7), y), (cx + int(rx * 0.7), y), (240, 240, 240), 2)

    _, encoded = cv2.imencode(".jpg", canvas, [cv2.IMWRITE_JPEG_QUALITY, 90])
    return encoded.tobytes()


def run_latency_benchmark(iterations: int = 10, fixture_size: int = 600) -> Dict:
    image_bytes = generate_benchmark_fixture(fixture_size)

    # Warm-up run
    run_image_studio_pipeline(image_bytes)

    step_timings: Dict[str, List[float]] = {}
    total_latencies: List[float] = []

    print("\n========================================================")
    print("  Artifex AI Image Studio Latency Benchmark (CPU Mode)")
    print(f"  Runs: {iterations} | Fixture Size: {fixture_size}x{fixture_size}")
    print("========================================================\n")

    for i in range(iterations):
        out = run_image_studio_pipeline(image_bytes)
        total_latencies.append(out.total_latency_ms)

        for step_name, timing in out.step_timings_ms.items():
            if step_name != "total_latency":
                step_timings.setdefault(step_name, []).append(timing)

    summary_table = []
    print(f"{'Step Name':<32} | {'Median (ms)':<12} | {'Mean (ms)':<10} | {'P90 (ms)':<10}")
    print("-" * 72)

    for step_name, values in sorted(step_timings.items()):
        med = statistics.median(values)
        mean_v = statistics.mean(values)
        p90_v = np.percentile(values, 90)
        summary_table.append({
            "step": step_name,
            "median_ms": round(med, 2),
            "mean_ms": round(mean_v, 2),
            "p90_ms": round(p90_v, 2),
        })
        print(f"{step_name:<32} | {med:<12.2f} | {mean_v:<10.2f} | {p90_v:<10.2f}")

    median_total = statistics.median(total_latencies)
    mean_total = statistics.mean(total_latencies)
    p90_total = np.percentile(total_latencies, 90)

    print("-" * 72)
    print(f"{'TOTAL PIPELINE LATENCY':<32} | {median_total:<12.2f} | {mean_total:<10.2f} | {p90_total:<10.2f}\n")

    return {
        "iterations": iterations,
        "fixture_size": fixture_size,
        "median_cpu_total_ms": round(median_total, 2),
        "mean_cpu_total_ms": round(mean_total, 2),
        "p90_cpu_total_ms": round(p90_total, 2),
        "steps": summary_table,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Image Studio Benchmark")
    parser.add_argument("--iterations", type=int, default=10, help="Number of benchmark iterations")
    parser.add_argument("--size", type=int, default=600, help="Input fixture size (e.g. 600)")
    args = parser.parse_args()

    results = run_latency_benchmark(iterations=args.iterations, fixture_size=args.size)
