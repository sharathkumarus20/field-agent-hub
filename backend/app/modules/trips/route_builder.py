"""Builds an ordered route from tracking pings and flags untracked segments.

A segment between two consecutive pings is considered *untracked* when the
time gap or straight-line distance between them exceeds configured thresholds
(e.g. the device lost GPS or connectivity). This lets the web admin highlight
portions of a trip where the agent's movement could not be observed.
"""
from __future__ import annotations

import datetime as dt
import math
from collections.abc import Sequence
from typing import TypedDict

from app.modules.trips.models import PingSource, TrackingPing

EARTH_RADIUS_KM = 6371.0088


class BoundaryFix(TypedDict):
    """A trip's start/end device fix (stored on the trip row, not as a ping)."""

    lat: float
    lng: float
    recorded_at: dt.datetime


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


def _boundary_point(boundary: BoundaryFix) -> dict:
    return {
        "lat": boundary["lat"],
        "lng": boundary["lng"],
        "recorded_at": boundary["recorded_at"],
        "source": PingSource.DEVICE.value,
        "accuracy": None,
    }


# A trip's start/end device fix closer than this to the adjacent ping is treated
# as the same location and skipped, so we never add a zero-length duplicate
# segment (well-tracked trips already have a ping at the start/end position).
_BOUNDARY_DEDUPE_METERS = 2.0


def build_route(
    pings: Sequence[TrackingPing],
    gap_seconds: float,
    gap_meters: float,
    start: BoundaryFix | None = None,
    end: BoundaryFix | None = None,
) -> dict:
    ordered = sorted(pings, key=lambda p: p.recorded_at)
    points = [_point(p) for p in ordered]

    # Fold the trip's start/end device fixes (stored on the trip row, not the
    # pings table) into the route as boundary points, so a short trip with few
    # or no pings still yields a drawable, measurable path. Skip a boundary that
    # essentially coincides with the adjacent ping so well-tracked trips are
    # left unchanged.
    # Dedupe each boundary against the chronological first/last PING (captured
    # before either boundary is appended, so appending start can't shift the
    # reference used for the end check). A boundary coinciding with its edge ping
    # is dropped, leaving well-tracked trips unchanged.
    first_ping = points[0] if points else None
    last_ping = points[-1] if points else None
    if start is not None and (
        first_ping is None
        or haversine_km(
            start["lat"], start["lng"], first_ping["lat"], first_ping["lng"]
        )
        * 1000
        > _BOUNDARY_DEDUPE_METERS
    ):
        points.append(_boundary_point(start))
    if end is not None and (
        last_ping is None
        or haversine_km(end["lat"], end["lng"], last_ping["lat"], last_ping["lng"])
        * 1000
        > _BOUNDARY_DEDUPE_METERS
    ):
        points.append(_boundary_point(end))

    # Re-sort so a boundary lands in true chronological order even if a ping's
    # device timestamp is skewed relative to the server's started_at/ended_at.
    points.sort(key=lambda pt: pt["recorded_at"])

    segments: list[dict] = []
    total_km = tracked_km = untracked_km = 0.0

    for current, nxt in zip(points, points[1:]):
        distance_km = haversine_km(
            current["lat"], current["lng"], nxt["lat"], nxt["lng"]
        )
        # Clamp to >= 0: after sorting this is non-negative, but guard against
        # duplicate timestamps / skew so a segment is never mis-flagged.
        duration_seconds = max(
            0.0, (nxt["recorded_at"] - current["recorded_at"]).total_seconds()
        )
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
                "start": current,
                "end": nxt,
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
