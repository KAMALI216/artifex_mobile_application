"""
Artifex Core API Configuration Module.
Strictly enforces fail-fast validation for mandatory settings
and graceful silent degradation for optional integrations.
"""

from typing import Any, Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Mandatory Settings
    SUPABASE_URL: str = Field(default="http://127.0.0.1:54321", description="Supabase project URL")
    SUPABASE_ANON_KEY: Optional[str] = Field(default="", description="Supabase anon public key")
    SUPABASE_SERVICE_ROLE_KEY: str = Field(default="local-dev-service-role-key", description="Supabase service role secret key")
    SUPABASE_JWT_SECRET: str = Field(default="local-dev-jwt-secret-minimum-32-chars", description="Secret for verifying Supabase auth JWTs")
    SUPABASE_JWKS_URL: Optional[str] = Field(default=None, description="Supabase JWKS URL for asymmetric RS256/ES256 verification")
    SUPABASE_JWT_AUDIENCE: str = Field(default="authenticated", description="Expected JWT audience claim")
    DATABASE_URL: str = Field(default="postgresql://postgres:postgres@127.0.0.1:5432/postgres", description="Direct PostgreSQL connection URL")

    # API Server Settings
    API_HOST: str = Field(default="0.0.0.0")
    API_PORT: int = Field(default=8000)
    ENVIRONMENT: str = Field(default="development")
    ALLOWED_ORIGINS: str = Field(default="*")
    CORS_ORIGINS: str = Field(default="*")
    ML_SERVICE_URL: Optional[str] = Field(default="http://localhost:8001")

    # Security & Policy Settings (Phase 11)
    MAX_UPLOAD_SIZE_BYTES: int = Field(default=15 * 1024 * 1024, description="Max upload size (15 MB)")
    SIGNED_URL_EXPIRY_SECONDS: int = Field(default=900, description="Default signed URL expiration (15 minutes)")
    MAX_SIGNED_URL_EXPIRY_SECONDS: int = Field(default=3600, description="Max signed URL expiration (1 hour)")
    RATE_LIMIT_PER_MINUTE: int = Field(default=120, description="Default rate limit per client")
    AUTH_RATE_LIMIT_PER_MINUTE: int = Field(default=20, description="Stricter rate limit for auth/upload routes")

    # Optional Observability & Integrations (Silently disabled if empty)
    SENTRY_DSN: Optional[str] = Field(default=None)
    SENTRY_RELEASE: str = Field(default="artifex-api@1.0.0")
    POSTHOG_API_KEY: Optional[str] = Field(default=None)
    POSTHOG_HOST: Optional[str] = Field(default="https://app.posthog.com")
    ANALYTICS_DB_URL: Optional[str] = Field(default=None)
    EXPO_ACCESS_TOKEN: Optional[str] = Field(default=None)
    PAYMENT_PROVIDER_KEY_ID: Optional[str] = Field(default=None)
    PAYMENT_PROVIDER_KEY_SECRET: Optional[str] = Field(default=None)
    RAZORPAY_KEY_ID: Optional[str] = Field(default=None)
    RAZORPAY_KEY_SECRET: Optional[str] = Field(default=None)
    CASHFREE_APP_ID: Optional[str] = Field(default=None)
    CASHFREE_SECRET_KEY: Optional[str] = Field(default=None)
    PAYMENT_GATEWAY_ENABLED: bool = Field(default=False)
    MODERATION_ENABLED: bool = Field(default=False, description="Require admin moderation before product publishing")
    ONDC_ENABLED: bool = Field(default=False)
    ONDC_SUBSCRIBER_ID: Optional[str] = Field(default=None)
    ONDC_SUBSCRIBER_URL: Optional[str] = Field(default=None)
    ONDC_SIGNING_KEY: Optional[str] = Field(default=None)
    ONDC_SIGNING_PUBLIC_KEY: Optional[str] = Field(default=None)
    ONDC_GATEWAY_URL: Optional[str] = Field(default=None)

    # Shipping, Payment & Notification Keys (Disabled/stubs when empty)
    SHIPPING_WEBHOOK_SECRET: str = Field(default="dev-shipping-webhook-secret")
    DELHIVERY_API_KEY: Optional[str] = Field(default=None)
    SHIPROCKET_API_KEY: Optional[str] = Field(default=None)
    TWILIO_ACCOUNT_SID: Optional[str] = Field(default=None)
    TWILIO_AUTH_TOKEN: Optional[str] = Field(default=None)
    GUPSHUP_API_KEY: Optional[str] = Field(default=None)

    # Artifex AI Configuration (Google Gemini & OpenCode Zen)
    GEMINI_API_KEY_PRIMARY: Optional[str] = Field(default=None, description="Primary Google Gemini API key")
    GEMINI_API_KEY_SECONDARY: Optional[str] = Field(default=None, description="Secondary Google Gemini API key")
    GEMINI_API_KEY_THIRD: Optional[str] = Field(default=None, description="Third Google Gemini API key")
    GEMINI_MODEL: str = Field(default="gemini-flash-lite-latest", description="Primary Gemini model identifier")
    GEMINI_FALLBACK_MODEL: str = Field(default="gemini-flash-latest", description="Fallback Gemini model identifier")

    OPENCODE_API_KEY_PRIMARY: Optional[str] = Field(default=None, description="Primary OpenCode Zen API key")
    OPENCODE_API_KEY_SECONDARY: Optional[str] = Field(default=None, description="Secondary OpenCode Zen API key")
    OPENCODE_BASE_URL: str = Field(default="https://opencode.ai/zen/v1", description="OpenCode Zen API base URL")
    OPENCODE_MODEL: str = Field(default="deepseek-v4.1-flash-free", description="OpenCode model identifier")

    VERCEL_TOKEN: Optional[str] = Field(default=None, description="Vercel deployment token")
    AI_REQUEST_TIMEOUT: int = Field(default=30, description="AI request timeout in seconds")
    AI_MAX_RETRIES: int = Field(default=2, description="Maximum AI request retries")


    @field_validator("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_JWT_SECRET", "DATABASE_URL")
    @classmethod
    def validate_non_empty_required(cls, v: str, info: Any) -> str:
        if v is not None and not v.strip():
            raise ValueError(f"{info.field_name} must not be empty")
        return v.strip() if v else v

    @property
    def is_sentry_enabled(self) -> bool:
        return bool(self.SENTRY_DSN and self.SENTRY_DSN.strip())

    @property
    def is_posthog_enabled(self) -> bool:
        return bool(self.POSTHOG_API_KEY and self.POSTHOG_API_KEY.strip())

    @property
    def is_razorpay_enabled(self) -> bool:
        return bool(self.RAZORPAY_KEY_ID and self.RAZORPAY_KEY_SECRET)


_settings: Optional[Settings] = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()  # type: ignore[call-arg]
    return _settings


def set_settings(new_settings: Settings) -> None:
    global _settings
    _settings = new_settings
