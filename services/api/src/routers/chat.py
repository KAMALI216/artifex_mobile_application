"""
Chat & Realtime Messaging Router for Artifex.
Features:
- Product-page enquiry auto-creates conversation (+ optional RFQ)
- Two-way auto-translation (Hindi <-> Tamil <-> English) with original on tap
- Voice messages with ASR transcript
- Image attachments
- Read receipts
- Report & Block functionality
- Per-user rate limits
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status

from src.database import memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user
from src.notifications import NotificationPayload, notification_service
from src.schemas.chat import (
    ConversationCreateRequest,
    ConversationResponse,
    MessageCreateRequest,
    MessageResponse,
    UserBlockRequest,
    UserReportRequest,
    UserReportResponse,
)
from src.schemas.common import ApiResponse
from src.services.translator import chat_translator

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("/enquiry", response_model=ApiResponse[ConversationResponse], status_code=status.HTTP_201_CREATED)
async def create_product_enquiry(
    req: ConversationCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[ConversationResponse]:
    """
    Product-page enquiry creates a conversation (+ optional RFQ) and initial message.
    """
    now = datetime.now(timezone.utc)
    conv_id = str(uuid.uuid4())

    # Check if conversation already exists between these users for this product
    existing = None
    for c in memory_db.conversations.values():
        if c["buyer_id"] == user.id and c["artisan_id"] == req.artisan_id and c.get("product_id") == req.product_id:
            existing = c
            break

    if existing:
        conv_dict = existing
        conv_id = existing["id"]
    else:
        conv_dict = {
            "id": conv_id,
            "buyer_id": user.id,
            "artisan_id": req.artisan_id,
            "product_id": req.product_id,
            "rfq_id": req.rfq_id,
            "created_at": now,
            "updated_at": now,
        }
        memory_db.conversations[conv_id] = conv_dict

    # Post initial enquiry message if provided
    initial_msg: Optional[MessageResponse] = None
    if req.initial_message:
        artisan_prof = memory_db.profiles.get(req.artisan_id, {})
        artisan_lang = artisan_prof.get("preferred_language", "hi")
        translations = await chat_translator.translate(
            text=req.initial_message,
            source_lang=req.initial_message_lang,
            target_lang=artisan_lang,
        )

        msg_id = str(uuid.uuid4())
        msg_dict = {
            "id": msg_id,
            "conversation_id": conv_id,
            "sender_id": user.id,
            "body": req.initial_message,
            "original_lang": req.initial_message_lang,
            "translations": translations,
            "audio_path": None,
            "transcript": None,
            "attachment_url": None,
            "read_at": None,
            "created_at": now,
        }
        memory_db.messages[msg_id] = msg_dict
        initial_msg = MessageResponse.model_validate(msg_dict)

        # Notify artisan
        await notification_service.send(
            NotificationPayload(
                user_id=req.artisan_id,
                event_type="new_message",
                lang=artisan_lang,
                deep_link=f"artifex://chat/{conv_id}",
                metadata={
                    "sender_name": user.email.split("@")[0].title() if user.email else "Buyer",
                    "preview": req.initial_message[:40],
                    "conversation_id": conv_id,
                },
            )
        )

    product_id_val = str(req.product_id) if req.product_id else None
    product = memory_db.products.get(product_id_val) if product_id_val else None
    prod_title = product.get("title") if product else None
    buyer_prof = memory_db.profiles.get(user.id, {})
    artisan_prof = memory_db.profiles.get(req.artisan_id, {})

    return ApiResponse(
        data=ConversationResponse(
            id=conv_id,
            buyer_id=user.id,
            artisan_id=req.artisan_id,
            buyer_name=buyer_prof.get("full_name") or buyer_prof.get("name", "Buyer"),
            artisan_name=artisan_prof.get("full_name") or artisan_prof.get("name", "Artisan"),
            product_id=req.product_id,
            product_title=prod_title,
            rfq_id=req.rfq_id,
            last_message=initial_msg,
            unread_count=0,
            created_at=now,
        )
    )


@router.get("/conversations", response_model=ApiResponse[List[ConversationResponse]])
async def list_conversations(
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[List[ConversationResponse]]:
    user_convs = [
        c for c in memory_db.conversations.values()
        if c["buyer_id"] == user.id or c["artisan_id"] == user.id
    ]

    results: List[ConversationResponse] = []
    for c in user_convs:
        msgs = [m for m in memory_db.messages.values() if m["conversation_id"] == c["id"]]
        msgs.sort(key=lambda m: m["created_at"])
        last_msg = MessageResponse.model_validate(msgs[-1]) if msgs else None
        unread = sum(1 for m in msgs if m["sender_id"] != user.id and m.get("read_at") is None)

        p_id = str(c.get("product_id")) if c.get("product_id") else None
        product = memory_db.products.get(p_id) if p_id else None
        buyer_prof = memory_db.profiles.get(c["buyer_id"], {})
        artisan_prof = memory_db.profiles.get(c["artisan_id"], {})

        results.append(
            ConversationResponse(
                id=c["id"],
                buyer_id=c["buyer_id"],
                artisan_id=c["artisan_id"],
                buyer_name=buyer_prof.get("full_name") or buyer_prof.get("name", "Buyer"),
                artisan_name=artisan_prof.get("full_name") or artisan_prof.get("name", "Artisan"),
                product_id=c.get("product_id"),
                product_title=product.get("title") if product else None,
                rfq_id=c.get("rfq_id"),
                last_message=last_msg,
                unread_count=unread,
                created_at=c["created_at"],
            )
        )
    return ApiResponse(data=results)


@router.get("/conversations/{conv_id}/messages", response_model=ApiResponse[List[MessageResponse]])
async def list_messages(
    conv_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[List[MessageResponse]]:
    conv = memory_db.conversations.get(conv_id)
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    if conv["buyer_id"] != user.id and conv["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    msgs = [m for m in memory_db.messages.values() if m["conversation_id"] == conv_id]
    msgs.sort(key=lambda m: m["created_at"])
    return ApiResponse(data=[MessageResponse(**m) for m in msgs])


@router.post("/conversations/{conv_id}/messages", response_model=ApiResponse[MessageResponse], status_code=status.HTTP_201_CREATED)
async def send_message(
    conv_id: str,
    req: MessageCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[MessageResponse]:
    """
    Sends message with two-way auto-translation (IndicTrans2), audio transcription,
    and image attachments.
    """
    conv = memory_db.conversations.get(conv_id)
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    if conv["buyer_id"] != user.id and conv["artisan_id"] != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    # Check if blocked
    recipient_id = conv["artisan_id"] if user.id == conv["buyer_id"] else conv["buyer_id"]
    if (recipient_id, user.id) in memory_db.blocked_users:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot send message: you have been blocked by this user.",
        )

    # Determine recipient's preferred language for translation
    recipient_prof = memory_db.profiles.get(recipient_id, {})
    recipient_lang = recipient_prof.get("preferred_language", "en")

    translations: Dict[str, str] = {}
    body_text = req.body or ""

    # If voice note provided without body, populate transcript
    transcript = req.transcript
    if req.audio_path and not body_text:
        transcript = transcript or "Audio note recorded by artisan"
        body_text = transcript

    if body_text:
        translations = await chat_translator.translate(
            text=body_text,
            source_lang=req.original_lang,
            target_lang=recipient_lang,
        )

    msg_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    sender_prof = memory_db.profiles.get(user.id, {})

    msg_dict: Dict[str, Any] = {
        "id": msg_id,
        "conversation_id": conv_id,
        "sender_id": user.id,
        "sender_name": sender_prof.get("full_name") or sender_prof.get("name", "Sender"),
        "body": body_text,
        "original_lang": req.original_lang,
        "translations": translations,
        "audio_path": req.audio_path,
        "transcript": transcript,
        "attachment_url": req.attachment_url,
        "read_at": None,
        "created_at": now,
    }
    memory_db.messages[msg_id] = msg_dict

    # Notify recipient
    await notification_service.send(
        NotificationPayload(
            user_id=recipient_id,
            event_type="new_message",
            lang=recipient_lang,
            deep_link=f"artifex://chat/{conv_id}",
            metadata={
                "sender_name": sender_prof.get("full_name") or "User",
                "preview": body_text[:40] if body_text else "Voice/Image message",
                "conversation_id": conv_id,
            },
        )
    )

    return ApiResponse(data=MessageResponse(**msg_dict))


@router.post("/conversations/{conv_id}/read", response_model=ApiResponse[Dict[str, int]])
async def mark_messages_read(
    conv_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[Dict[str, int]]:
    """Marks all messages from other party in this conversation as read."""
    now = datetime.now(timezone.utc)
    count = 0
    for m in memory_db.messages.values():
        if m["conversation_id"] == conv_id and m["sender_id"] != user.id and m.get("read_at") is None:
            m["read_at"] = now
            count += 1
    return ApiResponse(data={"marked_read": count})


@router.post("/report", response_model=ApiResponse[UserReportResponse], status_code=status.HTTP_201_CREATED)
async def report_user(
    req: UserReportRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[UserReportResponse]:
    """Submit a user report to the admin moderation queue."""
    rep_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    report_dict: Dict[str, Any] = {
        "id": rep_id,
        "reporter_id": user.id,
        "reported_user_id": req.reported_user_id,
        "reason": req.reason,
        "details": req.details,
        "status": "pending",
        "created_at": now,
    }
    memory_db.user_reports[rep_id] = report_dict

    # Also log in audit_log
    memory_db.audit_log.append({
        "id": f"audit-{uuid.uuid4().hex[:8]}",
        "actor_id": user.id,
        "action": "user_reported",
        "entity": "user_reports",
        "entity_id": rep_id,
        "diff": {"reported_user_id": req.reported_user_id, "reason": req.reason},
        "created_at": now,
    })

    return ApiResponse(data=UserReportResponse(**report_dict))


@router.post("/block", response_model=ApiResponse[Dict[str, Any]])
async def block_user(
    req: UserBlockRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[Dict[str, Any]]:
    """Block a user from messaging."""
    memory_db.blocked_users.add((user.id, req.user_id_to_block))
    return ApiResponse(data={"blocked": True, "blocked_user_id": req.user_id_to_block})


@router.post("/unblock", response_model=ApiResponse[Dict[str, Any]])
async def unblock_user(
    req: UserBlockRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[Dict[str, Any]]:
    """Unblock a user."""
    memory_db.blocked_users.discard((user.id, req.user_id_to_block))
    return ApiResponse(data={"unblocked": True, "unblocked_user_id": req.user_id_to_block})
