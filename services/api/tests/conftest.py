"""
Pytest configuration and test fixtures for services/api.
"""

import os

# Set test environment variables BEFORE importing app modules
os.environ["SUPABASE_URL"] = "https://test-project.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-role-key-secret"
os.environ["SUPABASE_JWT_SECRET"] = "test-jwt-secret-key-for-artifex-testing-32chars"
os.environ["DATABASE_URL"] = "postgresql://postgres:postgres@localhost:54322/postgres"
os.environ["API_HOST"] = "127.0.0.1"
os.environ["API_PORT"] = "8000"
os.environ["ENVIRONMENT"] = "test"
os.environ["CORS_ORIGINS"] = "*"

import pytest
from httpx import ASGITransport, AsyncClient

from src.config import Settings, set_settings
from src.database import memory_db
from src.main import create_app


@pytest.fixture(autouse=True)
def setup_test_env():
    test_settings = Settings(
        SUPABASE_URL="https://test-project.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="test-service-role-key-secret",
        SUPABASE_JWT_SECRET="test-jwt-secret-key-for-artifex-testing-32chars",
        DATABASE_URL="postgresql://postgres:postgres@localhost:54322/postgres",
        API_HOST="127.0.0.1",
        API_PORT=8000,
        ENVIRONMENT="test",
        CORS_ORIGINS="*"
    )
    set_settings(test_settings)
    memory_db.clear()
    yield


@pytest.fixture
def app():
    return create_app()


@pytest.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


@pytest.fixture
def artisan_auth_headers():
    return {"Authorization": "Bearer test-token-artisan-1"}


@pytest.fixture
def buyer_auth_headers():
    return {"Authorization": "Bearer test-token-buyer-1"}


@pytest.fixture
def admin_auth_headers():
    return {"Authorization": "Bearer test-token-admin-1"}
