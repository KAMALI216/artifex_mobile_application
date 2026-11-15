"""
Locust Performance Load Test for Artifex Hybrid Multilingual & Visual Search.
Tests search p95 latency on seeded handicraft catalog.
Target SLA: p95 < 400ms.
"""

import base64
import random
from locust import HttpUser, between, task

SAMPLE_QUERIES = [
    # English text queries
    "terracotta vase",
    "jaipur blue pottery",
    "kanchipuram silk saree",
    "channapatna wooden toys",
    "dhokra bell metal",
    "decorative wall plate",
    "handcrafted pot",
    "pure silk",
    # Hindi text queries (testing multilingual cross-lingual matching)
    "टेराकोटा कलश",
    "ब्लू पॉटरी",
    "रेशम साड़ी",
    "लकड़ी के खिलौने",
    "हस्तशिल्प",
    "काली मिट्टी",
    # Craft clusters
    "Gorakhpur",
    "Jaipur",
    "Kanchipuram",
    "Karnataka",
    "Bihar",
]

SAMPLE_IMAGE_BASE64 = base64.b64encode(b"SAMPLE_CRAFT_PHOTO_BYTES_FOR_LOCUST_LOAD_TEST_1234567890").decode("utf-8")


class ArtifexSearchUser(HttpUser):
    wait_time = between(0.1, 0.5)

    @task(5)
    def search_text_query(self):
        query = random.choice(SAMPLE_QUERIES)
        sort_order = random.choice(["relevance", "price_asc", "price_desc", "rating", "newest"])
        self.client.get(
            f"/api/v1/catalog/search?q={query}&sort={sort_order}&page_size=20",
            name="/catalog/search?q=[text]",
        )

    @task(3)
    def search_filtered_query(self):
        query = random.choice(SAMPLE_QUERIES[:6])
        min_p = random.choice([200, 500, 1000])
        max_p = min_p + random.choice([500, 2000, 5000])
        self.client.get(
            f"/api/v1/catalog/search?q={query}&min_price={min_p}&max_price={max_p}&page_size=20",
            name="/catalog/search?q=[filtered]",
        )

    @task(2)
    def search_visual_query(self):
        self.client.get(
            f"/api/v1/catalog/search?image_base64={SAMPLE_IMAGE_BASE64}&page_size=20",
            name="/catalog/search?image_base64=[visual]",
        )

    @task(2)
    def search_suggestions(self):
        prefix = random.choice(["ter", "mad", "sil", "woo", "blu", "कल", "हस"])
        self.client.get(
            f"/api/v1/catalog/suggestions?q={prefix}",
            name="/catalog/suggestions",
        )

    @task(1)
    def compare_products(self):
        self.client.get(
            "/api/v1/catalog/compare?ids=prod-pub-1,prod-pub-2",
            name="/catalog/compare",
        )
