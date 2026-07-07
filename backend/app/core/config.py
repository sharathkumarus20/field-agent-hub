"""Application configuration loaded from environment variables.

All configuration is environment-driven. Nothing sensitive is hardcoded:
secrets and connection strings are read from the process environment (or an
local .env file). See `backend/.env` for the full list of variables.
"""
from __future__ import annotations

from functools import lru_cache

from typing import Annotated

from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


def _enforce_sslmode(url: str) -> str:
    """Pin ``sslmode=require`` on Postgres connection URLs.

    libpq's default ``sslmode=prefer`` silently falls back to an
    unencrypted connection if the server stops offering SSL, so we
    require encryption in transit explicitly. An ``sslmode`` already
    present in the URL is respected (e.g. ``disable`` for a local
    test database, or the stricter ``verify-full``).
    """
    parts = urlsplit(url)
    if not parts.scheme.startswith(("postgres", "postgresql")):
        return url
    query = parse_qs(parts.query, keep_blank_values=True)
    if "sslmode" in query:
        return url
    query["sslmode"] = ["require"]
    return urlunsplit(parts._replace(query=urlencode(query, doseq=True)))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # --- Application ---
    app_name: str = "Customer Service Field Agent API"
    environment: str = "development"
    api_prefix: str = "/api"
    debug: bool = True

    # --- Server ---
    host: str = "0.0.0.0"
    port: int = 8080

    # --- Database (required) ---
    # DATABASE_URL is the default connection string. APP_DATABASE_URL, when
    # set, takes precedence — use it to point the app at an external database
    # (e.g. AWS RDS) when the platform manages/overwrites DATABASE_URL.
    # At least one of the two must be set.
    database_url: str | None = None
    app_database_url: str | None = None

    # --- Auth / JWT ---
    # JWT_SECRET is preferred; falls back to SESSION_SECRET if not provided.
    jwt_secret: str | None = None
    session_secret: str | None = None
    jwt_algorithm: str = "HS256"
    admin_token_expire_minutes: int = 60 * 24
    employee_token_expire_minutes: int = 60 * 24 * 7

    # --- OTP (dev/mock; no real SMS) ---
    otp_length: int = 6
    otp_expire_minutes: int = 5
    # When true, the generated OTP is returned in the API response and logged
    # so it can be used without a real SMS provider. Safe-by-default: if left
    # unset it is enabled only outside production (resolved in the validator).
    otp_dev_mode: bool | None = None

    # --- Consent ---
    default_consent_interval_days: int = 30

    # --- Tracking / untracked-segment detection ---
    untracked_gap_seconds: int = 120
    untracked_gap_meters: float = 300.0

    # --- Telenity SIM fallback (stub; disabled until credentials provided) ---
    telenity_enabled: bool = False
    telenity_base_url: str = ""
    telenity_api_key: str | None = None

    # --- Google Maps (server-side, confidential) ---
    # Optional server-side key powering: geocoding of trip destinations,
    # destination autocomplete + place details, and distance/duration lookups.
    # Best-effort everywhere: if unset or a request fails, features degrade
    # gracefully (coordinates stay null, autocomplete returns no results) and
    # the existing flow is unaffected. Never exposed to clients.
    google_maps_api_key: str | None = None

    # --- CORS ---
    # NoDecode: keep the raw "a,b,c" string from .env / env vars so the
    # comma-splitting validator below handles it (otherwise pydantic-settings
    # tries to JSON-decode list fields and fails on plain strings like "*").
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["*"]
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_cors(cls, v: object) -> object:
        if isinstance(v, str):
            stripped = v.strip()
            if not stripped:
                return ["*"]
            return [o.strip() for o in stripped.split(",") if o.strip()]
        return v

    @model_validator(mode="after")
    def _resolve_database_url(self) -> "Settings":
        # APP_DATABASE_URL (when set and non-empty) overrides DATABASE_URL.
        if self.app_database_url and self.app_database_url.strip():
            self.database_url = self.app_database_url.strip()
        if not self.database_url or not self.database_url.strip():
            raise RuntimeError(
                "A database connection string is required: "
                "set DATABASE_URL (or APP_DATABASE_URL)."
            )
        self.database_url = _enforce_sslmode(self.database_url.strip())
        return self

    @model_validator(mode="after")
    def _resolve_secret(self) -> "Settings":
        if not self.jwt_secret:
            self.jwt_secret = self.session_secret
        if not self.jwt_secret:
            raise RuntimeError(
                "A signing secret is required: set JWT_SECRET (or SESSION_SECRET)."
            )
        return self

    @model_validator(mode="after")
    def _resolve_otp_dev_mode(self) -> "Settings":
        # Safe-by-default: when not explicitly configured, only echo/log OTPs
        # outside production so codes are never exposed in a live environment.
        if self.otp_dev_mode is None:
            self.otp_dev_mode = self.environment.strip().lower() != "production"
        return self

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


settings = get_settings()
