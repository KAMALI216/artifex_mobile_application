"""
Auto Crop and Alignment Step for Artifex AI Image Studio.
Crops around the product mask with adaptive padding, deskews via principal axes,
and composes onto a balanced square 1:1 canvas.
"""

import time
from typing import Tuple

import cv2
import numpy as np


class GeometryResult:
    def __init__(
        self,
        img_bgr: np.ndarray,
        mask: np.ndarray,
        rotation_degrees: float,
        crop_box: Tuple[int, int, int, int],
        timing_ms: float,
    ):
        self.img_bgr = img_bgr
        self.mask = mask
        self.rotation_degrees = rotation_degrees
        self.crop_box = crop_box
        self.timing_ms = timing_ms


def auto_crop_and_align(
    img_bgr: np.ndarray,
    mask: np.ndarray,
    padding_pct: float = 0.12,
    enable_deskew: bool = True,
) -> GeometryResult:
    """
    Crops product based on segmentation mask, centers it, deskews if tilted,
    and returns square 1:1 canvas with aligned mask.
    """
    t_start = time.perf_counter()
    h, w = img_bgr.shape[:2]

    # Find mask contours
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        # Fallback: square crop of center
        side = min(h, w)
        start_y = (h - side) // 2
        start_x = (w - side) // 2
        cropped_img = img_bgr[start_y : start_y + side, start_x : start_x + side]
        cropped_mask = mask[start_y : start_y + side, start_x : start_x + side]
        t_ms = (time.perf_counter() - t_start) * 1000.0
        return GeometryResult(cropped_img, cropped_mask, 0.0, (start_x, start_y, side, side), round(t_ms, 2))

    largest_contour = max(contours, key=cv2.contourArea)

    # 1. Deskew via Principal Axes (minAreaRect)
    rotation_angle = 0.0
    if enable_deskew:
        rect = cv2.minAreaRect(largest_contour)
        angle = rect[-1]
        # In OpenCV, angle is in [-90, 0] or [0, 90]
        if angle < -45:
            angle = 90 + angle
        elif angle > 45:
            angle = angle - 90

        # Only deskew if mild tilt (e.g. handheld phone slant between -18 and 18 deg)
        if -18.0 <= angle <= 18.0 and abs(angle) > 1.0:
            rotation_angle = angle
            center = (w / 2.0, h / 2.0)
            rot_mat = cv2.getRotationMatrix2D(center, rotation_angle, 1.0)
            img_bgr = cv2.warpAffine(img_bgr, rot_mat, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            mask = cv2.warpAffine(mask, rot_mat, (w, h), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
            contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if contours:
                largest_contour = max(contours, key=cv2.contourArea)

    # 2. Bounding Box with Padding
    bx, by, bw, bh = cv2.boundingRect(largest_contour)
    pad_x = int(bw * padding_pct)
    pad_y = int(bh * padding_pct)

    x1 = max(0, bx - pad_x)
    y1 = max(0, by - pad_y)
    x2 = min(w, bx + bw + pad_x)
    y2 = min(h, by + bh + pad_y)

    crop_w = x2 - x1
    crop_h = y2 - y1

    cropped_img = img_bgr[y1:y2, x1:x2]
    cropped_mask = mask[y1:y2, x1:x2]

    # 3. Square 1:1 Canvas Padding
    target_side = max(crop_w, crop_h)
    # Target square image with neutral background extension
    square_img = np.zeros((target_side, target_side, 3), dtype=np.uint8)
    square_mask = np.zeros((target_side, target_side), dtype=np.uint8)

    # Approximate border color from cropped image margins
    edge_sample = np.concatenate([
        cropped_img[0, :, :],
        cropped_img[-1, :, :],
        cropped_img[:, 0, :],
        cropped_img[:, -1, :],
    ], axis=0)
    bg_color = np.median(edge_sample, axis=0).astype(np.uint8)
    square_img[:] = bg_color

    # Center placement offset
    offset_x = (target_side - crop_w) // 2
    offset_y = (target_side - crop_h) // 2

    square_img[offset_y : offset_y + crop_h, offset_x : offset_x + crop_w] = cropped_img
    square_mask[offset_y : offset_y + crop_h, offset_x : offset_x + crop_w] = cropped_mask

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return GeometryResult(
        img_bgr=square_img,
        mask=square_mask,
        rotation_degrees=round(rotation_angle, 2),
        crop_box=(x1, y1, crop_w, crop_h),
        timing_ms=round(t_elapsed_ms, 2),
    )
