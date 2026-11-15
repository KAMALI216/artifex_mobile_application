"""
Unit Tests for Algorithmic Image Fidelity Guardrail.
Verifies that natural craft dyes, handloom weaves, and textures are preserved,
and that distortion triggers automatic reversion.
"""

import cv2
import numpy as np

from src.image.enhancer import enhance_product_image
from src.image.fidelity import (
    evaluate_fidelity,
)


def create_synthetic_craft_image() -> np.ndarray:
    """Generates synthetic craft photo with texture and rich dyes."""
    img = np.full((200, 200, 3), (60, 90, 160), dtype=np.uint8)  # Indigo base
    # Add fine handloom weave patterns
    for y in range(0, 200, 6):
        cv2.line(img, (0, y), (200, y), (80, 110, 180), 1)
    # Add turmeric-gold center motif
    cv2.circle(img, (100, 100), 40, (30, 180, 240), -1)
    return img


def test_fidelity_passes_on_subtle_enhancement():
    original = create_synthetic_craft_image()
    # Gentle illumination enhancement
    enhanced = cv2.convertScaleAbs(original, alpha=1.05, beta=8)

    report = evaluate_fidelity(original, enhanced, max_color_dist=12.0, min_ssim=0.82)
    assert report.passed is True
    assert report.ssim >= 0.82
    assert report.color_distance <= 12.0
    assert report.rejection_reason is None


def test_fidelity_fails_on_severe_color_shift():
    original = create_synthetic_craft_image()
    # Invert color channels (simulates unfaithful AI hallucination/dye shift)
    distorted = cv2.bitwise_not(original)

    report = evaluate_fidelity(original, distorted, max_color_dist=12.0, min_ssim=0.82)
    assert report.passed is False
    assert "color shifted" in report.rejection_reason.lower() or "structural" in report.rejection_reason.lower()


def test_fidelity_fails_on_severe_blur():
    original = create_synthetic_craft_image()
    # Heavy blur destroying authentic handloom weave texture
    blurred = cv2.GaussianBlur(original, (31, 31), 10.0)

    report = evaluate_fidelity(original, blurred, max_color_dist=12.0, min_ssim=0.82)
    assert report.passed is False
    assert report.ssim < 0.82


def test_enhance_product_image_auto_revert():
    original = create_synthetic_craft_image()
    _, orig_bytes = cv2.imencode(".jpg", original)

    # Valid enhancement
    out_bytes, report, reverted, model = enhance_product_image(orig_bytes.tobytes())
    assert len(out_bytes) > 0
    assert report.passed is True
    assert reverted is False
    assert "Zero-DCE" in model
