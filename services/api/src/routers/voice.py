"""
Voice Ingestion & ASR Transcription Router for Artifex Core API.
Handles:
- POST /v1/voice/transcribe
- POST /voice/transcribe
Persists results to voice_notes and ai_jobs tables.
"""

import base64
import os
import sys
import time
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

# Ensure ML package is importable
current_dir = os.path.dirname(os.path.abspath(__file__))
ml_root_path = os.path.abspath(os.path.join(current_dir, "../../../ml"))
if ml_root_path not in sys.path:
    sys.path.insert(0, ml_root_path)

from app.speech import transcribe_voice_note

from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.schemas.common import ApiResponse

router = APIRouter(tags=["voice"])


class TranscribeAudioPayload(BaseModel):
    audio_base64: Optional[str] = None
    audio_url: Optional[str] = None
    preferred_language: Optional[str] = Field(default="hi", description="Artisan's preferred Indic language as prior")
    product_id: Optional[str] = None
    text_override: Optional[str] = None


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
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[VoiceNoteResponse]:
    """
    Ingests artisan voice note, preprocesses audio (16kHz mono, VAD, noise reduction, loudness normalise),
    detects language using preferred_language prior, routes between IndicConformer & Whisper,
    applies craft domain biasing & fuzzy correction, and persists to voice_notes and ai_jobs.
    """
    start_time = time.time()
    payload = payload or TranscribeAudioPayload()

    # Ingest audio bytes with strict 15MB limit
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
    else:
        # Default mock 2-second 16kHz audio buffer
        audio_bytes = b"\x00" * 32000

    pref_lang = payload.preferred_language or (user.preferred_language if user else "hi") or "hi"
    user_id = user.id if user else "00000000-0000-0000-0000-000000000001"
    note_id = str(uuid.uuid4())
    job_id = str(uuid.uuid4())
    audio_path = payload.audio_url or f"voice/{user_id}/{note_id}.wav"
    now_iso = datetime.now(timezone.utc).isoformat()

    # Execute ML Transcription Pipeline
    result = transcribe_voice_note(
        audio_bytes=audio_bytes,
        preferred_language=pref_lang,
        text_override=payload.text_override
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
        "transcript": result.corrected_transcript or result.raw_transcript,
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

    # 3. Supabase persistence if connected
    client = get_supabase_client()
    if client:
        try:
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
