"""
Quality Assessment Step for Artifex AI Image Studio.
Calculates 0-100 score and maps issues to icons for low-literacy text-free UI.
"""

import time
from typing import Dict, List

import cv2
import numpy as np


class QualityIssue:
    def __init__(self, key: str, label: str, icon: str, severity: str = "warning"):
        self.key = key
        self.label = label
        self.icon = icon
        self.severity = severity

    def to_dict(self) -> Dict[str, str]:
        return {
            "key": self.key,
            "label": self.label,
            "icon": self.icon,
            "severity": self.severity,
        }


class QualityAssessmentResult:
    def __init__(
        self,
        score: int,
        blur_score: float,
        exposure_score: float,
        noise_score: float,
        resolution_score: float,
        glare_score: float,
        issues: List[QualityIssue],
        metrics: Dict[str, float],
        timing_ms: float,
    ):
        self.score = score
        self.blur_score = blur_score
        self.exposure_score = exposure_score
        self.noise_score = noise_score
        self.resolution_score = resolution_score
        self.glare_score = glare_score
        self.issues = issues
        self.metrics = metrics
        self.timing_ms = timing_ms

    def to_dict(self) -> Dict:
        return {
            "score": self.score,
            "subscores": {
                "blur": round(self.blur_score, 1),
                "exposure": round(self.exposure_score, 1),
                "noise": round(self.noise_score, 1),
                "resolution": round(self.resolution_score, 1),
                "glare": round(self.glare_score, 1),
            },
            "issues": [issue.to_dict() for issue in self.issues],
            "metrics": self.metrics,
            "timing_ms": self.timing_ms,
        }


def assess_quality(img_bgr: np.ndarray) -> QualityAssessmentResult:
    """
    Evaluates blur, exposure, noise, resolution, and glare.
    Maps detected faults to icons for text-free mobile UI.
    """
    t_start = time.perf_counter()
    h, w = img_bgr.shape[:2]
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)

    # 1. Blur Assessment (Variance of Laplacian)
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    # < 80 is blurry, >= 250 is very sharp
    blur_score = min(100.0, max(0.0, (laplacian_var / 250.0) * 100.0))

    # 2. Exposure Assessment (Histogram Clipping)
    hist = cv2.calcHist([gray], [0], None, [256], [0, 256]).flatten()
    total_pixels = float(h * w)
    shadow_clip = float(np.sum(hist[:15])) / total_pixels
    highlight_clip = float(np.sum(hist[240:])) / total_pixels
    mean_brightness = float(np.mean(gray))

    # Ideal brightness: 90 - 170
    brightness_dev = abs(mean_brightness - 130.0) / 130.0
    exposure_penalty = (shadow_clip * 40.0) + (highlight_clip * 40.0) + (brightness_dev * 40.0)
    exposure_score = min(100.0, max(0.0, 100.0 - exposure_penalty))

    # 3. Noise Assessment (High-frequency residual variance)
    blurred = cv2.GaussianBlur(gray, (5, 5), 1.0)
    noise_residual = np.abs(gray.astype(np.float32) - blurred.astype(np.float32))
    noise_est = float(np.mean(noise_residual))
    # noise_est < 2.0 is clean, > 10.0 is noisy
    noise_score = min(100.0, max(0.0, 100.0 - (noise_est * 8.0)))

    # 4. Resolution Assessment (Target >= 800px on short side)
    min_dim = min(h, w)
    if min_dim >= 1080:
        resolution_score = 100.0
    elif min_dim >= 800:
        resolution_score = 85.0 + ((min_dim - 800) / 280.0) * 15.0
    else:
        resolution_score = max(20.0, (min_dim / 800.0) * 80.0)

    # 5. Glare Assessment (Specular highlights in LAB space)
    lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
    l_channel = lab[:, :, 0]
    glare_pixels = np.sum(l_channel > 245)
    glare_ratio = float(glare_pixels) / total_pixels
    glare_score = min(100.0, max(0.0, 100.0 - (glare_ratio * 400.0)))

    # 6. Cluttered Background Assessment (Edge density in 15% outer border)
    border_mask = np.ones((h, w), dtype=bool)
    inset_y = int(h * 0.15)
    inset_x = int(w * 0.15)
    border_mask[inset_y : h - inset_y, inset_x : w - inset_x] = False
    canny = cv2.Canny(gray, 50, 150)
    border_edge_density = float(np.sum(canny[border_mask] > 0)) / float(np.sum(border_mask))

    # Composite 0-100 Score
    composite_score = int(
        round(
            0.30 * blur_score
            + 0.25 * exposure_score
            + 0.15 * noise_score
            + 0.15 * resolution_score
            + 0.15 * glare_score
        )
    )

    # Map Faults to UI Icons
    issues: List[QualityIssue] = []

    if mean_brightness < 75.0 or shadow_clip > 0.20:
        issues.append(
            QualityIssue(
                key="too_dark",
                label="कम रोशनी (Too Dark)",
                icon="🌙",
                severity="critical" if mean_brightness < 50 else "warning",
            )
        )

    if glare_ratio > 0.04 or highlight_clip > 0.15:
        issues.append(
            QualityIssue(
                key="glare",
                label="तेज़ चमक (Glare / Too Bright)",
                icon="☀️",
                severity="warning",
            )
        )

    if laplacian_var < 90.0:
        issues.append(
            QualityIssue(
                key="blurry",
                label="धुंधला चित्र (Blurry)",
                icon="💨",
                severity="critical" if laplacian_var < 45 else "warning",
            )
        )

    if min_dim < 600:
        issues.append(
            QualityIssue(
                key="low_resolution",
                label="छोटा चित्र (Low Resolution)",
                icon="📐",
                severity="warning",
            )
        )

    if border_edge_density > 0.035:
        issues.append(
            QualityIssue(
                key="cluttered_background",
                label="अव्यवस्थित पृष्ठभूमि (Cluttered Background)",
                icon="📦",
                severity="warning",
            )
        )

    t_elapsed_ms = (time.perf_counter() - t_start) * 1000.0

    return QualityAssessmentResult(
        score=composite_score,
        blur_score=blur_score,
        exposure_score=exposure_score,
        noise_score=noise_score,
        resolution_score=resolution_score,
        glare_score=glare_score,
        issues=issues,
        metrics={
            "laplacian_variance": round(laplacian_var, 2),
            "mean_brightness": round(mean_brightness, 2),
            "shadow_clip_ratio": round(shadow_clip, 4),
            "highlight_clip_ratio": round(highlight_clip, 4),
            "glare_ratio": round(glare_ratio, 4),
            "noise_residual": round(noise_est, 2),
            "border_edge_density": round(border_edge_density, 4),
        },
        timing_ms=round(t_elapsed_ms, 2),
    )
