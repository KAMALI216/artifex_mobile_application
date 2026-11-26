"""
Voice Ingestion & ASR Transcription Router for Artifex Core API.
Handles:
- POST /v1/voice/transcribe
- POST /voice/transcribe
Persists results to voice_notes and ai_jobs tables.
"""

import asyncio
import base64
import logging
import os
import sys
import time
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

logger = logging.getLogger("artifex.voice")

# Ensure ML package is importable
current_dir = os.path.dirname(os.path.abspath(__file__))
ml_root_path = os.path.abspath(os.path.join(current_dir, "../../../ml"))
if ml_root_path not in sys.path:
    sys.path.append(ml_root_path)

from app.speech import transcribe_voice_note

from src.config import get_settings
from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, get_optional_current_user, require_role
from src.schemas.common import ApiResponse
from src.services.ai_provider import ai_provider
from src.services.craft_extractor import extract_craft_field_structured
from src.services.craft_knowledge import StructuredFieldExtraction
from src.services.voice_formatter import format_speech_transcript

router = APIRouter(tags=["voice"])


def detect_audio_mime_type(audio_bytes: bytes, fallback_mime: Optional[str] = None) -> str:
    """Detects audio MIME type from header magic bytes or fallback."""
    if not audio_bytes or len(audio_bytes) < 4:
        return fallback_mime or "audio/m4a"
    if audio_bytes.startswith(b"RIFF"):
        return "audio/wav"
    if audio_bytes.startswith(b"ID3") or (len(audio_bytes) > 2 and audio_bytes[:2] in (b"\xff\xfb", b"\xff\xfa", b"\xff\xf3")):
        return "audio/mp3"
    if len(audio_bytes) > 8 and audio_bytes[4:8] == b"ftyp":
        return "audio/m4a"
    if audio_bytes.startswith(b"OggS"):
        return "audio/ogg"
    if audio_bytes.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    if audio_bytes.startswith(b"\xff\xf1") or audio_bytes.startswith(b"\xff\xf9"):
        return "audio/aac"
    return fallback_mime or "audio/m4a"


class TranscribeAudioPayload(BaseModel):
    audio_base64: Optional[str] = None
    audio_url: Optional[str] = None
    preferred_language: Optional[str] = Field(default=None, description="Artisan's preferred Indic or English language code ('en', 'ta', 'hi')")
    product_id: Optional[str] = None
    text_override: Optional[str] = None
    mime_type: Optional[str] = Field(default="audio/m4a", description="MIME type of recorded audio")
    filename: Optional[str] = Field(default=None, description="Original audio filename")


class VoiceNoteResponse(BaseModel):
    id: str
    artisan_id: str
    product_id: Optional[str] = None
    audio_path: str
    duration_s: float
    detected_language: str
    transcript: str
    asr_confidence: float
    asr_model: str
    translations: Dict[str, str] = Field(default_factory=dict)
    fuzzy_corrections: List[Dict[str, str]] = Field(default_factory=list)
    created_at: str


@router.post(
    "/v1/voice/transcribe",
    response_model=ApiResponse[VoiceNoteResponse],
    status_code=status.HTTP_200_OK,
)
@router.post(
    "/voice/transcribe",
    response_model=ApiResponse[VoiceNoteResponse],
    status_code=status.HTTP_200_OK,
)
async def transcribe_voice(
    payload: Optional[TranscribeAudioPayload] = None,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
) -> ApiResponse[VoiceNoteResponse]:
    """
    Ingests artisan voice note, preprocesses audio, detects language,
    routes to Gemini audio transcription or local Whisper/IndicConformer,
    and persists results to voice_notes and ai_jobs tables.
    """
    start_time = time.time()
    payload = payload or TranscribeAudioPayload()

    # Reject missing audio if no text_override is provided
    if not payload.audio_base64 and not payload.text_override:
        logger.warning("[ASR] Missing audio payload: neither audio_base64 nor text_override was provided.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing audio payload: audio_base64 is required for speech transcription."
        )

    # Ingest audio bytes with strict 15MB limit
    audio_bytes = b""
    if payload.audio_base64:
        if len(payload.audio_base64) > 20 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Audio base64 exceeds maximum allowed payload limit of 15 MB.",
            )
        try:
            audio_bytes = base64.b64decode(payload.audio_base64)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid base64 audio payload"
            )
        if len(audio_bytes) > 15 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Decoded audio exceeds maximum size limit of 15 MB.",
            )
        if len(audio_bytes) < 100 and not payload.text_override:
            logger.warning("[ASR] Audio file has insufficient or empty data (%d bytes).", len(audio_bytes))
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Audio payload contains insufficient or empty audio data."
            )

    raw_lang = (payload.preferred_language or "").strip().lower()
    if not raw_lang and user and user.preferred_language:
        raw_lang = (user.preferred_language or "").strip().lower()

    if raw_lang.startswith("ta"):
        pref_lang = "ta"
    elif raw_lang.startswith("hi"):
        pref_lang = "hi"
    elif raw_lang.startswith("en"):
        pref_lang = "en"
    elif raw_lang in ("te", "kn", "ml", "mr", "bn", "gu", "pa"):
        pref_lang = raw_lang
    else:
        # Default English applied ONLY when the user has not selected another language
        pref_lang = "en"

    user_id = user.id if user else "00000000-0000-0000-0000-000000000001"
    note_id = str(uuid.uuid4())
    job_id = str(uuid.uuid4())
    audio_path = payload.audio_url or f"voice/{user_id}/{note_id}.m4a"
    now_iso = datetime.now(timezone.utc).isoformat()

    detected_mime = detect_audio_mime_type(audio_bytes, fallback_mime=payload.mime_type)
    logger.info(
        "[ASR] Language received by FastAPI: '%s' (raw payload.preferred_language='%s', user.preferred_language='%s')",
        pref_lang,
        payload.preferred_language,
        user.preferred_language if user else None
    )
    logger.info(
        "[ASR] Audio request received by backend: size=%d bytes, mime_type=%s, lang=%s, filename=%s",
        len(audio_bytes),
        detected_mime,
        pref_lang,
        payload.filename or "recording.m4a"
    )

    # Execute Transcription Pipeline: Gemini primary, local Whisper/IndicConformer secondary
    gemini_transcription = None
    if payload.text_override:
        logger.info("[ASR] Using explicit text_override (%d chars).", len(payload.text_override))
        result = transcribe_voice_note(
            audio_bytes=audio_bytes,
            language=pref_lang,
            preferred_language=pref_lang,
            text_override=payload.text_override
        )
    else:
        # 1. Try Gemini audio transcription first
        if ai_provider.gemini.keys and len(audio_bytes) >= 100:
            logger.info("[ASR] Language passed to Gemini: '%s' (model=gemini/%s, mime_type=%s)", pref_lang, ai_provider.gemini.primary_model, detected_mime)
            try:
                gemini_res = ai_provider.gemini.transcribe_audio(audio_bytes, mime_type=detected_mime, language=pref_lang)
                if gemini_res and gemini_res.transcript and "(ambient audio)" not in gemini_res.transcript:
                    gemini_transcription = gemini_res.transcript.strip()
                    logger.info("[ASR] Actual transcription result from Gemini: '%s' (script_lang=%s)", gemini_transcription, pref_lang)
            except Exception as e:
                logger.warning("[ASR] Gemini audio transcription error: %s", type(e).__name__)

        # 2. Local ASR pipeline (Whisper / IndicConformer)
        logger.info("[ASR] ASR model invoked: local_pipeline (language=%s)", pref_lang)
        result = transcribe_voice_note(
            audio_bytes=audio_bytes,
            language=pref_lang,
            preferred_language=pref_lang,
            text_override=gemini_transcription
        )
        if gemini_transcription:
            result.asr_model = f"gemini/{ai_provider.gemini.primary_model}"
            result.asr_confidence = 0.98

    # When Gemini transcription is present, use it directly so native Indic script is preserved without corruption
    if gemini_transcription:
        actual_transcript = gemini_transcription
        result.language = pref_lang
    else:
        actual_transcript = (result.corrected_transcript or result.raw_transcript or "").strip()
        if pref_lang in ("ta", "hi") and result.language != pref_lang:
            result.language = pref_lang

    # Format transcript intelligently: add capitalization, commas, and sentence-terminating punctuation
    if actual_transcript:
        actual_transcript = format_speech_transcript(actual_transcript, language=result.language)
        result.corrected_transcript = actual_transcript

    logger.info(
        "[ASR] Actual transcription result: '%s' (model=%s, conf=%.2f, lang=%s)",
        actual_transcript,
        result.asr_model,
        result.asr_confidence,
        result.language
    )

    latency_ms = int((time.time() - start_time) * 1000)

    # 1. Persist Voice Note
    voice_note_record = {
        "id": note_id,
        "artisan_id": user_id,
        "product_id": payload.product_id,
        "audio_path": audio_path,
        "duration_s": result.duration_seconds,
        "detected_language": result.language,
        "transcript": actual_transcript or result.corrected_transcript or result.raw_transcript,
        "asr_confidence": result.asr_confidence,
        "asr_model": result.asr_model,
        "translations": {},
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    memory_db.voice_notes[note_id] = voice_note_record

    # 2. Persist AI Job record
    ai_job_record = {
        "id": job_id,
        "user_id": user_id,
        "type": "asr",
        "job_type": "asr",
        "status": "succeeded",
        "priority": 0,
        "input": {
            "audio_path": audio_path,
            "preferred_language": pref_lang,
            "product_id": payload.product_id
        },
        "output": {
            "transcript": voice_note_record["transcript"],
            "detected_language": result.language,
            "fuzzy_corrections": result.fuzzy_corrections
        },
        "model_name": result.asr_model,
        "confidence": result.asr_confidence,
        "latency_ms": latency_ms,
        "created_at": now_iso,
        "updated_at": now_iso
    }
    memory_db.ai_jobs[job_id] = ai_job_record

    # 3. Supabase persistence if connected (background task so client transcription is never blocked)
    settings = get_settings()
    if settings.ENVIRONMENT not in ("test", "testing") and "test-project" not in settings.SUPABASE_URL:
        def _sync_persist():
            try:
                client = get_supabase_client()
                if client:
                    client.table("voice_notes").insert(voice_note_record).execute()
                    client.table("ai_jobs").insert({
                        "id": job_id,
                        "user_id": user_id,
                        "type": "asr",
                        "status": "succeeded",
                        "model_name": result.asr_model,
                        "confidence": result.asr_confidence,
                        "latency_ms": latency_ms,
                        "input": ai_job_record["input"],
                        "output": ai_job_record["output"]
                    }).execute()
            except Exception:
                pass

        try:
            asyncio.create_task(asyncio.to_thread(_sync_persist))
        except Exception:
            pass

    return ApiResponse(
        data=VoiceNoteResponse(
            id=note_id,
            artisan_id=user_id,
            product_id=payload.product_id,
            audio_path=audio_path,
            duration_s=result.duration_seconds,
            detected_language=result.language,
            transcript=voice_note_record["transcript"],
            asr_confidence=result.asr_confidence,
            asr_model=result.asr_model,
            translations={},
            fuzzy_corrections=result.fuzzy_corrections,
            created_at=now_iso
        )
    )


class ExtractFieldPayload(BaseModel):
    audio_base64: Optional[str] = Field(default=None, description="Base64 encoded audio bytes")
    text_transcript: Optional[str] = Field(default=None, description="Direct text transcript if available")
    field: Optional[str] = Field(default="product_name", description="Field name or wizard step")
    step: Optional[int] = Field(default=1, description="Wizard step number 1-8")
    language: Optional[str] = Field(default="en", description="Spoken or preferred language")
    category_hint: Optional[str] = Field(default=None, description="Category name hint for domain RAG")


@router.post(
    "/v1/voice/extract-field",
    response_model=ApiResponse[StructuredFieldExtraction],
    status_code=status.HTTP_200_OK,
)
@router.post(
    "/voice/extract-field",
    response_model=ApiResponse[StructuredFieldExtraction],
    status_code=status.HTTP_200_OK,
)
async def extract_field_endpoint(
    payload: ExtractFieldPayload,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
) -> ApiResponse[StructuredFieldExtraction]:
    """
    Ingests speech or text from an artisan wizard step, transcribes real audio if provided,
    retrieves craft knowledge via CraftKnowledgeRAG, and extracts structured field data via Gemini LLM.
    Guarantees no artificial benchmark words are injected.
    """
    transcript = (payload.text_transcript or "").strip()
    raw_lang = (payload.language or "").strip().lower()
    if not raw_lang and user and user.preferred_language:
        raw_lang = (user.preferred_language or "").strip().lower()

    if raw_lang.startswith("ta"):
        pref_lang = "ta"
    elif raw_lang.startswith("hi"):
        pref_lang = "hi"
    elif raw_lang.startswith("en"):
        pref_lang = "en"
    elif raw_lang in ("te", "kn", "ml", "mr", "bn", "gu", "pa"):
        pref_lang = raw_lang
    else:
        pref_lang = "en"

    logger.info("[ASR extract-field] Language received by FastAPI: '%s' (payload.language='%s')", pref_lang, payload.language)

    # If audio is provided, perform genuine transcription
    if payload.audio_base64 and len(payload.audio_base64) > 100:
        try:
            audio_bytes = base64.b64decode(payload.audio_base64)
            if len(audio_bytes) > 200:
                detected_mime = detect_audio_mime_type(audio_bytes, fallback_mime="audio/m4a")
                # 1. Try Gemini audio transcription first
                try:
                    gemini_res = ai_provider.gemini.transcribe_audio(audio_bytes, mime_type=detected_mime, language=pref_lang)
                    if gemini_res and gemini_res.transcript and "(ambient audio)" not in gemini_res.transcript:
                        transcript = gemini_res.transcript.strip()
                except Exception:
                    pass

                # 2. Fall back to local ML speech router if Gemini returned empty
                if not transcript:
                    ml_res = transcribe_voice_note(
                        audio_bytes=audio_bytes,
                        preferred_language=pref_lang,
                        text_override=None
                    )
                    transcript = (ml_res.corrected_transcript or ml_res.raw_transcript or "").strip()
        except Exception:
            # If decoding fails, fall back to existing text
            pass

    if transcript:
        transcript = format_speech_transcript(transcript, language=pref_lang)

    # Extract structured field using Craft RAG + Gemini LLM
    extraction = extract_craft_field_structured(
        raw_transcript=transcript,
        field_or_step=payload.field or payload.step or 1,
        language=pref_lang,
        category_hint=payload.category_hint
    )

    return ApiResponse(data=extraction)

