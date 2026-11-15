"""
Golden-Image Regression Tests for Artifex AI Image Studio.
Ensures outputs strictly adhere to 1080x1080 master, 400x400 thumb,
q=88 quality, fidelity metrics, and authentic craft dye preservation.
"""

import cv2
import numpy as np
import pytest

from src.image.pipeline import run_image_studio_pipeline


def make_golden_craft_photo(craft_name: str) -> np.ndarray:
    """Generates authentic reference craft photos across diverse Indian clusters."""
    if craft_name == "terracotta":
        # Gorakhpur Terracotta: reddish-brown burnt clay with geometric etchings
        img = np.full((650, 650, 3), (215, 225, 235), dtype=np.uint8)  # Workshop surface
        cv2.ellipse(img, (325, 370), (150, 190), 0, 0, 360, (28, 65, 194), -1)
        cv2.rectangle(img, (270, 150), (380, 220), (28, 65, 194), -1)
        cv2.ellipse(img, (325, 150), (75, 22), 0, 0, 360, (18, 52, 160), -1)
        for y in range(300, 440, 16):
            cv2.line(img, (220, y), (430, y), (240, 240, 240), 2)
        return img

    elif craft_name == "blue_pottery":
        # Jaipur Blue Pottery: turquoise cobalt glaze with floral motif
        img = np.full((600, 600, 3), (220, 230, 240), dtype=np.uint8)
        cv2.circle(img, (300, 300), 180, (180, 100, 20), -1)  # Cobalt rim
        cv2.circle(img, (300, 300), 160, (245, 245, 240), -1)  # White quartz base
        cv2.circle(img, (300, 300), 80, (180, 100, 20), -1)   # Floral center
        for a in range(0, 360, 45):
            rad = np.deg2rad(a)
            px = int(300 + 110 * np.cos(rad))
            py = int(300 + 110 * np.sin(rad))
            cv2.circle(img, (px, py), 18, (80, 160, 40), -1)
        return img

    elif craft_name == "silk_handloom":
        # Kanchipuram Brocade: rich crimson with gold zari weave
        img = np.full((550, 550, 3), (230, 230, 230), dtype=np.uint8)
        cv2.rectangle(img, (100, 80), (450, 470), (35, 30, 180), -1)  # Deep crimson
        for x in range(120, 430, 18):
            cv2.line(img, (x, 100), (x, 450), (60, 190, 230), 2)     # Gold zari
        for y in range(120, 430, 24):
            cv2.line(img, (100, y), (450, y), (40, 160, 210), 1)
        return img

    else:
        # Default brass handicraft
        img = np.full((500, 500, 3), (225, 225, 225), dtype=np.uint8)
        cv2.ellipse(img, (250, 280), (110, 140), 0, 0, 360, (40, 175, 215), -1)
        return img


class TestGoldenRegression:
    @pytest.mark.parametrize("craft_type", ["terracotta", "blue_pottery", "silk_handloom"])
    def test_golden_image_dimensions_and_formats(self, craft_type):
        """Validates that 1080x1080 master and 400x400 thumb are generated in WebP & JPEG."""
        raw = make_golden_craft_photo(craft_type)
        _, enc = cv2.imencode(".jpg", raw, [cv2.IMWRITE_JPEG_QUALITY, 90])

        out = run_image_studio_pipeline(enc.tobytes(), options={"background_style": "neutral_cream"})

        # Master outputs
        master_dec = cv2.imdecode(np.frombuffer(out.master_jpeg_bytes, np.uint8), cv2.IMREAD_COLOR)
        assert master_dec.shape == (1080, 1080, 3)

        # Thumbnail outputs
        thumb_dec = cv2.imdecode(np.frombuffer(out.thumb_jpeg_bytes, np.uint8), cv2.IMREAD_COLOR)
        assert thumb_dec.shape == (400, 400, 3)

        # WebP outputs non-empty
        assert len(out.master_webp_bytes) > 2048
        assert len(out.thumb_webp_bytes) > 1024

    @pytest.mark.parametrize("craft_type", ["terracotta", "blue_pottery", "silk_handloom"])
    def test_golden_image_fidelity_guardrail_pass(self, craft_type):
        """Ensures authentic craft colors, weaves, and geometry pass all 3 fidelity guardrail thresholds."""
        raw = make_golden_craft_photo(craft_type)
        _, enc = cv2.imencode(".jpg", raw, [cv2.IMWRITE_JPEG_QUALITY, 92])

        out = run_image_studio_pipeline(enc.tobytes())

        assert out.fidelity_report["guardrail_passed"] is True
        assert out.auto_reverted is False
        assert out.fidelity_report["ciede2000_delta_e"] <= 8.0
        assert out.fidelity_report["edge_ssim"] >= 0.85
        assert out.fidelity_report["clip_similarity"] >= 0.92

    def test_synthetic_severe_color_shift_triggers_revert(self):
        """Verifies that an intentional dye distortion or severe color shift triggers auto-revert."""
        from src.image.fidelity import evaluate_fidelity_guardrail
        raw = make_golden_craft_photo("terracotta")
        mask = np.zeros(raw.shape[:2], dtype=np.uint8)
        mask[150:500, 150:500] = 255

        # Severe synthetic color inversion on craft
        corrupted = raw.copy()
        corrupted[150:500, 150:500] = cv2.bitwise_not(raw[150:500, 150:500])

        res = evaluate_fidelity_guardrail(raw, corrupted, mask, delta_e_threshold=8.0)

        # Must flag guardrail failed and revert
        assert res.guardrail_passed is False
        assert res.auto_reverted is True
        assert res.ciede2000_delta_e > 8.0
        assert len(res.reasons) > 0
        # Reverted product region matches original
        diff = np.abs(res.reverted_img_bgr[300, 300].astype(int) - raw[300, 300].astype(int))
        assert np.max(diff) <= 2
