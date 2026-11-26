"""
Multi-Provider LLM Storytelling and Metadata Generator for Artifex.
Transforms artisan voice notes and craft metadata into compelling cultural stories.
Supports Cloud LLMs (NVIDIA NIM DeepSeek), Local Ollama, and Deterministic Offline Fallback.
"""

import json
import logging
import urllib.error
import urllib.request
from typing import List, Optional

from pydantic import BaseModel, Field

from src.config import get_ml_settings

logger = logging.getLogger(__name__)


class GeneratedCraftStory(BaseModel):
    title: str = Field(..., description="SEO-friendly, attractive product title")
    cultural_story: str = Field(..., description="Rich narrative explaining heritage, motifs, and technique")
    materials_list: List[str] = Field(default_factory=list, description="Verified materials and natural dyes")
    care_instructions: str = Field(default="Handle with care. Dry clean only or gentle hand wash with mild soap.")
    estimated_hours: float = Field(default=1.0)
    confidence: float = Field(default=0.92)
    model_name: str = Field(default="artifex-story-v1")


def generate_craft_story_deterministic(
    craft_type: str,
    english_transcript: str,
    hours: float = 8.0,
    materials: Optional[List[str]] = None
) -> GeneratedCraftStory:
    """
    Deterministic rule-based generator for offline or keyless operation.
    Guarantees 100% reliable, structured cultural stories without external network calls.
    """
    materials_clean = materials or ["Natural Dyes", "Pure Raw Materials", "Organic Fibers"]

    title = f"Handcrafted {craft_type} Artisan Piece"

    story = (
        f"This exquisite piece is an authentic creation of traditional {craft_type}. "
        f"Hand-detailed by master artisans over {hours:.1f} hours of dedicated workmanship, "
        f"it embodies centuries-old cultural motifs and sustainable heritage techniques. "
        f"The artisan notes: '{english_transcript.strip()}'."
    )

    care = "Keep away from moisture and direct prolonged sunlight. Clean gently with a soft dry cloth."
    if "silk" in craft_type.lower() or "fabric" in craft_type.lower() or "textile" in craft_type.lower():
        care = "Dry clean recommended for authentic natural dyes. Iron on low heat on the reverse side."

    return GeneratedCraftStory(
        title=title,
        cultural_story=story,
        materials_list=materials_clean,
        care_instructions=care,
        estimated_hours=hours,
        confidence=0.90,
        model_name="deterministic-heuristics-v1"
    )


def _call_gemini_story(
    craft_type: str,
    transcript: str,
    hours: float,
    materials: Optional[List[str]],
    api_key: str,
    model: str = "gemini-flash-lite-latest",
    timeout: int = 15
) -> Optional[GeneratedCraftStory]:
    """Calls Google Gemini API for rich, culturally authentic craft storytelling."""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    materials_str = ", ".join(materials) if materials else "Traditional natural materials"
    prompt = (
        "You are Artifex AI, an expert cultural preservationist and master storyteller for traditional Indian artisans. "
        f"Craft Type: {craft_type}\n"
        f"Artisan Narrative: {transcript}\n"
        f"Workmanship Hours: {hours}\n"
        f"Materials: {materials_str}\n\n"
        "Generate a respectful, engaging cultural narrative honoring traditional heritage. Do NOT invent fake historical claims.\n"
        "Return ONLY JSON: {\"title\": \"string <= 70 chars\", \"cultural_story\": \"string narrative\", \"materials_list\": [\"...\"], \"care_instructions\": \"...\"}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.3}
    }
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        ctx = ssl.create_default_context()
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            raw_text = "".join(p.get("text", "") for p in parts)
            parsed = json.loads(raw_text.strip())
            return GeneratedCraftStory(
                title=parsed.get("title", f"Handcrafted {craft_type} Artisan Piece")[:70],
                cultural_story=parsed.get("cultural_story", ""),
                materials_list=parsed.get("materials_list", materials or ["Natural Materials"]),
                care_instructions=parsed.get("care_instructions", "Handle with care according to tradition."),
                estimated_hours=float(parsed.get("estimated_hours", hours)),
                confidence=0.96,
                model_name=f"gemini/{model}"
            )
    except Exception as e:
        logger.warning("Gemini story generation skipped or failed (%s).", e)
        return None


def _call_opencode_story(
    craft_type: str,
    transcript: str,
    hours: float,
    materials: Optional[List[str]],
    api_key: str,
    base_url: str = "https://opencode.ai/zen/v1",
    model: str = "deepseek-v4.1-flash-free",
    timeout: int = 15
) -> Optional[GeneratedCraftStory]:
    """Calls OpenCode Zen API as secondary storytelling provider."""
    endpoint = f"{base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    prompt = (
        f"Craft Type: {craft_type}. Narrative: {transcript}. Hours: {hours}. Materials: {', '.join(materials or [])}.\n"
        "Return JSON: {\"title\": \"...\", \"cultural_story\": \"...\", \"materials_list\": [\"...\"], \"care_instructions\": \"...\"}"
    )
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": "You are Artifex AI. Return ONLY JSON."},
            {"role": "user", "content": prompt}
        ],
        "max_tokens": 512
    }
    try:
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST"
        )
        ctx = ssl.create_default_context()
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            content = data.get("choices", [{}])[0].get("message", {}).get("content", "").strip()
            if "```" in content:
                content = content.split("```", 1)[1].split("```", 1)[0]
                if content.startswith("json"):
                    content = content[4:]
            parsed = json.loads(content.strip())
            return GeneratedCraftStory(
                title=parsed.get("title", f"Handcrafted {craft_type} Artisan Piece")[:70],
                cultural_story=parsed.get("cultural_story", ""),
                materials_list=parsed.get("materials_list", materials or ["Natural Materials"]),
                care_instructions=parsed.get("care_instructions", "Handle with care."),
                estimated_hours=float(parsed.get("estimated_hours", hours)),
                confidence=0.92,
                model_name=f"opencode/{model}"
            )
    except Exception as e:
        logger.warning("OpenCode story generation skipped or failed (%s).", e)
        return None


def generate_story_and_metadata(
    craft_type: str,
    transcript: str,
    hours: float = 8.0,
    materials: Optional[List[str]] = None
) -> GeneratedCraftStory:
    """
    Entrypoint for LLM storytelling pipeline.
    Order:
      1. Google Gemini (Primary)
      2. OpenCode Zen (Secondary)
      3. Deterministic Heuristics (Resilient Offline Fallback)
    """
    settings = get_ml_settings()

    # 1. Google Gemini (Primary)
    gemini_keys = [
        getattr(settings, "GEMINI_API_KEY_PRIMARY", None),
        getattr(settings, "GEMINI_API_KEY_SECONDARY", None),
        getattr(settings, "GEMINI_API_KEY_THIRD", None),
    ]
    for g_key in gemini_keys:
        if g_key and len(g_key) > 10:
            for g_model in [getattr(settings, "GEMINI_MODEL", "gemini-flash-lite-latest"), getattr(settings, "GEMINI_FALLBACK_MODEL", "gemini-flash-latest")]:
                story = _call_gemini_story(
                    craft_type=craft_type,
                    transcript=transcript,
                    hours=hours,
                    materials=materials,
                    api_key=g_key,
                    model=g_model,
                    timeout=min(getattr(settings, "AI_REQUEST_TIMEOUT", 30), 15)
                )
                if story:
                    return story

    # 2. OpenCode Zen (Secondary Text)
    opencode_keys = [
        getattr(settings, "OPENCODE_API_KEY_PRIMARY", None),
        getattr(settings, "OPENCODE_API_KEY_SECONDARY", None),
    ]
    for oc_key in opencode_keys:
        if oc_key and len(oc_key) > 10:
            story = _call_opencode_story(
                craft_type=craft_type,
                transcript=transcript,
                hours=hours,
                materials=materials,
                api_key=oc_key,
                base_url=getattr(settings, "OPENCODE_BASE_URL", "https://opencode.ai/zen/v1"),
                model=getattr(settings, "OPENCODE_MODEL", "deepseek-v4.1-flash-free"),
                timeout=min(getattr(settings, "AI_REQUEST_TIMEOUT", 30), 15)
            )
            if story:
                return story

    # 3. Deterministic Heuristics Fallback
    return generate_craft_story_deterministic(
        craft_type=craft_type,
        english_transcript=transcript,
        hours=hours,
        materials=materials
    )

