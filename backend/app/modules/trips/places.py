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
import re
import urllib.parse
import urllib.request

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("app.places")

_AUTOCOMPLETE_URL = "https://maps.googleapis.com/maps/api/place/autocomplete/json"
_DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json"
_DISTANCE_URL = "https://maps.googleapis.com/maps/api/distancematrix/json"
_GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"
_DIRECTIONS_URL = "https://maps.googleapis.com/maps/api/directions/json"
_TIMEOUT_SECONDS = 5.0

# Travel modes supported by the Google Distance Matrix / Directions APIs.
VALID_TRAVEL_MODES = ("driving", "walking", "bicycling", "transit")


def _decode_polyline(encoded: str) -> list[dict]:
    """Decode a Google "encoded polyline" string into ``[{lat, lng}, ...]``.

    Implements Google's standard polyline algorithm using only the standard
    library. Returns an empty list on malformed input rather than raising.
    """
    points: list[dict] = []
    index = 0
    lat = 0
    lng = 0
    length = len(encoded)
    try:
        while index < length:
            for is_lat in (True, False):
                shift = 0
                result = 0
                while True:
                    byte = ord(encoded[index]) - 63
                    index += 1
                    result |= (byte & 0x1F) << shift
                    shift += 5
                    if byte < 0x20:
                        break
                delta = ~(result >> 1) if (result & 1) else (result >> 1)
                if is_lat:
                    lat += delta
                else:
                    lng += delta
            points.append({"lat": lat / 1e5, "lng": lng / 1e5})
    except (IndexError, ValueError):
        return points
    return points


_HTML_TAG_RE = re.compile(r"<[^>]+>")


def _strip_html(text: str) -> str:
    """Turn Google's HTML turn instructions into plain text (never raises)."""
    cleaned = _HTML_TAG_RE.sub(" ", text or "")
    cleaned = cleaned.replace("&nbsp;", " ").replace("&amp;", "&")
    return re.sub(r"\s+", " ", cleaned).strip()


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

    def autocomplete(
        self,
        query: str,
        session_token: str | None = None,
        origin_lat: float | None = None,
        origin_lng: float | None = None,
    ) -> list[dict]:
        """Return place predictions for ``query`` (empty list on any failure).

        No ``types`` filter is applied, so every kind of place Google Maps
        knows (addresses, POIs, businesses, landmarks) is searchable. When the
        caller supplies its current coordinates, results are *biased* (not
        restricted) toward that area — the same behaviour as the Google Maps
        search box, which ranks nearby matches first.
        """
        query = (query or "").strip()
        api_key = settings.google_maps_api_key
        if not query or not api_key:
            return []

        params: dict = {"input": query, "key": api_key, "sessiontoken": session_token}
        if origin_lat is not None and origin_lng is not None:
            params["location"] = f"{origin_lat},{origin_lng}"
            params["radius"] = 50000  # 50 km bias (not a hard restriction)

        payload = _get_json(_AUTOCOMPLETE_URL, params)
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
        mode: str = "driving",
    ) -> dict | None:
        """Distance/duration between two coordinates for a travel ``mode``.

        ``mode`` is one of ``VALID_TRAVEL_MODES`` (unknown values fall back to
        driving). Returns ``None`` on any failure.
        """
        api_key = settings.google_maps_api_key
        if not api_key:
            return None

        travel_mode = mode if mode in VALID_TRAVEL_MODES else "driving"
        params = {
            "origins": f"{origin_lat},{origin_lng}",
            "destinations": f"{dest_lat},{dest_lng}",
            "key": api_key,
            "units": "metric",
            "mode": travel_mode,
        }
        if travel_mode == "transit":
            # Transit estimates need a departure time; "now" mirrors Google Maps.
            params["departure_time"] = "now"

        payload = _get_json(_DISTANCE_URL, params)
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
            "mode": travel_mode,
        }

    def directions(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        mode: str = "driving",
    ) -> dict | None:
        """Road route between two coordinates for a travel ``mode``.

        Returns the decoded overview polyline (``points``) plus distance/ETA, so
        the client can draw the actual driving route (like Google Maps) instead
        of a straight line. ``None`` on any failure (unset key, network, no
        route), letting the caller fall back to a straight planned line.
        """
        api_key = settings.google_maps_api_key
        if not api_key:
            return None

        travel_mode = mode if mode in VALID_TRAVEL_MODES else "driving"
        params = {
            "origin": f"{origin_lat},{origin_lng}",
            "destination": f"{dest_lat},{dest_lng}",
            "key": api_key,
            "mode": travel_mode,
        }
        if travel_mode == "transit":
            params["departure_time"] = "now"

        payload = _get_json(_DIRECTIONS_URL, params)
        if not payload or payload.get("status") != "OK":
            if payload:
                logger.info("Directions returned status %s", payload.get("status"))
            return None

        routes = payload.get("routes") or []
        if not routes:
            return None
        route = routes[0]
        overview = (route.get("overview_polyline") or {}).get("points") or ""
        points = _decode_polyline(overview) if overview else []

        legs = route.get("legs") or []
        leg = legs[0] if legs else {}
        distance = leg.get("distance") or {}
        duration = leg.get("duration") or {}

        # Per-step maneuvers (turn-left / turn-slight-right / …) so the client
        # can show turn-by-turn guidance as the agent nears each crossing.
        steps_out: list[dict] = []
        for step in leg.get("steps") or []:
            start = step.get("start_location") or {}
            end = step.get("end_location") or {}
            if (
                start.get("lat") is None
                or start.get("lng") is None
                or end.get("lat") is None
                or end.get("lng") is None
            ):
                continue
            step_dist = step.get("distance") or {}
            steps_out.append(
                {
                    "maneuver": step.get("maneuver") or "",
                    "instruction": _strip_html(step.get("html_instructions") or ""),
                    "distance_text": step_dist.get("text") or "",
                    "distance_meters": int(step_dist.get("value") or 0),
                    "start_lat": float(start["lat"]),
                    "start_lng": float(start["lng"]),
                    "end_lat": float(end["lat"]),
                    "end_lng": float(end["lng"]),
                }
            )

        return {
            "points": points,
            "distance_text": distance.get("text") or "",
            "distance_meters": int(distance.get("value") or 0),
            "duration_text": duration.get("text") or "",
            "duration_seconds": int(duration.get("value") or 0),
            "mode": travel_mode,
            "steps": steps_out,
        }

    def reverse_geocode(self, lat: float, lng: float) -> str | None:
        """Resolve coordinates to a human-readable address (``None`` on failure)."""
        api_key = settings.google_maps_api_key
        if not api_key:
            return None

        payload = _get_json(
            _GEOCODE_URL,
            {"latlng": f"{lat},{lng}", "key": api_key},
        )
        if not payload or payload.get("status") != "OK":
            if payload:
                logger.info("Reverse geocode returned status %s", payload.get("status"))
            return None

        results = payload.get("results") or []
        if not results:
            return None
        address = results[0].get("formatted_address")
        return str(address) if address else None


places_client = PlacesClient()
