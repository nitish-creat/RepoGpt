from datetime import datetime, timedelta, timezone
import logging
from types import SimpleNamespace
import uuid
from unittest.mock import MagicMock, patch

from cryptography.hazmat.primitives.asymmetric import ec, rsa
import jwt
import pytest

from app.auth.jwt import AuthError, verify_supabase_jwt
from app.core.config import settings


def _make_claims(
    sub: str,
    issuer: str = "https://example.supabase.co/auth/v1",
    aud: str = "authenticated",
    exp_delta_minutes: int = 10,
    email: str = "dev@example.com",
):
    now = datetime.now(timezone.utc)
    return {
        "sub": sub,
        "email": email,
        "aud": aud,
        "iss": issuer,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=exp_delta_minutes)).timestamp()),
    }


def test_valid_rs256_via_mocked_jwks(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://example.supabase.co")
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    uid = str(uuid.uuid4())
    token = jwt.encode(_make_claims(uid), private_key, algorithm="RS256", headers={"kid": "k1"})

    mock_jwk_client = MagicMock()
    mock_jwk_client.get_signing_key_from_jwt.return_value = SimpleNamespace(key=public_key)

    with patch("app.auth.jwt._get_jwk_client", return_value=mock_jwk_client):
        user = verify_supabase_jwt(token)
        assert str(user.id) == uid
        assert user.email == "dev@example.com"


def test_valid_es256_via_mocked_jwks(monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://example.supabase.co")
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    uid = str(uuid.uuid4())
    token = jwt.encode(_make_claims(uid), private_key, algorithm="ES256", headers={"kid": "ec1"})

    mock_jwk_client = MagicMock()
    mock_jwk_client.get_signing_key_from_jwt.return_value = SimpleNamespace(key=public_key)

    with patch("app.auth.jwt._get_jwk_client", return_value=mock_jwk_client):
        user = verify_supabase_jwt(token)
        assert str(user.id) == uid


def test_valid_hs256_fallback_and_no_secret_leak(monkeypatch, caplog, client):
    secret = "TESTSECRET123_01234567890123456789"
    monkeypatch.setattr(settings, "supabase_url", "https://example.supabase.co")
    monkeypatch.setattr(settings, "supabase_jwt_secret", secret)

    uid = str(uuid.uuid4())
    token = jwt.encode(_make_claims(uid), secret, algorithm="HS256")

    with caplog.at_level(logging.DEBUG):
        user = verify_supabase_jwt(token)
        assert str(user.id) == uid
        assert secret not in caplog.text
        assert token not in caplog.text

    # Bad token against /api/v1/me must not leak token or secret
    bad_token = token + "tampered"
    with caplog.at_level(logging.DEBUG):
        resp = client.get("/api/v1/me", headers={"Authorization": f"Bearer {bad_token}"})
        assert resp.status_code == 401
        assert secret not in resp.text
        assert bad_token not in resp.text
        assert secret not in caplog.text
        assert bad_token not in caplog.text


@pytest.mark.parametrize(
    "case",
    ["expired", "wrong_aud", "wrong_iss", "bad_sig", "alg_none"],
)
def test_invalid_tokens_rejected(monkeypatch, case):
    secret = "TESTSECRET123_01234567890123456789"
    monkeypatch.setattr(settings, "supabase_url", "https://example.supabase.co")
    monkeypatch.setattr(settings, "supabase_jwt_secret", secret)
    uid = str(uuid.uuid4())

    if case == "expired":
        token = jwt.encode(_make_claims(uid, exp_delta_minutes=-5), secret, algorithm="HS256")
    elif case == "wrong_aud":
        token = jwt.encode(_make_claims(uid, aud="anon"), secret, algorithm="HS256")
    elif case == "wrong_iss":
        token = jwt.encode(
            _make_claims(uid, issuer="https://evil.example.com/auth/v1"),
            secret,
            algorithm="HS256",
        )
    elif case == "bad_sig":
        token = jwt.encode(_make_claims(uid), "WRONG_SECRET_01234567890123456789", algorithm="HS256")
    elif case == "alg_none":
        import base64, json
        h = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
        p = base64.urlsafe_b64encode(json.dumps(_make_claims(uid)).encode()).rstrip(b"=").decode()
        token = f"{h}.{p}."

    with pytest.raises(AuthError):
        verify_supabase_jwt(token)


def test_missing_header_returns_401(client):
    resp = client.get("/api/v1/me")
    assert resp.status_code == 401
    resp2 = client.get("/api/v1/me", headers={"Authorization": "Basic abc"})
    assert resp2.status_code == 401
