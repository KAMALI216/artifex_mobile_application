"""
Comprehensive Unit Tests for Artifex AI Image Studio Pipeline.
Tests each composable step individually and the full pipeline end-to-end.
"""

import cv2
import numpy as np
import pytest

from src.image.background import cleanup_background
from src.image.fidelity import (
    evaluate_fidelity_guardrail,
)
from src.image.geometry import auto_crop_and_align
from src.image.ingest import ingest_image
from src.image.lighting import enhance_lighting
from src.image.pipeline import run_image_studio_pipeline
from src.image.quality import assess_quality
from src.image.segmentation import segment_subject
from src.image.standardise import standardise_outputs
from src.image.super_res import super_resolve


# Helper fixture generators
def make_craft_image(bg_color=(235, 230, 220), fg_color=(28, 65, 194), size=(400, 400)) -> np.ndarray:
    """Creates a synthetic craft photo (e.g. terracotta kalash on workshop floor)."""
    h, w = size
    canvas = np.full((h, w, 3), bg_color, dtype=np.uint8)
    # Draw product body in center
    cv2.ellipse(canvas, (w // 2, int(h * 0.58)), (int(w * 0.28), int(h * 0.32)), 0, 0, 360, fg_color, -1)
    # Neck and rim
    cv2.rectangle(
        canvas,
        (int(w * 0.42), int(h * 0.22)),
        (int(w * 0.58), int(h * 0.35)),
        fg_color,
        -1,
    )
    cv2.ellipse(canvas, (w // 2, int(h * 0.22)), (int(w * 0.14), int(h * 0.04)), 0, 0, 360, (20, 45, 150), -1)
    # Add authentic geometric carving / texture lines
    for y in range(int(h * 0.45), int(h * 0.70), 12):
        cv2.line(canvas, (int(w * 0.30), y), (int(w * 0.70), y), (240, 240, 240), 2)
    return canvas


def make_dark_image() -> np.ndarray:
    """Simulates underexposed rural workshop photo."""
    craft = make_craft_image()
    dark = cv2.convertScaleAbs(craft, alpha=0.25, beta=-15)
    return dark


def make_blurry_image() -> np.ndarray:
    """Simulates shaky smartphone photo."""
    craft = make_craft_image()
    blurry = cv2.GaussianBlur(craft, (35, 35), 9.0)
    return blurry


def make_cluttered_image() -> np.ndarray:
    """Simulates cluttered workshop background with tools and wood shavings in periphery."""
    craft = make_craft_image()
    # Add high-contrast clutter on outer edges
    for i in range(0, 400, 15):
        cv2.line(craft, (0, i), (60, i + 10), (20, 20, 20), 2)
        cv2.line(craft, (340, i), (400, i + 5), (10, 200, 50), 3)
    return craft


class TestImageStudioPipeline:
    def test_step1_ingest(self):
        img = make_craft_image()
        _, encoded = cv2.imencode(".jpg", img)

        res = ingest_image(encoded.tobytes())
        assert res.img_bgr is not None
        assert res.img_bgr.shape == (400, 400, 3)
        assert res.original_format in ["JPEG", "JPG"]
        assert res.timing_ms > 0

    def test_step1_ingest_rejects_empty_or_oversize(self):
        with pytest.raises(ValueError):
            ingest_image(b"")

        # Exceeds 15MB
        with pytest.raises(ValueError, match="exceeds maximum size"):
            ingest_image(b"\x00" * (16 * 1024 * 1024))

    def test_step2_quality_assessment_good_image(self):
        good = make_craft_image(size=(900, 900))
        res = assess_quality(good)
        assert res.score >= 70
        assert res.timing_ms > 0
        assert "laplacian_variance" in res.metrics

    def test_step2_quality_assessment_detects_dark_and_blurry(self):
        dark = make_dark_image()
        res_dark = assess_quality(dark)
        dark_keys = [i.key for i in res_dark.issues]
        assert "too_dark" in dark_keys
        assert res_dark.score < 75

        blurry = make_blurry_image()
        res_blurry = assess_quality(blurry)
        blurry_keys = [i.key for i in res_blurry.issues]
        assert "blurry" in blurry_keys

        cluttered = make_cluttered_image()
        res_cluttered = assess_quality(cluttered)
        cluttered_keys = [i.key for i in res_cluttered.issues]
        assert "cluttered_background" in cluttered_keys

    def test_step3_segmentation(self):
        craft = make_craft_image()
        res = segment_subject(craft)
        assert res.mask is not None
        assert res.mask.shape == (400, 400)
        assert res.confidence >= 0.70
        assert res.bbox[2] > 50  # reasonable width
        assert res.bbox[3] > 50  # reasonable height
        assert res.timing_ms > 0

    def test_step4_auto_crop_and_align(self):
        craft = make_craft_image(size=(500, 300))  # rectangular
        mask = np.zeros((500, 300), dtype=np.uint8)
        mask[100:400, 50:250] = 255

        res = auto_crop_and_align(craft, mask)
        # Result canvas must be a balanced 1:1 square
        h, w = res.img_bgr.shape[:2]
        assert h == w
        assert res.mask.shape[:2] == (h, w)
        assert res.timing_ms > 0

    def test_step5_lighting_enhancement(self):
        dark = make_dark_image()
        mask = np.full(dark.shape[:2], 255, dtype=np.uint8)

        res = enhance_lighting(dark, mask)
        assert res.img_bgr is not None
        # Enhanced image should be brighter than dark image
        assert np.mean(res.img_bgr) > np.mean(dark)
        assert res.timing_ms > 0

    def test_step6_super_resolution(self):
        # 400px short side should be upscaled 2x to 800px
        craft_small = make_craft_image(size=(400, 400))
        mask_small = np.full((400, 400), 255, dtype=np.uint8)

        res = super_resolve(craft_small, mask_small, min_short_side_threshold=800)
        assert res.applied is True
        assert res.scale_factor == 2.0
        assert res.img_bgr.shape == (800, 800, 3)
        assert res.mask.shape == (800, 800)

        # 900px short side should be skipped
        craft_large = make_craft_image(size=(900, 900))
        mask_large = np.full((900, 900), 255, dtype=np.uint8)
        res_large = super_resolve(craft_large, mask_large, min_short_side_threshold=800)
        assert res_large.applied is False
        assert res_large.scale_factor == 1.0

    def test_step7_background_cleanup(self):
        craft = make_craft_image()
        mask = np.zeros((400, 400), dtype=np.uint8)
        cv2.circle(mask, (200, 200), 80, 255, -1)

        # High confidence -> neutral cream replacement with contact shadow
        res_cream = cleanup_background(craft, mask, mask_confidence=0.90, style="neutral_cream")
        assert res_cream.replaced is True
        assert res_cream.style_applied == "neutral_cream"

        # Low confidence (< 0.85) -> keep original background with vignette correction
        res_low_conf = cleanup_background(craft, mask, mask_confidence=0.75, style="neutral_cream")
        assert res_low_conf.replaced is False
        assert res_low_conf.style_applied == "keep_original"

    def test_step8_standardise(self):
        craft = make_craft_image(size=(600, 600))
        res = standardise_outputs(craft)
        assert res.master_1080_bgr.shape == (1080, 1080, 3)
        assert res.thumb_400_bgr.shape == (400, 400, 3)
        assert len(res.master_webp_bytes) > 0
        assert len(res.master_jpeg_bytes) > 0
        assert len(res.thumb_webp_bytes) > 0
        assert len(res.thumb_jpeg_bytes) > 0

    def test_step9_fidelity_guardrail_passes_on_faithful_enhancement(self):
        orig = make_craft_image(size=(500, 500))
        mask = np.full((500, 500), 255, dtype=np.uint8)
        # Subtle lighting adjustment
        enh = cv2.convertScaleAbs(orig, alpha=1.04, beta=5)

        res = evaluate_fidelity_guardrail(orig, enh, mask, delta_e_threshold=8.0, edge_ssim_threshold=0.85)
        assert res.guardrail_passed is True
        assert res.auto_reverted is False
        assert res.ciede2000_delta_e < 8.0
        assert res.edge_ssim >= 0.85
        assert res.clip_similarity >= 0.92

    def test_step9_fidelity_guardrail_reverts_on_synthetic_color_shift(self):
        orig = make_craft_image(size=(500, 500))
        mask = np.zeros((500, 500), dtype=np.uint8)
        mask[100:400, 100:400] = 255

        # Severe synthetic color inversion (e.g. unfaithful AI dye distortion)
        distorted = orig.copy()
        distorted[100:400, 100:400] = cv2.bitwise_not(orig[100:400, 100:400])

        res = evaluate_fidelity_guardrail(orig, distorted, mask, delta_e_threshold=8.0)
        assert res.guardrail_passed is False
        assert res.auto_reverted is True
        assert res.ciede2000_delta_e > 8.0
        assert len(res.reasons) > 0
        # Verify the product pixels were reverted to original!
        diff_reverted = np.abs(res.reverted_img_bgr[150, 150].astype(int) - orig[150, 150].astype(int))
        assert np.max(diff_reverted) <= 2  # restored to original

    def test_end_to_end_composable_pipeline(self):
        craft = make_craft_image(size=(600, 600))
        _, encoded = cv2.imencode(".jpg", craft, [cv2.IMWRITE_JPEG_QUALITY, 90])

        output = run_image_studio_pipeline(
            encoded.tobytes(),
            options={"background_style": "neutral_cream", "enable_super_res": True},
        )

        assert len(output.master_jpeg_bytes) > 0
        assert len(output.thumb_jpeg_bytes) > 0
        assert output.quality_assessment["score"] > 0
        assert output.fidelity_report["composite_fidelity_score"] > 0
        assert output.total_latency_ms > 0

        # Verify all 9 steps have timing telemetry
        timings = output.step_timings_ms
        assert "1_ingest" in timings
        assert "2_quality_assessment" in timings
        assert "3_segmentation" in timings
        assert "4_crop_align" in timings
        assert "5_lighting" in timings
        assert "6_super_resolution" in timings
        assert "7_background_cleanup" in timings
        assert "8_standardise" in timings
        assert "9_fidelity_guardrail" in timings
