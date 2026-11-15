"""
Background Cleanup & Studio Styling Step for Artifex AI Image Studio.
Replaces background with neutral cream (#F5EFE0) + soft contact shadow if mask confidence >= 0.85.
Offers styles: Neutral cream / White / Soft gradient / Keep original.
"""

import time

import cv2
import numpy as np

# BGR color constants
COLOR_NEUTRAL_CREAM = (224, 239, 245)  # Hex #F5EFE0 in BGR
COLOR_WHITE = (255, 255, 255)
COLOR_STUDIO_LIGHT_IVORY = (245, 250, 253)


class BackgroundResult:
    def __init__(
        self,
        img_bgr: np.ndarray,
        style_applied: str,
        replaced: bool,
        timing_ms: float,
    ):
        self.img_bgr = img_bgr
        self.style_applied = style_applied
        self.replaced = replaced
        self.timing_ms = timing_ms


def generate_contact_shadow(
    mask: np.ndarray,
    shadow_opacity: float = 0.35,
    blur_kernel_size: int = 25,
) -> np.ndarray:
    """
    Generates a realistic soft contact shadow under the base of the craft product.
    Returns float32 shadow multiplier map (H, W) in [0.0, 1.0], where < 1.0 is darker.
    """
    h, w = mask.shape
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return np.ones((h, w), dtype=np.float32)

    largest = max(contours, key=cv2.contourArea)
    bx, by, bw, bh = cv2.boundingRect(largest)

    # Base of product
    base_y = by + bh
    center_x = bx + bw // 2
    shadow_rx = int(bw * 0.42)
    shadow_ry = max(6, int(bh * 0.06))

    shadow_canvas = np.zeros((h, w), dtype=np.uint8)
    # Draw dark ellipse at the base contact point
    cv2.ellipse(
        shadow_canvas,
        (center_x, min(h - 1, base_y)),
        (shadow_rx, shadow_ry),
        0,
        0,
        360,
        255,
        -1,
    )

    # Soft Gaussian blur
    blurred_shadow = cv2.GaussianBlur(
        shadow_canvas, (blur_kernel_size, blur_kernel_size), 0
    )
    norm_shadow = blurred_shadow.astype(np.float32) / 255.0

    # Attenuate shadow multiplier: 1.0 (no shadow) to (1.0 - shadow_opacity)
    shadow_factor = 1.0 - (norm_shadow * shadow_opacity)
    return shadow_factor


def apply_vignette_correction(img_bgr: np.ndarray) -> np.ndarray:
    """
    Corrects dark lens corners on original backgrounds.
    """
    h, w = img_bgr.shape[:2]
    y_coords, x_coords = np.mgrid[0:h, 0:w]
    center_y, center_x = h / 2.0, w / 2.0
    max_dist = np.sqrt(center_x**2 + center_y**2)

    dist = np.sqrt((x_coords - center_x) ** 2 + (y_coords - center_y) ** 2)
    norm_dist = dist / max_dist

    # Gentle inverse vignette curve (up to +12% illumination at the farthest corners)
    vignette_gain = 1.0 + (norm_dist**2) * 0.12
    vignette_gain = np.clip(vignette_gain, 1.0, 1.15)[:, :, np.newaxis]

    corrected = np.clip(img_bgr.astype(np.float32) * vignette_gain, 0, 255).astype(
        np.uint8
    )
    return corrected


def cleanup_background(
    img_bgr: np.ndarray,
    mask: np.ndarray,
    mask_confidence: float,
    style: str = "neutral_cream",
) -> BackgroundResult:
    """
    If mask_confidence >= 0.85, replaces background with chosen studio style + contact shadow.
    Otherwise, keeps original background and applies vignette correction.
    """
    t_start = time.perf_counter()
    h, w = img_bgr.shape[:2]

    should_replace = (mask_confidence >= 0.85) and (style != "keep_original")

    if not should_replace:
        vignetted = apply_vignette_correction(img_bgr)
        t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0
        return BackgroundResult(
            img_bgr=vignetted,
            style_applied="keep_original",
            replaced=False,
            timing_ms=round(t_elapsed_ms, 2),
        )

    # 1. Create Background Canvas according to chosen style
    if style == "white":
        bg_canvas = np.full((h, w, 3), COLOR_WHITE, dtype=np.uint8)
    elif style == "soft_gradient":
        # Radial gradient from soft light ivory in center to neutral cream at margins
        y, x = np.mgrid[0:h, 0:w]
        dist_from_center = np.sqrt((x - w / 2.0) ** 2 + (y - h / 2.0) ** 2)
        norm_dist = np.clip(dist_from_center / (max(h, w) * 0.7), 0.0, 1.0)
        norm_dist = norm_dist[:, :, np.newaxis]

        c_center = np.array(COLOR_STUDIO_LIGHT_IVORY, dtype=np.float32)
        c_outer = np.array(COLOR_NEUTRAL_CREAM, dtype=np.float32)
        bg_canvas = ((1.0 - norm_dist) * c_center + norm_dist * c_outer).astype(
            np.uint8
        )
    else:  # "neutral_cream" default
        bg_canvas = np.full((h, w, 3), COLOR_NEUTRAL_CREAM, dtype=np.uint8)

    # 2. Add Soft Contact Shadow
    shadow_factor = generate_contact_shadow(mask, shadow_opacity=0.32)
    bg_with_shadow = np.clip(
        bg_canvas.astype(np.float32) * shadow_factor[:, :, np.newaxis], 0, 255
    ).astype(np.uint8)

    # 3. Alpha Matte Blending (with 3px feathered edge to prevent jagged cutout artifacts)
    feathered_mask = cv2.GaussianBlur(mask, (5, 5), 1.0).astype(np.float32) / 255.0
    alpha = feathered_mask[:, :, np.newaxis]

    composite = (alpha * img_bgr + (1.0 - alpha) * bg_with_shadow).astype(np.uint8)

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return BackgroundResult(
        img_bgr=composite,
        style_applied=style,
        replaced=True,
        timing_ms=round(t_elapsed_ms, 2),
    )
