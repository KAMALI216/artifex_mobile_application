"""
Image Standardisation Step for Artifex AI Image Studio.
Generates 1080x1080 master (WebP/JPEG q=88) and 400x400 thumbnail (q=85)
for upload to Supabase Storage buckets `product-enhanced` and `product-thumbs`.
"""

import time

import cv2
import numpy as np


class StandardiseResult:
    def __init__(
        self,
        master_1080_bgr: np.ndarray,
        thumb_400_bgr: np.ndarray,
        master_webp_bytes: bytes,
        master_jpeg_bytes: bytes,
        thumb_webp_bytes: bytes,
        thumb_jpeg_bytes: bytes,
        timing_ms: float,
    ):
        self.master_1080_bgr = master_1080_bgr
        self.thumb_400_bgr = thumb_400_bgr
        self.master_webp_bytes = master_webp_bytes
        self.master_jpeg_bytes = master_jpeg_bytes
        self.thumb_webp_bytes = thumb_webp_bytes
        self.thumb_jpeg_bytes = thumb_jpeg_bytes
        self.timing_ms = timing_ms


def standardise_outputs(img_bgr: np.ndarray) -> StandardiseResult:
    """
    Standardises image dimensions to 1080x1080 (q=88) and 400x400 (q=85).
    Produces WebP and JPEG byte buffers ready for cloud storage upload.
    """
    t_start = time.perf_counter()

    # 1. Master: 1080x1080
    master_1080 = cv2.resize(
        img_bgr,
        (1080, 1080),
        interpolation=cv2.INTER_AREA if img_bgr.shape[0] > 1080 else cv2.INTER_LANCZOS4,
    )

    # 2. Thumbnail: 400x400
    thumb_400 = cv2.resize(
        master_1080,
        (400, 400),
        interpolation=cv2.INTER_AREA,
    )

    # 3. Encode Master WebP & JPEG (Quality = 88)
    _, m_webp = cv2.imencode(".webp", master_1080, [cv2.IMWRITE_WEBP_QUALITY, 88])
    _, m_jpeg = cv2.imencode(".jpg", master_1080, [cv2.IMWRITE_JPEG_QUALITY, 88])

    # 4. Encode Thumbnail WebP & JPEG (Quality = 85)
    _, t_webp = cv2.imencode(".webp", thumb_400, [cv2.IMWRITE_WEBP_QUALITY, 85])
    _, t_jpeg = cv2.imencode(".jpg", thumb_400, [cv2.IMWRITE_JPEG_QUALITY, 85])

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return StandardiseResult(
        master_1080_bgr=master_1080,
        thumb_400_bgr=thumb_400,
        master_webp_bytes=m_webp.tobytes(),
        master_jpeg_bytes=m_jpeg.tobytes(),
        thumb_webp_bytes=t_webp.tobytes(),
        thumb_jpeg_bytes=t_jpeg.tobytes(),
        timing_ms=round(t_elapsed_ms, 2),
    )
