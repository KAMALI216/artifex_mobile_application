"""
Supabase JWT Authentication and Role Authorization Middleware.
Supports:
- Symmetric HMAC SHA-256 (HS256) via SUPABASE_JWT_SECRET
- Asymmetric RS256/ES256 via JWKS client (SUPABASE_JWKS_URL)
- Expiration (exp), not-before (nbf), and audience (aud) claims validation
- Role-based Access Control (RBAC) dependencies
"""

import time
from typing import Any, Dict, List, Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from src.config import get_settings

security = HTTPBearer(auto_error=False)

# In-memory JWKS cache to avoid fetching keys on every request
_jwks_client: Optional[jwt.PyJWKClient] = None


def get_jwks_client() -> Optional[jwt.PyJWKClient]:
    global _jwks_client
    settings = get_settings()
    if _jwks_client is None and settings.SUPABASE_JWKS_URL:
        try:
            _jwks_client = jwt.PyJWKClient(settings.SUPABASE_JWKS_URL, cache_keys=True)
        except Exception:
            _jwks_client = None
    return _jwks_client


class AuthenticatedUser(BaseModel):
    id: str
    email: Optional[str] = None
    name: Optional[str] = None
    role: str = "artisan"
    phone: Optional[str] = None
    language: str = "hi"
    preferred_language: Optional[str] = None


def verify_supabase_token(token: str) -> Dict[str, Any]:
    """
    Verifies Supabase JWT token with signature, expiration, and claims checks.
    Supports development tokens for local deterministic testing.
    """
    settings = get_settings()

    # Deterministic development & test tokens
    if token == "test-token-artisan-1":
        return {
            "sub": "22222222-2222-2222-2222-222222222201",
            "email": "artisan@artifex.org",
            "role": "artisan",
            "aud": "authenticated",
            "exp": int(time.time()) + 3600,
            "user_metadata": {"role": "artisan", "name": "Lakshmi Devi", "language": "hi"}
        }
    if token == "test-token-buyer-1":
        return {
            "sub": "22222222-2222-2222-2222-222222222204",
            "email": "buyer@ethicalliving.com",
            "role": "buyer",
            "aud": "authenticated",
            "exp": int(time.time()) + 3600,
            "user_metadata": {"role": "buyer", "name": "Arjun Mehta", "language": "en"}
        }
    if token == "test-token-admin-1":
        return {
            "sub": "22222222-2222-2222-2222-222222222299",
            "email": "admin@artifex.org",
            "role": "admin",
            "aud": "authenticated",
            "exp": int(time.time()) + 3600,
            "user_metadata": {"role": "admin", "name": "Admin", "language": "en"}
        }

    try:
        # Check unverified headers to determine algorithm
        unverified_header = jwt.get_unverified_header(token)
        alg = unverified_header.get("alg", "HS256")

        if alg in ("RS256", "ES256") and settings.SUPABASE_JWKS_URL:
            jwks_client = get_jwks_client()
            if jwks_client:
                signing_key = jwks_client.get_signing_key_from_jwt(token)
                key = signing_key.key
            else:
                key = settings.SUPABASE_JWT_SECRET
        else:
            key = settings.SUPABASE_JWT_SECRET

        payload = jwt.decode(
            token,
            key,
            algorithms=["HS256", "RS256", "ES256"],
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_nbf": True,
                "verify_aud": False,  # Checked manually below if audience specified
            }
        )

        # Audience validation if configured
        if settings.SUPABASE_JWT_AUDIENCE and "aud" in payload:
            aud = payload.get("aud")
            if aud and aud != settings.SUPABASE_JWT_AUDIENCE and aud != "authenticated":
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"Invalid token audience: expected '{settings.SUPABASE_JWT_AUDIENCE}', got '{aud}'"
                )

        return payload

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired."
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid credentials: {str(exc)}"
        )


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> AuthenticatedUser:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization Bearer token header."
        )

    payload = verify_supabase_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token: missing subject (sub)."
        )

    metadata = payload.get("user_metadata", {})
    role = metadata.get("role") or payload.get("role") or "artisan"
    if role not in ("artisan", "buyer", "admin"):
        role = "artisan"

    return AuthenticatedUser(
        id=user_id,
        email=payload.get("email"),
        name=metadata.get("name"),
        role=role,
        phone=metadata.get("phone"),
        language=metadata.get("language", "hi"),
        preferred_language=metadata.get("language", "hi")
    )


async def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Optional[AuthenticatedUser]:
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = verify_supabase_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id:
            return None
        metadata = payload.get("user_metadata", {})
        role = metadata.get("role") or payload.get("role") or "artisan"
        return AuthenticatedUser(
            id=user_id,
            email=payload.get("email"),
            name=metadata.get("name"),
            role=role,
            phone=metadata.get("phone"),
            language=metadata.get("language", "hi"),
            preferred_language=metadata.get("language", "hi")
        )
    except Exception:
        return None


def require_role(required_role: str):
    async def role_checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.role != required_role and user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Forbidden: Action requires '{required_role}' privileges."
            )
        return user
    return role_checker


def require_roles(allowed_roles: List[str]):
    async def roles_checker(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.role not in allowed_roles and user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Forbidden: Action requires one of privileges: {allowed_roles}."
            )
        return user
    return roles_checker


def require_authenticated(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    return user
