"""Schemas for trips, tracking pings, and route playback."""
from __future__ import annotations

import datetime as dt

from pydantic import BaseModel, ConfigDict, Field

from app.modules.trips.models import PingSource, TripStatus
from app.modules.users.schemas import EmployeeRead


class TripCreate(BaseModel):
    mode_of_transport: str = Field(min_length=1, max_length=50)
    destination_text: str = Field(min_length=1, max_length=500)
    destination_lat: float | None = Field(default=None, ge=-90, le=90)
    destination_lng: float | None = Field(default=None, ge=-180, le=180)
    # When set, links this trip to an admin assignment (the agent tapped an
    # "assigned trip"). The assignment must belong to the calling agent and be
    # in ASSIGNED status; it is then marked STARTED and its customer carried over.
    assignment_id: str | None = Field(default=None, max_length=36)


class TripLocation(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class TripLocationOptional(BaseModel):
    """Start/end position. Optional: agents may start a trip where GPS is
    unavailable (e.g. the web preview or a device without a fix); the trip
    still transitions and coordinates stay null."""

    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class PingCreate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float | None = None
    source: PingSource = PingSource.DEVICE
    recorded_at: dt.datetime | None = None
    # Stable device-generated id used to de-duplicate retried pings.
    client_id: str | None = Field(default=None, max_length=64)


class PingBatchCreate(BaseModel):
    pings: list[PingCreate] = Field(min_length=1)


class PingAccepted(BaseModel):
    accepted: int


class TripRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    employee_id: str
    mode_of_transport: str
    destination_text: str
    customer_name: str | None = None
    destination_lat: float | None = None
    destination_lng: float | None = None
    start_lat: float | None = None
    start_lng: float | None = None
    end_lat: float | None = None
    end_lng: float | None = None
    status: TripStatus
    started_at: dt.datetime | None = None
    ended_at: dt.datetime | None = None
    created_at: dt.datetime
    employee: EmployeeRead | None = None


class PlaceSuggestion(BaseModel):
    place_id: str
    description: str
    main_text: str
    secondary_text: str = ""


class PlaceDetails(BaseModel):
    place_id: str
    formatted_address: str
    lat: float
    lng: float


class DistanceResult(BaseModel):
    distance_text: str
    distance_meters: int
    duration_text: str
    duration_seconds: int
    # Travel mode the estimate was computed for (driving/walking/bicycling/transit).
    mode: str = "driving"


class DirectionsPoint(BaseModel):
    lat: float
    lng: float


class DirectionsStep(BaseModel):
    # A single road step with its turn maneuver (turn-left / turn-slight-right /
    # roundabout-left / …). Empty maneuver means continue straight.
    maneuver: str = ""
    instruction: str = ""
    distance_text: str = ""
    distance_meters: int = 0
    start_lat: float
    start_lng: float
    end_lat: float
    end_lng: float


class DirectionsResult(BaseModel):
    # Decoded overview polyline (the actual road route) plus distance/ETA.
    points: list[DirectionsPoint]
    distance_text: str
    distance_meters: int
    duration_text: str
    duration_seconds: int
    mode: str = "driving"
    steps: list[DirectionsStep] = []


class ReverseGeocodeResult(BaseModel):
    # Best-effort: null when the address can't be resolved.
    formatted_address: str | None = None


class RoutePoint(BaseModel):
    lat: float
    lng: float
    recorded_at: dt.datetime
    source: str
    accuracy: float | None = None


class RouteSegment(BaseModel):
    type: str
    start: RoutePoint
    end: RoutePoint
    distance_km: float
    duration_seconds: float


class RouteResponse(BaseModel):
    trip_id: str
    points: list[RoutePoint]
    segments: list[RouteSegment]
    point_count: int
    untracked_segment_count: int
    # Actual distance travelled (tracked + untracked, from GPS pings).
    total_distance_km: float
    tracked_distance_km: float
    untracked_distance_km: float
    # Google route distance between the trip's start and destination
    # (best-effort; null when coordinates or the Maps key are unavailable).
    planned_distance_km: float | None = None
    # Decoded Google road-route polyline between start and destination
    # (best-effort; empty when unavailable) so the web admin map can draw the
    # intended route even when GPS coverage is sparse.
    planned_route: list[DirectionsPoint] = []
