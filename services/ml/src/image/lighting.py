"""
Lighting, Brightness, and Color Enhancement Step for Artifex AI Image Studio.
Reference-free curve-based enhancement (Zero-DCE++ style) with adaptive gamma,
CLAHE on L-channel, and background-only white balance estimation.
"""

import time

import cv2
import numpy as np


class LightingResult:
    def __init__(
        self,
        img_bgr: np.ndarray,
        applied_gamma: float,
        wb_gains: tuple[float, float, float],
        timing_ms: float,
    ):
        self.img_bgr = img_bgr
        self.applied_gamma = applied_gamma
        self.wb_gains = wb_gains
        self.timing_ms = timing_ms


def apply_zero_dce_curve(img_float: np.ndarray, iterations: int = 4) -> np.ndarray:
    """
    Reference-free quadratic enhancement curve:
    I_{n+1} = I_n + A_n * I_n * (1 - I_n)
    Dynamically brightens dark areas while leaving bright highlights untouched.
    """
    enhanced = img_float.copy()
    mean_val = np.mean(enhanced)

    # Adaptive curve parameter A based on overall darkness
    alpha = max(0.2, min(0.7, (0.5 - mean_val) * 1.5))

    for _ in range(iterations):
        enhanced = enhanced + alpha * enhanced * (1.0 - enhanced)
        enhanced = np.clip(enhanced, 0.0, 1.0)

    return enhanced


def estimate_background_white_balance_gains(
    img_bgr: np.ndarray,
    mask: np.ndarray,
) -> tuple[float, float, float]:
    """
    Estimates Gray-World illuminant gains strictly from the background region (mask == 0).
    Selects near-neutral pixels from the background to ensure colored backgrounds
    or foreground craft dyes don't bias the color constancy estimate.
    """
    bg_mask = mask == 0
    if np.sum(bg_mask) < 200:
        bg_mask = np.ones(mask.shape, dtype=bool)

    # Filter for neutral/low-saturation pixels in the background
    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    sat = hsv[:, :, 1][bg_mask]
    low_sat_thresh = float(np.percentile(sat, 35)) if len(sat) > 0 else 50.0
    neutral_bg_mask = bg_mask & (hsv[:, :, 1] <= max(45, low_sat_thresh))
    if np.sum(neutral_bg_mask) < 50:
        neutral_bg_mask = bg_mask

    b_mean = float(np.mean(img_bgr[:, :, 0][neutral_bg_mask])) + 1e-4
    g_mean = float(np.mean(img_bgr[:, :, 1][neutral_bg_mask])) + 1e-4
    r_mean = float(np.mean(img_bgr[:, :, 2][neutral_bg_mask])) + 1e-4

    target_gray = (b_mean + g_mean + r_mean) / 3.0
    gain_b = target_gray / b_mean
    gain_g = target_gray / g_mean
    gain_r = target_gray / r_mean

    # Clamp gains to mild correction range (0.92 to 1.08) to prevent extreme color casts
    gain_b = max(0.92, min(1.08, gain_b))
    gain_g = max(0.92, min(1.08, gain_g))
    gain_r = max(0.92, min(1.08, gain_r))

    return (gain_b, gain_g, gain_r)


def enhance_lighting(
    img_bgr: np.ndarray,
    mask: np.ndarray,
    enable_clahe: bool = True,
    enable_curve: bool = True,
    enable_wb: bool = True,
) -> LightingResult:
    """
    Executes lighting and illumination enhancement:
    1. Zero-DCE curve on underexposed images
    2. Adaptive gamma + CLAHE on L-channel in LAB space
    3. Background-estimated white balance with gentle foreground preservation
    """
    t_start = time.perf_counter()
    result_bgr = img_bgr.copy()

    # 1. Zero-DCE Curve if noticeably dark
    mean_val = np.mean(result_bgr)
    if enable_curve and mean_val < 115.0:
        norm = result_bgr.astype(np.float32) / 255.0
        curved = apply_zero_dce_curve(norm, iterations=3)
        result_bgr = (curved * 255.0).astype(np.uint8)

    # 2. Adaptive Gamma & CLAHE on L-Channel
    lab = cv2.cvtColor(result_bgr, cv2.COLOR_BGR2LAB)
    l_channel, a_channel, b_channel = cv2.split(lab)

    median_l = float(np.median(l_channel)) + 1e-4
    target_l = 128.0

    # Calculate adaptive gamma
    gamma = float(np.log(target_l / 255.0) / np.log(median_l / 255.0))
    gamma = max(0.7, min(1.3, gamma))

    if abs(gamma - 1.0) > 0.05:
        inv_gamma = 1.0 / gamma
        table = np.array([((i / 255.0) ** inv_gamma) * 255 for i in range(256)]).astype(np.uint8)
        l_channel = cv2.LUT(l_channel, table)

    if enable_clahe:
        # Subtle clip limit of 1.4 to illuminate shadows without edge halos
        clahe = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8))
        l_channel = clahe.apply(l_channel)

    lab_merged = cv2.merge([l_channel, a_channel, b_channel])
    result_bgr = cv2.cvtColor(lab_merged, cv2.COLOR_LAB2BGR)

    # 3. White Balance: estimated on background only, blended into product
    gain_b, gain_g, gain_r = 1.0, 1.0, 1.0
    if enable_wb:
        gain_b, gain_g, gain_r = estimate_background_white_balance_gains(result_bgr, mask)

        balanced = result_bgr.astype(np.float32)
        balanced[:, :, 0] *= gain_b
        balanced[:, :, 1] *= gain_g
        balanced[:, :, 2] *= gain_r
        balanced = np.clip(balanced, 0, 255).astype(np.uint8)

        # Foreground mask blending: preserve authentic craft dyes (90% original product + 10% balanced)
        fg_mask_norm = (mask.astype(np.float32) / 255.0)[:, :, np.newaxis]
        product_blend = 0.90 * result_bgr + 0.10 * balanced
        result_bgr = (fg_mask_norm * product_blend + (1.0 - fg_mask_norm) * balanced).astype(np.uint8)

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return LightingResult(
        img_bgr=result_bgr,
        applied_gamma=round(gamma, 3),
        wb_gains=(round(gain_b, 3), round(gain_g, 3), round(gain_r, 3)),
        timing_ms=round(t_elapsed_ms, 2),
    )
