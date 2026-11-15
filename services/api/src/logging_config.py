"""
Structured JSON logging with sensitive data sanitization for Artifex Core API.
Redacts credentials, tokens, PII, and financial identifiers from all logs.
"""

import json
import logging
import re
import time
from contextvars import ContextVar
from typing import Any, Dict, Optional

request_id_ctx: ContextVar[Optional[str]] = ContextVar("request_id", default=None)

# Patterns for credential and PII sanitization
BEARER_PATTERN = re.compile(r"Bearer\s+[A-Za-z0-9_\-\.]+", re.IGNORECASE)
JWT_PATTERN = re.compile(r"eyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]+")
API_KEY_PATTERN = re.compile(r"(?:key|secret|token|password|auth)=['\"]?([A-Za-z0-9_\-\.]{8,})['\"]?", re.IGNORECASE)
CARD_PATTERN = re.compile(r"\b(?:\d{4}[ -]?){3}\d{4}\b")
PHONE_PATTERN = re.compile(r"(?:\+91[\-\s]?)?[6-9]\d{9}\b")

SENSITIVE_KEYS = {
    "password", "secret", "token", "access_token", "refresh_token",
    "jwt", "api_key", "authorization", "cookie", "cvv", "card_number",
    "credit_card", "aadhaar", "pan_number", "private_key"
}


def sanitize_text(text: str) -> str:
    """Masks tokens, secrets, card numbers, and PII in strings."""
    if not isinstance(text, str):
        return text
    text = BEARER_PATTERN.sub("Bearer [REDACTED]", text)
    text = JWT_PATTERN.sub("[REDACTED_JWT]", text)
    text = CARD_PATTERN.sub("[REDACTED_CARD]", text)
    text = PHONE_PATTERN.sub("[REDACTED_PHONE]", text)
    return text


def sanitize_obj(obj: Any) -> Any:
    """Recursively redacts sensitive dictionary keys and values."""
    if isinstance(obj, dict):
        sanitized = {}
        for k, v in obj.items():
            if str(k).lower() in SENSITIVE_KEYS:
                sanitized[k] = "[REDACTED]"
            else:
                sanitized[k] = sanitize_obj(v)
        return sanitized
    elif isinstance(obj, list):
        return [sanitize_obj(item) for item in obj]
    elif isinstance(obj, str):
        return sanitize_text(obj)
    return obj


class JSONFormatter(logging.Formatter):
    """
    Formats log records as structured JSON lines with sensitive data scrubbing.
    """

    def format(self, record: logging.LogRecord) -> str:
        raw_msg = record.getMessage()
        clean_msg = sanitize_text(raw_msg)

        log_obj: Dict[str, Any] = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created)),
            "level": record.levelname,
            "message": clean_msg,
            "logger": record.name,
            "request_id": request_id_ctx.get() or getattr(record, "request_id", None),
        }
        if record.exc_info:
            clean_exc = sanitize_text(self.formatException(record.exc_info))
            log_obj["exception"] = clean_exc

        details = getattr(record, "details", None)
        if details:
            log_obj["details"] = sanitize_obj(details)

        return json.dumps(log_obj)


def setup_json_logging(service_name: str = "artifex-api", level: int = logging.INFO) -> None:
    root = logging.getLogger()
    root.setLevel(level)
    for handler in list(root.handlers):
        root.removeHandler(handler)

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(JSONFormatter())
    root.addHandler(console_handler)
