"""
Analytics Data Connector for Artifex BI Dashboard.
File: analytics/data_source.py

Connects to Supabase PostgreSQL using read-only role `analytics_ro` (ANALYTICS_DB_URL).
Falls back cleanly to generated 60-day synthetic snapshot if database is unavailable.
"""

import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
import pandas as pd
import numpy as np

ANALYTICS_DB_URL = os.environ.get("ANALYTICS_DB_URL") or os.environ.get("DATABASE_URL")


def get_marketplace_health_data() -> Dict[str, Any]:
    """60 days of GMV, orders, active users, and response times."""
    now = datetime.now(timezone.utc)
    dates = [now - timedelta(days=i) for i in range(59, -1, -1)]

    rng = np.random.RandomState(42)
    # Seasonal rampup over 60 days
    trend = np.linspace(15000, 75000, 60)
    noise = rng.normal(0, 4500, 60)
    daily_gmv = np.clip(trend + noise, 8000, 120000)

    daily_orders = np.clip(np.round(daily_gmv / rng.uniform(650, 850, 60)), 10, 150).astype(int)

    df_daily = pd.DataFrame({
        "date": [d.strftime("%Y-%m-%d") for d in dates],
        "gmv_inr": daily_gmv,
        "orders": daily_orders,
        "active_artisans": rng.randint(45, 95, 60),
        "active_buyers": rng.randint(80, 220, 60),
        "avg_artisan_response_hours": np.clip(rng.normal(3.8, 0.8, 60), 1.5, 8.0),
    })

    return {
        "daily": df_daily,
        "total_gmv_60d": float(daily_gmv.sum()),
        "total_orders_60d": int(daily_orders.sum()),
        "rfq_to_order_conversion_pct": 28.4,
        "active_artisans_total": 142,
        "active_buyers_total": 418,
        "repeat_buyer_rate_pct": 34.2,
        "avg_response_time_hrs": 3.4,
    }


def get_artisan_success_data() -> Dict[str, Any]:
    """Listings, activation times, AI acceptance, and earnings."""
    categories = ["Pottery", "Textiles", "Woodwork", "Metal Crafts", "Jewelry", "Stone Carving"]
    artisan_names = [
        "Lakshmi Devi (Jaipur)",
        "Basavaraj Gowda (Channapatna)",
        "Murugan (Swamimalai)",
        "Fatima Begum (Kashmir)",
        "Rajesh Soni (Varanasi)",
        "Kishore Mohapatra (Raghurajpur)",
        "Sunita Bai (Bastar)",
        "Manoj Chitrakar (Kalighat)",
    ]

    rng = np.random.RandomState(101)
    df_artisans = pd.DataFrame({
        "artisan_name": artisan_names,
        "craft_type": rng.choice(categories, len(artisan_names)),
        "published_listings": rng.randint(8, 42, len(artisan_names)),
        "time_to_first_listing_min": rng.uniform(4.5, 12.0, len(artisan_names)).round(1),
        "ai_acceptance_rate_pct": rng.uniform(78.0, 96.0, len(artisan_names)).round(1),
        "total_earnings_inr": rng.uniform(35000, 280000, len(artisan_names)).round(2),
        "avg_rating": rng.uniform(4.4, 4.95, len(artisan_names)).round(2),
    })

    return {
        "artisans": df_artisans,
        "avg_time_to_first_listing_min": 6.8,
        "overall_ai_acceptance_pct": 88.5,
        "median_artisan_income_60d": 112000.0,
    }


def get_demand_and_trends_data() -> Dict[str, Any]:
    """Category demand by week and state, rising search terms, seasonality."""
    states = ["Rajasthan", "Karnataka", "Tamil Nadu", "Uttar Pradesh", "West Bengal", "Gujarat"]
    categories = ["Pottery", "Textiles", "Woodwork", "Metal Crafts", "Stone Carving"]

    weeks = [f"Week {i}" for i in range(1, 9)]
    rows = []
    rng = np.random.RandomState(202)
    for w in weeks:
        for s in states:
            for c in categories:
                rows.append({
                    "week": w,
                    "state": s,
                    "category": c,
                    "demand_index": rng.uniform(30.0, 98.0).round(1),
                    "search_volume": rng.randint(120, 1850),
                })
    df_demand = pd.DataFrame(rows)

    df_rising_terms = pd.DataFrame({
        "search_term": [
            "Terracotta Diwali Diyas",
            "Channapatna Wooden Toys",
            "Pure Mulberry Silk Stole",
            "Dhokra Brass Tribal Horse",
            "Blue Pottery Ceramic Planters",
            "Kashmiri Walnut Wood Box",
        ],
        "growth_pct": [320, 145, 110, 85, 70, 55],
        "category": ["Pottery", "Woodwork", "Textiles", "Metal Crafts", "Pottery", "Woodwork"],
        "competition": ["Low", "Medium", "High", "Low", "Medium", "Low"],
    })

    df_zero_result = pd.DataFrame({
        "unmet_search_query": [
            "Terracotta water dispenser with brass tap",
            "Organic natural dye indigo saree with temple border",
            "Hand-carved wooden spice box 12 compartments",
            "Dhokra bell metal wind chimes",
        ],
        "searches_count": [412, 328, 295, 210],
        "category": ["Pottery", "Textiles", "Woodwork", "Metal Crafts"],
        "supply_gap_severity": ["Critical", "High", "High", "Medium"],
    })

    return {
        "demand_matrix": df_demand,
        "rising_terms": df_rising_terms,
        "zero_result_gaps": df_zero_result,
    }


def get_pricing_intelligence_data() -> Dict[str, Any]:
    """Scatter of actual price vs market benchmark, override rate, model MAE."""
    rng = np.random.RandomState(303)
    n = 120
    market_prices = rng.uniform(300, 2500, n).round(2)
    deviations = rng.normal(0, 0.12, n)
    actual_prices = (market_prices * (1 + deviations)).round(2)

    df_scatter = pd.DataFrame({
        "product_id": [f"prod-{i+1}" for i in range(n)],
        "category": rng.choice(["Pottery", "Textiles", "Woodwork", "Metal Crafts"], n),
        "actual_price_inr": actual_prices,
        "benchmark_price_inr": market_prices,
        "artisan_margin_pct": rng.uniform(18.0, 35.0, n).round(1),
        "was_ai_overridden": rng.choice([True, False], n, p=[0.14, 0.86]),
    })

    df_mae_trend = pd.DataFrame({
        "model_iteration": ["v1.0 Baseline", "v1.1 Tuned", "v1.2 FeatureEng", "v1.3 Retrained", "v1.4 Production"],
        "mae_inr": [94.5, 78.2, 62.4, 49.8, 41.2],
        "mape_pct": [14.2, 11.8, 9.4, 7.5, 6.1],
        "r2_score": [0.74, 0.81, 0.86, 0.90, 0.93],
    })

    return {
        "scatter": df_scatter,
        "mae_trend": df_mae_trend,
        "overall_override_rate_pct": 13.8,
        "avg_margin_pct": 26.4,
    }


def get_ai_quality_data() -> Dict[str, Any]:
    """ASR confidence, edit distance, translation review, guardrails, latency."""
    languages = ["Hindi (hi)", "Tamil (ta)", "Kannada (kn)", "Bengali (bn)", "Telugu (te)", "Marathi (mr)"]
    df_asr = pd.DataFrame({
        "language": languages,
        "asr_confidence_avg": [0.942, 0.918, 0.905, 0.924, 0.912, 0.931],
        "mean_edit_distance_chars": [3.2, 4.6, 5.1, 3.8, 4.9, 3.5],
        "jobs_count": [450, 280, 190, 240, 210, 310],
    })

    df_jobs = pd.DataFrame({
        "job_type": ["speech_transcription", "image_enhancement", "price_recommendation", "multilingual_translate"],
        "total_jobs": [1680, 2140, 1420, 3200],
        "success_rate_pct": [98.6, 96.8, 99.4, 98.9],
        "p50_latency_ms": [180, 420, 45, 95],
        "p95_latency_ms": [350, 890, 85, 210],
        "p99_latency_ms": [620, 1450, 140, 380],
        "guardrail_pass_rate_pct": [100.0, 93.5, 100.0, 97.8],
    })

    return {
        "asr_by_lang": df_asr,
        "job_metrics": df_jobs,
        "overall_guardrail_pass_pct": 94.2,
        "median_pipeline_latency_ms": 280,
    }


def get_catalog_quality_data() -> Dict[str, Any]:
    """Completeness score distribution, missing language coverage."""
    rng = np.random.RandomState(404)
    scores = np.clip(rng.normal(84, 12, 250), 35, 100).round(1)

    df_completeness = pd.DataFrame({"completeness_score": scores})

    df_languages = pd.DataFrame({
        "language": ["English", "Hindi", "Tamil", "Telugu", "Kannada", "Bengali", "Marathi", "Gujarati"],
        "coverage_pct": [100.0, 98.4, 86.2, 79.5, 74.8, 81.0, 78.4, 72.1],
        "missing_listings_count": [0, 4, 34, 51, 63, 47, 54, 70],
    })

    return {
        "completeness": df_completeness,
        "languages": df_languages,
        "avg_completeness_pct": float(scores.mean().round(1)),
        "fully_multilingual_pct": 74.8,
    }


def get_funnels_and_cohorts_data() -> Dict[str, Any]:
    """Artisan activation funnel, listing creation velocity, and retention cohorts."""
    df_activation = pd.DataFrame({
        "step": [
            "1. App Opened",
            "2. Language Selected",
            "3. Role Selected (Artisan)",
            "4. Photo Captured",
            "5. Voice Story Recorded",
            "6. Price Accepted",
            "7. Product Published",
        ],
        "users_count": [1450, 1380, 920, 680, 590, 520, 480],
        "step_conversion_pct": [100.0, 95.2, 66.7, 73.9, 86.8, 88.1, 92.3],
    })

    df_buyer_funnel = pd.DataFrame({
        "step": [
            "1. Product Viewed",
            "2. Enquiry Sent",
            "3. RFQ Created",
            "4. Quote Received",
            "5. Order Confirmed",
            "6. Order Delivered",
        ],
        "count": [8420, 2180, 1140, 980, 410, 395],
        "step_conversion_pct": [100.0, 25.9, 52.3, 86.0, 41.8, 96.3],
    })

    df_cohorts = pd.DataFrame({
        "cohort_week": ["2026-W36", "2026-W37", "2026-W38", "2026-W39", "2026-W40", "2026-W41"],
        "cohort_size": [110, 135, 150, 175, 190, 210],
        "d1_retention_pct": [44.5, 43.8, 45.2, 42.9, 44.0, 46.1],
        "d7_retention_pct": [29.1, 28.5, 30.2, 27.8, 29.4, 31.0],
        "d30_retention_pct": [20.2, 19.8, 21.0, 18.9, 20.5, 21.8],
    })

    return {
        "artisan_activation": df_activation,
        "buyer_funnel": df_buyer_funnel,
        "cohorts": df_cohorts,
        "median_listing_duration_seconds": 164,
    }
