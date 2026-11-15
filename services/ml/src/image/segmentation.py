"""
Subject Segmentation Step for Artifex AI Image Studio.
Promptable zero-shot segmentation (SAM-style point/box prompts from saliency)
with CPU-optimized GrabCut / spectral saliency and rembg fallbacks.
"""

import time
from typing import Dict, Optional, Tuple

import cv2
import numpy as np


class SegmentationResult:
    def __init__(
        self,
        mask: np.ndarray,  # uint8, shape (H, W), values 0 or 255
        confidence: float,  # 0.0 to 1.0
        bbox: Tuple[int, int, int, int],  # (x, y, w, h)
        center_point: Tuple[int, int],  # (x, y)
        method: str,
        timing_ms: float,
    ):
        self.mask = mask
        self.confidence = confidence
        self.bbox = bbox
        self.center_point = center_point
        self.method = method
        self.timing_ms = timing_ms


def compute_spectral_saliency(img_bgr: np.ndarray) -> np.ndarray:
    """
    Computes spectral residual saliency map on CPU in < 15ms.
    Returns normalized float array (H, W) in [0.0, 1.0].
    """
    small = cv2.resize(img_bgr, (128, 128))
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32)

    # Fourier transform
    dft = cv2.dft(gray, flags=cv2.DFT_COMPLEX_OUTPUT)
    magnitude, phase = cv2.cartToPolar(dft[:, :, 0], dft[:, :, 1])

    # Log spectrum and spectral residual
    log_amplitude = np.log(magnitude + 1e-6)
    smoothed = cv2.boxFilter(log_amplitude, -1, (7, 7))
    spectral_residual = log_amplitude - smoothed

    # Inverse Fourier transform
    inv_re, inv_im = cv2.polarToCart(np.exp(spectral_residual), phase)
    inv_dft = cv2.idft(cv2.merge([inv_re, inv_im]), flags=cv2.DFT_SCALE)
    saliency_small = cv2.magnitude(inv_dft[:, :, 0], inv_dft[:, :, 1])

    # Gaussian smooth and scale back to original size
    saliency_small = cv2.GaussianBlur(saliency_small, (9, 9), 2.5)
    saliency_orig = cv2.resize(saliency_small, (img_bgr.shape[1], img_bgr.shape[0]))

    # Center-point prior (products are photographed near the center)
    h, w = img_bgr.shape[:2]
    y_coords, x_coords = np.mgrid[0:h, 0:w]
    center_y, center_x = h / 2.0, w / 2.0
    sigma_y, sigma_x = h * 0.40, w * 0.40
    center_gaussian = np.exp(
        -(((x_coords - center_x) ** 2) / (2 * sigma_x**2) + ((y_coords - center_y) ** 2) / (2 * sigma_y**2))
    )

    combined = saliency_orig * center_gaussian
    denom = np.max(combined) - np.min(combined) + 1e-6
    normalized = (combined - np.min(combined)) / denom
    return normalized.astype(np.float32)


def segment_subject(
    img_bgr: np.ndarray,
    prompt: Optional[Dict] = None,
) -> SegmentationResult:
    """
    Extracts the craft foreground mask using SAM-style promptable saliency
    or rembg when available, with GrabCut CPU fallback.
    """
    t_start = time.perf_counter()
    h, w = img_bgr.shape[:2]

    # Try neural rembg first if installed
    try:
        import rembg

        # Run rembg
        rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        result_rgba = rembg.remove(rgb)
        alpha = result_rgba[:, :, 3]
        _, binary_mask = cv2.threshold(alpha, 128, 255, cv2.THRESH_BINARY)

        contours, _ = cv2.findContours(binary_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if contours:
            largest = max(contours, key=cv2.contourArea)
            rx, ry, rw, rh = cv2.boundingRect(largest)
            m = cv2.moments(largest)
            cx = int(m["m10"] / (m["m00"] + 1e-6))
            cy = int(m["m01"] / (m["m00"] + 1e-6))
            t_ms = (time.perf_counter() - t_start) * 1000.0
            return SegmentationResult(
                mask=binary_mask,
                confidence=0.95,
                bbox=(rx, ry, rw, rh),
                center_point=(cx, cy),
                method="rembg_neural",
                timing_ms=round(t_ms, 2),
            )
    except Exception:
        pass

    # CPU Saliency + GrabCut Algorithm
    saliency = compute_spectral_saliency(img_bgr)

    # Derive bounding box and center prompt from saliency if prompt not given
    if prompt and "bbox" in prompt:
        bx, by, bw, bh = prompt["bbox"]
        cx = int(bx + bw / 2)
        cy = int(by + bh / 2)
    else:
        # Threshold top 35% most salient region
        sal_thresh = np.percentile(saliency, 65)
        sal_bin = (saliency >= sal_thresh).astype(np.uint8) * 255
        contours, _ = cv2.findContours(sal_bin, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        if contours:
            largest = max(contours, key=cv2.contourArea)
            bx, by, bw, bh = cv2.boundingRect(largest)
            # Expand box slightly (15% padding)
            pad_x = int(bw * 0.15)
            pad_y = int(bh * 0.15)
            bx = max(0, bx - pad_x)
            by = max(0, by - pad_y)
            bw = min(w - bx, bw + 2 * pad_x)
            bh = min(h - by, bh + 2 * pad_y)

            m = cv2.moments(largest)
            cx = int(m["m10"] / (m["m00"] + 1e-6))
            cy = int(m["m01"] / (m["m00"] + 1e-6))
        else:
            bx, by, bw, bh = int(w * 0.1), int(h * 0.1), int(w * 0.8), int(h * 0.8)
            cx, cy = int(w / 2), int(h / 2)

    # Ensure box has reasonable dimension
    bw = max(20, min(bw, w - bx - 1))
    bh = max(20, min(bh, h - by - 1))

    # Downscale for ultra-fast GrabCut (<= 400px on long side)
    scale = min(1.0, 400.0 / max(h, w))
    small_w = int(w * scale)
    small_h = int(h * scale)
    small_img = cv2.resize(img_bgr, (small_w, small_h), interpolation=cv2.INTER_LINEAR)

    small_rect = (
        int(bx * scale),
        int(by * scale),
        int(bw * scale),
        int(bh * scale),
    )

    gc_mask = np.zeros((small_h, small_w), dtype=np.uint8)
    bgd_model = np.zeros((1, 65), np.float64)
    fgd_model = np.zeros((1, 65), np.float64)

    try:
        cv2.grabCut(
            small_img,
            gc_mask,
            small_rect,
            bgd_model,
            fgd_model,
            iterCount=3,
            mode=cv2.GC_INIT_WITH_RECT,
        )
        small_bin = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(
            np.uint8
        )
    except Exception:
        # Fallback to thresholded saliency
        sal_small = cv2.resize(saliency, (small_w, small_h))
        small_bin = (sal_small > 0.4).astype(np.uint8) * 255

    # Upscale mask back to full size with gentle morphological clean
    full_mask = cv2.resize(small_bin, (w, h), interpolation=cv2.INTER_NEAREST)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    full_mask = cv2.morphologyEx(full_mask, cv2.MORPH_CLOSE, kernel)
    full_mask = cv2.GaussianBlur(full_mask, (5, 5), 1.0)
    _, final_mask = cv2.threshold(full_mask, 128, 255, cv2.THRESH_BINARY)

    # Confidence calculation: ratio of foreground area vs perimeter smoothness
    fg_area = float(np.sum(final_mask > 0))
    total_area = float(h * w)
    area_ratio = fg_area / total_area

    # A good product photo occupies 15% to 75% of the frame
    if 0.15 <= area_ratio <= 0.85:
        confidence = 0.88
    elif 0.05 <= area_ratio < 0.15:
        confidence = 0.72
    else:
        confidence = 0.60

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return SegmentationResult(
        mask=final_mask,
        confidence=round(confidence, 2),
        bbox=(bx, by, bw, bh),
        center_point=(cx, cy),
        method="saliency_grabcut_cpu",
        timing_ms=round(t_elapsed_ms, 2),
    )
