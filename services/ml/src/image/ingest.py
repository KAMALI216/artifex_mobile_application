"""
Image Ingestion Step for Artifex AI Image Studio.
Handles EXIF auto-rotation, GPS stripping, format validation, and sRGB conversion.
"""

import io
import time
from typing import Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB
ALLOWED_FORMATS = {"JPEG", "JPG", "PNG", "WEBP"}


class IngestResult:
    def __init__(
        self,
        img_bgr: np.ndarray,
        original_format: str,
        original_size: Tuple[int, int],
        timing_ms: float,
    ):
        self.img_bgr = img_bgr
        self.original_format = original_format
        self.original_size = original_size
        self.timing_ms = timing_ms


def ingest_image(image_bytes: bytes) -> IngestResult:
    """
    Validates, strips GPS/EXIF metadata, auto-rotates by orientation tag,
    and returns an sRGB OpenCV BGR image array.
    """
    t_start = time.perf_counter()

    if not image_bytes:
        raise ValueError("Image bytes cannot be empty.")

    if len(image_bytes) > MAX_FILE_SIZE_BYTES:
        raise ValueError(
            f"Image exceeds maximum size limit of 15 MB (actual: {len(image_bytes)/(1024*1024):.2f} MB)"
        )

    # Open with PIL for robust EXIF and color-space processing
    try:
        with Image.open(io.BytesIO(image_bytes)) as pil_img:
            img_format = (pil_img.format or "JPEG").upper()
            if img_format not in ALLOWED_FORMATS:
                raise ValueError(
                    f"Unsupported image format: {img_format}. Allowed: {ALLOWED_FORMATS}"
                )

            # Auto-rotate based on EXIF orientation and strip EXIF (including GPS)
            transposed = ImageOps.exif_transpose(pil_img)
            if transposed is None:
                transposed = pil_img

            # Convert to RGB (standard sRGB color space, dropping alpha if present)
            rgb_img = transposed.convert("RGB")
            orig_width, orig_height = rgb_img.size

            # Convert PIL RGB to OpenCV BGR
            rgb_arr = np.array(rgb_img, dtype=np.uint8)
            bgr_arr = cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2BGR)

    except Exception as exc:
        if isinstance(exc, ValueError):
            raise
        raise ValueError(f"Failed to ingest and decode image: {str(exc)}") from exc

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return IngestResult(
        img_bgr=bgr_arr,
        original_format=img_format,
        original_size=(orig_width, orig_height),
        timing_ms=round(t_elapsed_ms, 2),
    )
