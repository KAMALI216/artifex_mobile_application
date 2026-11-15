"""
Orchestrated Composable Pipeline for Artifex AI Image Studio.
Executes all 9 steps with timing telemetry, fidelity protection, and standardisation.
"""

import time
from typing import Any, Dict, Optional

import cv2

from src.image.background import cleanup_background
from src.image.fidelity import evaluate_fidelity_guardrail
from src.image.geometry import auto_crop_and_align
from src.image.ingest import ingest_image
from src.image.lighting import enhance_lighting
from src.image.quality import assess_quality
from src.image.segmentation import segment_subject
from src.image.standardise import standardise_outputs
from src.image.super_res import super_resolve


class PipelineOutput:
    def __init__(
        self,
        master_jpeg_bytes: bytes,
        master_webp_bytes: bytes,
        thumb_jpeg_bytes: bytes,
        thumb_webp_bytes: bytes,
        quality_assessment: Dict[str, Any],
        fidelity_report: Dict[str, Any],
        step_timings_ms: Dict[str, float],
        total_latency_ms: float,
        enhancement_meta: Dict[str, Any],
        auto_reverted: bool,
    ):
        self.master_jpeg_bytes = master_jpeg_bytes
        self.master_webp_bytes = master_webp_bytes
        self.thumb_jpeg_bytes = thumb_jpeg_bytes
        self.thumb_webp_bytes = thumb_webp_bytes
        self.quality_assessment = quality_assessment
        self.fidelity_report = fidelity_report
        self.step_timings_ms = step_timings_ms
        self.total_latency_ms = total_latency_ms
        self.enhancement_meta = enhancement_meta
        self.auto_reverted = auto_reverted


def run_image_studio_pipeline(
    image_bytes: bytes,
    options: Optional[Dict[str, Any]] = None,
) -> PipelineOutput:
    """
    Executes the 9-step composable image enhancement pipeline:
    1. Ingest (validate, rotate, sRGB)
    2. Quality Assessment (Laplacian, clipping, noise, resolution, glare)
    3. Subject Segmentation (saliency / rembg)
    4. Auto Crop and Alignment (deskew, square canvas)
    5. Lighting/Color Enhancement (Zero-DCE curve, adaptive gamma, CLAHE, WB)
    6. Super-Resolution (2x if < 800px)
    7. Background Cleanup (neutral cream, white, gradient, contact shadow)
    8. Standardise (1080x1080 master, 400x400 thumb)
    9. Fidelity Guardrail (CIEDE2000, edge-SSIM, CLIP similarity)
    """
    opts = options or {}
    bg_style = opts.get("background_style", "neutral_cream")
    enable_super_res = opts.get("enable_super_res", True)
    delta_e_threshold = float(opts.get("max_delta_e", 8.0))
    edge_ssim_threshold = float(opts.get("min_edge_ssim", 0.85))
    clip_sim_threshold = float(opts.get("min_clip_sim", 0.92))

    timings: Dict[str, float] = {}
    t_pipeline_start = time.perf_counter()

    # Step 1: Ingest
    ingest_res = ingest_image(image_bytes)
    timings["1_ingest"] = ingest_res.timing_ms
    orig_bgr = ingest_res.img_bgr

    # Step 2: Quality Assessment
    quality_res = assess_quality(orig_bgr)
    timings["2_quality_assessment"] = quality_res.timing_ms

    # Step 3: Subject Segmentation
    seg_res = segment_subject(orig_bgr)
    timings["3_segmentation"] = seg_res.timing_ms
    mask = seg_res.mask
    mask_confidence = seg_res.confidence

    # Step 4: Auto Crop and Alignment
    geo_res = auto_crop_and_align(orig_bgr, mask)
    timings["4_crop_align"] = geo_res.timing_ms
    cropped_bgr = geo_res.img_bgr
    cropped_mask = geo_res.mask

    # Step 5: Lighting, Brightness, and Color
    light_res = enhance_lighting(cropped_bgr, cropped_mask)
    timings["5_lighting"] = light_res.timing_ms
    enhanced_lighting_bgr = light_res.img_bgr

    # Step 6: Super-Resolution (<800px)
    if enable_super_res:
        sr_res = super_resolve(enhanced_lighting_bgr, cropped_mask)
        timings["6_super_resolution"] = sr_res.timing_ms
        current_bgr = sr_res.img_bgr
        current_mask = sr_res.mask
    else:
        current_bgr = enhanced_lighting_bgr
        current_mask = cropped_mask
        timings["6_super_resolution"] = 0.0

    # Step 7: Background Cleanup
    bg_res = cleanup_background(
        current_bgr,
        current_mask,
        mask_confidence=mask_confidence,
        style=bg_style,
    )
    timings["7_background_cleanup"] = bg_res.timing_ms
    styled_bgr = bg_res.img_bgr

    # Step 8: Standardise (1080x1080 and 400x400)
    std_res = standardise_outputs(styled_bgr)
    timings["8_standardise"] = std_res.timing_ms
    master_bgr = std_res.master_1080_bgr

    # Step 9: Fidelity Guardrail (Evaluated against original craft photo)
    fidelity_res = evaluate_fidelity_guardrail(
        original_bgr=cropped_bgr,
        enhanced_bgr=master_bgr,
        mask=cv2.resize(current_mask, (1080, 1080), interpolation=cv2.INTER_NEAREST),
        delta_e_threshold=delta_e_threshold,
        edge_ssim_threshold=edge_ssim_threshold,
        clip_sim_threshold=clip_sim_threshold,
    )
    timings["9_fidelity_guardrail"] = fidelity_res.timing_ms

    final_master_bgr = fidelity_res.reverted_img_bgr

    # If guardrail reverted, re-encode standard outputs to preserve the reverted pixels
    if fidelity_res.auto_reverted:
        final_std = standardise_outputs(final_master_bgr)
        master_jpeg = final_std.master_jpeg_bytes
        master_webp = final_std.master_webp_bytes
        thumb_jpeg = final_std.thumb_jpeg_bytes
        thumb_webp = final_std.thumb_webp_bytes
    else:
        master_jpeg = std_res.master_jpeg_bytes
        master_webp = std_res.master_webp_bytes
        thumb_jpeg = std_res.thumb_jpeg_bytes
        thumb_webp = std_res.thumb_webp_bytes

    total_latency_ms = (time.perf_counter() - t_pipeline_start) * 1000.0
    timings["total_latency"] = round(total_latency_ms, 2)

    enhancement_meta = {
        "pipeline_version": "2.0.0",
        "fidelity": fidelity_res.enhancement_meta,
        "quality_score": quality_res.score,
        "quality_issues": [i.to_dict() for i in quality_res.issues],
        "mask_confidence": mask_confidence,
        "background_style": bg_style,
        "background_replaced": bg_res.replaced,
        "super_res_applied": enable_super_res and (min(cropped_bgr.shape[:2]) < 800),
        "step_timings_ms": timings,
    }

    return PipelineOutput(
        master_jpeg_bytes=master_jpeg,
        master_webp_bytes=master_webp,
        thumb_jpeg_bytes=thumb_jpeg,
        thumb_webp_bytes=thumb_webp,
        quality_assessment=quality_res.to_dict(),
        fidelity_report=fidelity_res.enhancement_meta,
        step_timings_ms=timings,
        total_latency_ms=round(total_latency_ms, 2),
        enhancement_meta=enhancement_meta,
        auto_reverted=fidelity_res.auto_reverted,
    )
