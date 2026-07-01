"""Google Geocoding client — converts a destination address to coordinates.

Best-effort and side-effect free: when no API key is configured, or the request
fails for any reason (network, quota, no results), ``geocode`` returns ``None``
and the caller proceeds without coordinates. This preserves the existing trip
flow, which always allowed a null destination lat/lng.

Uses only the standard library (no extra HTTP dependency) and a short timeout so
trip creation is never blocked for long.
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("app.geocoding")

_GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"
_TIMEOUT_SECONDS = 5.0


class GeocodingClient:
    """Thin wrapper over the Google Geocoding API.

    The API key is read from settings at call time (never hardcoded), so a key
    supplied via the environment is picked up after a normal process restart.
    """

    @property
    def enabled(self) -> bool:
        return bool(settings.google_maps_api_key)

    def geocode(self, address: str) -> dict | None:
        """Return ``{"lat": float, "lng": float}`` for ``address`` or ``None``."""
        address = (address or "").strip()
        if not address:
            return None

        api_key = settings.google_maps_api_key
        if not api_key:
            logger.debug("Google Maps API key not configured; skipping geocode")
            return None

        query = urllib.parse.urlencode({"address": address, "key": api_key})
        url = f"{_GEOCODE_URL}?{query}"
        try:
            with urllib.request.urlopen(url, timeout=_TIMEOUT_SECONDS) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:  # noqa: BLE001 - network/parse errors are non-fatal
            logger.warning("Geocoding request failed: %s", exc)
            return None

        api_status = payload.get("status")
        if api_status != "OK":
            logger.info("Geocoding returned status %s", api_status)
            return None

        results = payload.get("results") or []
        if not results:
            return None

        location = results[0].get("geometry", {}).get("location", {})
        lat = location.get("lat")
        lng = location.get("lng")
        if lat is None or lng is None:
            return None
        return {"lat": float(lat), "lng": float(lng)}


geocoding_client = GeocodingClient()
