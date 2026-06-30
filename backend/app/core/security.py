"""Password hashing and JWT helpers."""
from __future__ import annotations

import datetime as dt

import bcrypt
import jwt

from app.core.config import settings

TOKEN_TYPE_ADMIN = "admin"
TOKEN_TYPE_EMPLOYEE = "employee"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    subject: str,
    token_type: str,
    expires_minutes: int,
    extra: dict | None = None,
) -> str:
    now = dt.datetime.now(dt.timezone.utc)
    payload: dict = {
        "sub": subject,
        "type": token_type,
        "iat": now,
        "exp": now + dt.timedelta(minutes=expires_minutes),
    }
    if extra:
        payload.update(extra)
    assert settings.jwt_secret is not None
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    assert settings.jwt_secret is not None
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
