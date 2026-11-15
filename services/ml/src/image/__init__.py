"""
Artifex AI Image Studio Package.
"""

from src.image.background import cleanup_background
from src.image.enhancer import enhance_product_image
from src.image.fidelity import FidelityGuardrailResult, FidelityReport, evaluate_fidelity, evaluate_fidelity_guardrail
from src.image.geometry import auto_crop_and_align
from src.image.ingest import ingest_image
from src.image.lighting import enhance_lighting
from src.image.pipeline import PipelineOutput, run_image_studio_pipeline
from src.image.quality import QualityAssessmentResult, QualityIssue, assess_quality
from src.image.segmentation import segment_subject
from src.image.standardise import standardise_outputs
from src.image.super_res import super_resolve

__all__ = [
    "ingest_image",
    "assess_quality",
    "QualityIssue",
    "QualityAssessmentResult",
    "segment_subject",
    "auto_crop_and_align",
    "enhance_lighting",
    "super_resolve",
    "cleanup_background",
    "standardise_outputs",
    "evaluate_fidelity_guardrail",
    "evaluate_fidelity",
    "FidelityGuardrailResult",
    "FidelityReport",
    "run_image_studio_pipeline",
    "PipelineOutput",
    "enhance_product_image",
]
