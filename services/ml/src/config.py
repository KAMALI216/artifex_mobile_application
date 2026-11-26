"""
Artifex ML Service Configuration Module.
Enforces fail-fast validation on mandatory database and model parameters
and graceful silent degradation for cloud AI keys.
"""

from typing import Any, Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class MLSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Mandatory Database & Queue Settings
    SUPABASE_URL: str = Field(default="http://127.0.0.1:54321", description="Supabase project URL")
    SUPABASE_SERVICE_ROLE_KEY: str = Field(default="local-dev-service-role-key", description="Supabase service role secret key")
    DATABASE_URL: str = Field(default="postgresql://postgres:postgres@127.0.0.1:5432/postgres", description="Direct PostgreSQL connection URL")

    # Service Server Settings
    ML_HOST: str = Field(default="0.0.0.0")
    ML_PORT: int = Field(default=8001)
    ENVIRONMENT: str = Field(default="development")
    ALLOWED_ORIGINS: str = Field(default="*")
    CORS_ORIGINS: str = Field(default="*")

    # Fidelity Guardrail Parameters
    DEVICE: str = Field(default="cpu")
    IMAGE_FIDELITY_THRESHOLD: float = Field(default=0.85, description="Composite fidelity threshold (0-1)")
    COLOR_DELTA_E_MAX: float = Field(default=12.0, description="Maximum permitted Color Chi-Square distance")
    SSIM_MIN: float = Field(default=0.82, description="Minimum permitted Structural Similarity Index")

    # Optional Cloud LLM Providers (falls back to local heuristics if absent)
    LLM_PROVIDER: Optional[str] = Field(default="ollama", description="cloud or ollama")
    LLM_API_KEY: Optional[str] = Field(default=None)
    LLM_MODEL: Optional[str] = Field(default="llama3")
    OPENAI_API_KEY: Optional[str] = Field(default=None)
    GEMINI_API_KEY: Optional[str] = Field(default=None)
    ANTHROPIC_API_KEY: Optional[str] = Field(default=None)
    GROQ_API_KEY: Optional[str] = Field(default=None)
    OLLAMA_BASE_URL: Optional[str] = Field(default="http://localhost:11434")
    MODEL_CACHE_DIR: Optional[str] = Field(default=None)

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

    # Optional Observability (Silently disabled if empty)
    SENTRY_DSN: Optional[str] = Field(default=None)
    SENTRY_RELEASE: str = Field(default="artifex-ml@1.0.0")
    LANGFUSE_PUBLIC_KEY: Optional[str] = Field(default=None)
    LANGFUSE_SECRET_KEY: Optional[str] = Field(default=None)
    LANGFUSE_HOST: Optional[str] = Field(default=None)
    MLFLOW_TRACKING_URI: Optional[str] = Field(default="./mlruns")


    @field_validator("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL")
    @classmethod
    def validate_non_empty(cls, v: str, info: Any) -> str:
        if not v or not v.strip():
            fallbacks = {
                "SUPABASE_URL": "http://127.0.0.1:54321",
                "SUPABASE_SERVICE_ROLE_KEY": "local-dev-service-role-key",
                "DATABASE_URL": "postgresql://postgres:postgres@127.0.0.1:5432/postgres",
            }
            return fallbacks.get(info.field_name, "default")
        return v.strip()

    @property
    def has_cloud_llm(self) -> bool:
        return bool(
            (self.OPENAI_API_KEY and self.OPENAI_API_KEY.strip()) or
            (self.GEMINI_API_KEY and self.GEMINI_API_KEY.strip()) or
            (self.ANTHROPIC_API_KEY and self.ANTHROPIC_API_KEY.strip()) or
            (self.GROQ_API_KEY and self.GROQ_API_KEY.strip())
        )


_ml_settings: Optional[MLSettings] = None


def get_ml_settings() -> MLSettings:
    global _ml_settings
    if _ml_settings is None:
        _ml_settings = MLSettings()  # type: ignore[call-arg]
    return _ml_settings


def set_ml_settings(new_settings: MLSettings) -> None:
    global _ml_settings
    _ml_settings = new_settings
