"""Builds an ordered route from tracking pings and flags untracked segments.

A segment between two consecutive pings is considered *untracked* when the
time gap or straight-line distance between them exceeds configured thresholds
(e.g. the device lost GPS or connectivity). This lets the web admin highlight
portions of a trip where the agent's movement could not be observed.
"""
from __future__ import annotations

import math
from collections.abc import Sequence

from app.modules.trips.models import TrackingPing

EARTH_RADIUS_KM = 6371.0088


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def _point(ping: TrackingPing) -> dict:
    return {
        "lat": ping.lat,
        "lng": ping.lng,
        "recorded_at": ping.recorded_at,
        "source": ping.source.value,
        "accuracy": ping.accuracy,
    }


def build_route(
    pings: Sequence[TrackingPing],
    gap_seconds: float,
    gap_meters: float,
) -> dict:
    ordered = sorted(pings, key=lambda p: p.recorded_at)
    points = [_point(p) for p in ordered]

    segments: list[dict] = []
    total_km = tracked_km = untracked_km = 0.0

    for current, nxt in zip(ordered, ordered[1:]):
        distance_km = haversine_km(current.lat, current.lng, nxt.lat, nxt.lng)
        duration_seconds = (nxt.recorded_at - current.recorded_at).total_seconds()
        is_untracked = (
            duration_seconds > gap_seconds or distance_km * 1000 > gap_meters
        )
        total_km += distance_km
        if is_untracked:
            untracked_km += distance_km
        else:
            tracked_km += distance_km
        segments.append(
            {
                "type": "untracked" if is_untracked else "tracked",
                "start": _point(current),
                "end": _point(nxt),
                "distance_km": round(distance_km, 4),
                "duration_seconds": duration_seconds,
            }
        )

    return {
        "points": points,
        "segments": segments,
        "point_count": len(points),
        "untracked_segment_count": sum(
            1 for s in segments if s["type"] == "untracked"
        ),
        "total_distance_km": round(total_km, 4),
        "tracked_distance_km": round(tracked_km, 4),
        "untracked_distance_km": round(untracked_km, 4),
    }
