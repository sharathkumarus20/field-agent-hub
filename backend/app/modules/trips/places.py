"""Google Places + Distance client for destination search.

Server-side wrappers over the Google Places Autocomplete, Place Details, and
Distance Matrix APIs. The confidential API key is read from settings at call
time (never hardcoded, never exposed to clients). All methods are best-effort:
on a missing key or any failure (network, quota, denied) they return an empty
list / ``None`` so callers degrade gracefully to plain free-text entry.

Uses only the standard library and a short timeout, matching the geocoding
client, so request handling is never blocked for long.
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("app.places")

_AUTOCOMPLETE_URL = "https://maps.googleapis.com/maps/api/place/autocomplete/json"
_DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json"
_DISTANCE_URL = "https://maps.googleapis.com/maps/api/distancematrix/json"
_TIMEOUT_SECONDS = 5.0


def _get_json(url: str, params: dict) -> dict | None:
    query = urllib.parse.urlencode(
        {k: v for k, v in params.items() if v is not None and v != ""}
    )
    try:
        with urllib.request.urlopen(f"{url}?{query}", timeout=_TIMEOUT_SECONDS) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:  # noqa: BLE001 - network/parse errors are non-fatal
        logger.warning("Places request failed: %s", exc)
        return None


class PlacesClient:
    """Thin wrapper over Google Places / Distance Matrix.

    The API key is read from settings at call time (never hardcoded), so a key
    supplied via the environment is picked up after a normal process restart.
    """

    @property
    def enabled(self) -> bool:
        return bool(settings.google_maps_api_key)

    def autocomplete(self, query: str, session_token: str | None = None) -> list[dict]:
        """Return address predictions for ``query`` (empty list on any failure)."""
        query = (query or "").strip()
        api_key = settings.google_maps_api_key
        if not query or not api_key:
            return []

        payload = _get_json(
            _AUTOCOMPLETE_URL,
            {"input": query, "key": api_key, "sessiontoken": session_token},
        )
        if not payload:
            return []

        api_status = payload.get("status")
        if api_status not in ("OK", "ZERO_RESULTS"):
            logger.info("Places autocomplete returned status %s", api_status)
            return []

        suggestions: list[dict] = []
        for pred in payload.get("predictions") or []:
            place_id = pred.get("place_id")
            description = pred.get("description")
            if not place_id or not description:
                continue
            fmt = pred.get("structured_formatting") or {}
            suggestions.append(
                {
                    "place_id": place_id,
                    "description": description,
                    "main_text": fmt.get("main_text") or description,
                    "secondary_text": fmt.get("secondary_text") or "",
                }
            )
        return suggestions

    def place_details(
        self, place_id: str, session_token: str | None = None
    ) -> dict | None:
        """Resolve a ``place_id`` to coordinates + a formatted address."""
        place_id = (place_id or "").strip()
        api_key = settings.google_maps_api_key
        if not place_id or not api_key:
            return None

        payload = _get_json(
            _DETAILS_URL,
            {
                "place_id": place_id,
                "key": api_key,
                "fields": "formatted_address,geometry,name",
                "sessiontoken": session_token,
            },
        )
        if not payload or payload.get("status") != "OK":
            if payload:
                logger.info("Place details returned status %s", payload.get("status"))
            return None

        result = payload.get("result") or {}
        location = result.get("geometry", {}).get("location", {})
        lat = location.get("lat")
        lng = location.get("lng")
        if lat is None or lng is None:
            return None
        return {
            "place_id": place_id,
            "formatted_address": result.get("formatted_address")
            or result.get("name")
            or "",
            "lat": float(lat),
            "lng": float(lng),
        }

    def distance(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
    ) -> dict | None:
        """Driving distance/duration between two coordinates (``None`` on failure)."""
        api_key = settings.google_maps_api_key
        if not api_key:
            return None

        payload = _get_json(
            _DISTANCE_URL,
            {
                "origins": f"{origin_lat},{origin_lng}",
                "destinations": f"{dest_lat},{dest_lng}",
                "key": api_key,
                "units": "metric",
            },
        )
        if not payload or payload.get("status") != "OK":
            if payload:
                logger.info("Distance matrix returned status %s", payload.get("status"))
            return None

        rows = payload.get("rows") or []
        elements = (rows[0].get("elements") if rows else None) or []
        if not elements:
            return None

        element = elements[0]
        if element.get("status") != "OK":
            logger.info("Distance element status %s", element.get("status"))
            return None

        distance = element.get("distance") or {}
        duration = element.get("duration") or {}
        return {
            "distance_text": distance.get("text") or "",
            "distance_meters": int(distance.get("value") or 0),
            "duration_text": duration.get("text") or "",
            "duration_seconds": int(duration.get("value") or 0),
        }


places_client = PlacesClient()
