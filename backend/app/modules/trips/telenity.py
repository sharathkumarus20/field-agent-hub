"""Stub client for Telenity SIM-based location fallback.

This is intentionally a stub. It is disabled unless TELENITY_ENABLED is set
and credentials are configured. When disabled (the default), callers receive
``None`` and the application falls back to device-based tracking only.

To go live, implement the real HTTP calls in ``get_location`` using
``settings.telenity_base_url`` and ``settings.telenity_api_key``.
"""
from __future__ import annotations

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("app.telenity")


class TelenityClient:
    def __init__(self) -> None:
        self.enabled = settings.telenity_enabled
        self.base_url = settings.telenity_base_url

    def get_location(self, phone_number: str) -> dict | None:
        """Return ``{"lat": ..., "lng": ...}`` or ``None`` when unavailable."""
        if not self.enabled:
            logger.debug(
                "Telenity disabled; skipping SIM location lookup for %s",
                phone_number,
            )
            return None
        # Real integration not implemented yet.
        logger.warning(
            "Telenity is enabled but the integration is not implemented; "
            "returning None for %s",
            phone_number,
        )
        return None


telenity_client = TelenityClient()
