"""
Pytest configuration and test fixtures for services/ml.
"""

import os

# Set test environment variables BEFORE importing app modules
os.environ["SUPABASE_URL"] = "https://test-project.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "test-ml-service-key-secret"
os.environ["DATABASE_URL"] = "postgresql://postgres:postgres@localhost:54322/postgres"
os.environ["ML_HOST"] = "127.0.0.1"
os.environ["ML_PORT"] = "8001"
os.environ["ENVIRONMENT"] = "test"
os.environ["DEVICE"] = "cpu"
os.environ["IMAGE_FIDELITY_THRESHOLD"] = "0.85"
os.environ["COLOR_DELTA_E_MAX"] = "12.0"
os.environ["SSIM_MIN"] = "0.82"

import pytest
from httpx import ASGITransport, AsyncClient

from src.config import MLSettings, set_ml_settings
from src.main import create_ml_app


@pytest.fixture(autouse=True)
def setup_ml_test_env():
    settings = MLSettings(
        SUPABASE_URL="https://test-project.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="test-ml-service-key-secret",
        DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres",
        ML_HOST="127.0.0.1",
        ML_PORT=8001,
        ENVIRONMENT="test",
        DEVICE="cpu"
    )
    set_ml_settings(settings)
    yield


@pytest.fixture
def app():
    return create_ml_app()


@pytest.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
