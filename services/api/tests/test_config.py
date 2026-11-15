"""
Unit tests for Settings and fail-fast validation.
"""

import pytest
from pydantic import ValidationError

from src.config import Settings


def test_settings_valid():
    s = Settings(
        SUPABASE_URL="https://valid.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="valid-key",
        SUPABASE_JWT_SECRET="valid-jwt-secret-key-32-chars-long",
        DATABASE_URL="postgresql://user:pass@localhost:5432/db"
    )
    assert s.SUPABASE_URL == "https://valid.supabase.co"
    assert s.is_sentry_enabled is False
    assert s.is_posthog_enabled is False
    assert s.is_razorpay_enabled is False


def test_settings_fail_fast_on_empty_supabase_url():
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            SUPABASE_URL="",
            SUPABASE_SERVICE_ROLE_KEY="key",
            SUPABASE_JWT_SECRET="secret",
            DATABASE_URL="postgresql://db"
        )
    assert "SUPABASE_URL" in str(exc_info.value)


def test_settings_fail_fast_on_empty_database_url():
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            SUPABASE_URL="https://valid.supabase.co",
            SUPABASE_SERVICE_ROLE_KEY="key",
            SUPABASE_JWT_SECRET="secret",
            DATABASE_URL="  "
        )
    assert "DATABASE_URL" in str(exc_info.value)


def test_settings_optional_integrations_enabled():
    s = Settings(
        SUPABASE_URL="https://valid.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="valid-key",
        SUPABASE_JWT_SECRET="valid-jwt-secret-key-32-chars-long",
        DATABASE_URL="postgresql://user:pass@localhost:5432/db",
        SENTRY_DSN="https://key@sentry.io/123",
        POSTHOG_API_KEY="phc_test_key",
        RAZORPAY_KEY_ID="rzp_test_123",
        RAZORPAY_KEY_SECRET="rzp_secret_456"
    )
    assert s.is_sentry_enabled is True
    assert s.is_posthog_enabled is True
    assert s.is_razorpay_enabled is True
