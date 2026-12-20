"""
Supabase JWT verification.

Primary: asymmetric signing keys (RS256 / ES256) fetched from Supabase JWKS:
  {SUPABASE_URL}/auth/v1/.well-known/jwks.json
Fallback: legacy symmetric HS256 using SUPABASE_JWT_SECRET when configured.
"""

from functools import lru_cache
from typing import Optional
import uuid

import jwt
from jwt import PyJWKClient
from pydantic import BaseModel

from app.core.config import is_valid_key, settings

ASYMMETRIC_ALGS = {"RS256", "ES256"}


class AuthError(Exception):
    """Raised when a JWT fails validation."""


class CurrentUser(BaseModel):
    id: uuid.UUID
    email: Optional[str] = None


@lru_cache(maxsize=4)
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=600)


def verify_supabase_jwt(token: str) -> CurrentUser:
    """
    Validates a Supabase access token and returns CurrentUser(id, email).
    Enforces an explicit algorithm allow-list, signature, exp, aud, and iss.
    Never logs tokens or secret material.
    """
    if not token or not isinstance(token, str):
        raise AuthError("Invalid token")

    if not settings.supabase_url or not settings.supabase_url.strip():
        raise AuthError("Auth provider not configured")

    base_url = settings.supabase_url.strip().rstrip("/")
    expected_issuer = f"{base_url}/auth/v1"
    jwks_url = f"{expected_issuer}/.well-known/jwks.json"

    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise AuthError("Malformed token header") from exc

    alg = header.get("alg")
    if not alg or not isinstance(alg, str) or alg.lower() == "none":
        raise AuthError("Unsupported token algorithm")

    if alg in ASYMMETRIC_ALGS:
        try:
            jwk_client = _get_jwk_client(jwks_url)
            signing_key = jwk_client.get_signing_key_from_jwt(token).key
        except Exception as exc:
            raise AuthError("Unable to resolve signing key") from exc
    elif alg == "HS256":
        if not is_valid_key(settings.supabase_jwt_secret):
            raise AuthError("HS256 verification not configured")
        signing_key = settings.supabase_jwt_secret
    else:
        raise AuthError("Disallowed token algorithm")

    try:
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=[alg],
            audience="authenticated",
            issuer=expected_issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.PyJWTError as exc:
        raise AuthError("Token verification failed") from exc

    sub = payload.get("sub")
    if not sub:
        raise AuthError("Missing subject claim")

    try:
        user_id = uuid.UUID(str(sub))
    except ValueError as exc:
        raise AuthError("Invalid subject UUID") from exc

    email = payload.get("email")
    if email is not None and not isinstance(email, str):
        email = None

    return CurrentUser(id=user_id, email=email)
