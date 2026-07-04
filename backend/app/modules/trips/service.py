"""Trip lifecycle and tracking-ping business logic."""
from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.base import utcnow
from app.modules.assignments.models import AssignmentStatus, TripAssignment
from app.modules.trips.geocoding import geocoding_client
from app.modules.trips.models import TrackingPing, Trip, TripStatus
from app.modules.trips.places import places_client
from app.modules.trips.route_builder import BoundaryFix, build_route
from app.modules.trips.schemas import PingCreate, TripCreate
from app.modules.users.models import FieldEmployee


def _travel_mode(mode_of_transport: str) -> str:
    """Map a stored transport type to a Google travel mode (mirrors the
    client's ``transportTravelMode``)."""
    normalized = (mode_of_transport or "").strip().upper()
    if normalized == "WALKING":
        return "walking"
    if normalized in ("BUS", "METRO"):
        return "transit"
    # 2/3/4-wheeler and anything unknown → road driving estimate.
    return "driving"


# Memoize the Google planned distance per trip so the web admin's 5s polling of
# an ACTIVE trip does not re-hit the Distance Matrix API on every refresh. The
# start/destination coordinates don't change once set, so the signature (below)
# only changes when they do — keeping the value correct while avoiding repeat
# external calls. Both hits and misses are cached (a miss for a fixed
# start/dest/mode won't turn into a hit on retry), so degraded API conditions
# don't cause per-poll call churn.
_planned_distance_cache: dict[str, float | None] = {}

# Same rationale as the distance cache above: memoize the planned road-route
# polyline per trip so the web admin's 5s ACTIVE-trip polling never re-hits the
# Directions API. Cached on both hit and miss.
_planned_route_cache: dict[str, list[dict]] = {}


def _planned_distance_km(trip: Trip, fallback_start: dict | None) -> float | None:
    """Google route distance (km) between the trip's start and destination.

    Best-effort: returns ``None`` when coordinates or the Maps key are
    unavailable (or Google returns no route), so callers degrade gracefully.
    """
    start_lat = trip.start_lat
    start_lng = trip.start_lng
    # A trip may have started without a GPS fix; fall back to the first ping.
    if (start_lat is None or start_lng is None) and fallback_start is not None:
        start_lat = fallback_start.get("lat")
        start_lng = fallback_start.get("lng")

    if (
        start_lat is None
        or start_lng is None
        or trip.destination_lat is None
        or trip.destination_lng is None
    ):
        return None

    mode = _travel_mode(trip.mode_of_transport)
    signature = (
        f"{trip.id}:{start_lat:.5f},{start_lng:.5f}:"
        f"{trip.destination_lat:.5f},{trip.destination_lng:.5f}:{mode}"
    )
    if signature in _planned_distance_cache:
        return _planned_distance_cache[signature]

    result = places_client.distance(
        start_lat, start_lng, trip.destination_lat, trip.destination_lng, mode
    )
    km = round(result["distance_meters"] / 1000, 4) if result else None
    _planned_distance_cache[signature] = km
    return km


def _planned_route_points(trip: Trip, fallback_start: dict | None) -> list[dict]:
    """Decoded Google road-route polyline (``[{lat, lng}, ...]``) between the
    trip's start and destination.

    Best-effort: returns ``[]`` when coordinates or the Maps key are
    unavailable (or Google returns no route), so the web map degrades to
    drawing just the start/destination markers.
    """
    start_lat = trip.start_lat
    start_lng = trip.start_lng
    # A trip may have started without a GPS fix; fall back to the first ping.
    if (start_lat is None or start_lng is None) and fallback_start is not None:
        start_lat = fallback_start.get("lat")
        start_lng = fallback_start.get("lng")

    if (
        start_lat is None
        or start_lng is None
        or trip.destination_lat is None
        or trip.destination_lng is None
    ):
        return []

    mode = _travel_mode(trip.mode_of_transport)
    signature = (
        f"{trip.id}:{start_lat:.5f},{start_lng:.5f}:"
        f"{trip.destination_lat:.5f},{trip.destination_lng:.5f}:{mode}"
    )
    if signature in _planned_route_cache:
        return _planned_route_cache[signature]

    result = places_client.directions(
        start_lat, start_lng, trip.destination_lat, trip.destination_lng, mode
    )
    points = (result.get("points") or []) if result else []
    _planned_route_cache[signature] = points
    return points


def create_trip(db: Session, employee_id: str, data: TripCreate) -> Trip:
    # A field agent may only run one trip at a time. Reject a new trip while an
    # ACTIVE ("in progress") trip already exists for this employee. This is the
    # authoritative guard behind the mobile client's UX guard; CREATED trips are
    # intentionally allowed so the normal create -> start -> end flow is intact.
    active_trip = db.scalars(
        select(Trip.id).where(
            Trip.employee_id == employee_id,
            Trip.status == TripStatus.ACTIVE,
        )
    ).first()
    if active_trip is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a trip in progress. Finish it before starting a new one.",
        )

    destination_text = data.destination_text.strip()
    destination_lat = data.destination_lat
    destination_lng = data.destination_lng

    # Best-effort: when the client did not supply coordinates, resolve them from
    # the destination address via Google Geocoding. Failures are swallowed so
    # trip creation always succeeds (coordinates simply remain null, as before).
    if destination_lat is None or destination_lng is None:
        coords = geocoding_client.geocode(destination_text)
        if coords is not None:
            destination_lat = coords["lat"]
            destination_lng = coords["lng"]

    # If this trip is being started from an admin assignment, validate it up
    # front (before creating the trip) so a bad link never leaves an orphan.
    assignment = None
    if data.assignment_id:
        assignment = db.get(TripAssignment, data.assignment_id)
        if (
            assignment is None
            or assignment.employee_id != employee_id
            or assignment.status != AssignmentStatus.ASSIGNED
            or assignment.trip_id is not None
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This assigned trip is not available to start.",
            )

    trip = Trip(
        employee_id=employee_id,
        mode_of_transport=data.mode_of_transport.strip(),
        destination_text=destination_text,
        destination_lat=destination_lat,
        destination_lng=destination_lng,
        customer_name=assignment.customer_name if assignment else None,
        status=TripStatus.CREATED,
    )
    db.add(trip)
    db.flush()

    # Link the assignment to the freshly created trip and mark it started so it
    # disappears from the agent's "assigned trips" list.
    if assignment is not None:
        assignment.trip_id = trip.id
        assignment.status = AssignmentStatus.STARTED
        assignment.started_at = utcnow()
        db.add(assignment)

    db.commit()
    db.refresh(trip)
    return trip


def get_trip(db: Session, trip_id: str) -> Trip:
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found"
        )
    return trip


def get_owned_trip(db: Session, trip_id: str, employee_id: str) -> Trip:
    trip = get_trip(db, trip_id)
    if trip.employee_id != employee_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this trip",
        )
    return trip


def start_trip(
    db: Session, trip: Trip, lat: float | None, lng: float | None
) -> Trip:
    if trip.status != TripStatus.CREATED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Trip cannot be started from status {trip.status.value}",
        )
    trip.status = TripStatus.ACTIVE
    trip.start_lat = lat
    trip.start_lng = lng
    trip.started_at = utcnow()
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return trip


def end_trip(
    db: Session, trip: Trip, lat: float | None, lng: float | None
) -> Trip:
    if trip.status != TripStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Trip cannot be ended from status {trip.status.value}",
        )
    trip.status = TripStatus.COMPLETED
    trip.end_lat = lat
    trip.end_lng = lng
    trip.ended_at = utcnow()
    db.add(trip)

    # If this trip came from an admin assignment, reflect the completion back on
    # the assignment so the web admin no longer shows it as STARTED.
    assignment = db.scalars(
        select(TripAssignment).where(TripAssignment.trip_id == trip.id)
    ).first()
    if assignment is not None and assignment.status == AssignmentStatus.STARTED:
        assignment.status = AssignmentStatus.COMPLETED
        db.add(assignment)

    db.commit()
    db.refresh(trip)
    return trip


def add_pings(db: Session, trip: Trip, pings: list[PingCreate]) -> int:
    if trip.status != TripStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Pings can only be recorded for an active trip",
        )
    now = utcnow()

    # De-duplicate retried pings by their stable client_id. A client may resend
    # a batch after a lost ack (no-signal areas), so points with a client_id
    # already stored for this trip — or repeated within this batch — are skipped.
    client_ids = [p.client_id for p in pings if p.client_id]
    existing: set[str] = set()
    if client_ids:
        existing = set(
            db.scalars(
                select(TrackingPing.client_id).where(
                    TrackingPing.trip_id == trip.id,
                    TrackingPing.client_id.in_(client_ids),
                )
            ).all()
        )

    seen_in_batch: set[str] = set()
    records: list[TrackingPing] = []
    for p in pings:
        if p.client_id:
            if p.client_id in existing or p.client_id in seen_in_batch:
                continue
            seen_in_batch.add(p.client_id)
        records.append(
            TrackingPing(
                trip_id=trip.id,
                client_id=p.client_id,
                lat=p.lat,
                lng=p.lng,
                accuracy=p.accuracy,
                source=p.source,
                recorded_at=p.recorded_at or now,
            )
        )

    if records:
        db.add_all(records)
        db.commit()
    return len(records)


def list_trips(
    db: Session,
    employee_id: str | None = None,
    branch_id: str | None = None,
    trip_status: TripStatus | None = None,
) -> list[Trip]:
    stmt = select(Trip).order_by(Trip.created_at.desc())
    if employee_id:
        stmt = stmt.where(Trip.employee_id == employee_id)
    if branch_id:
        stmt = stmt.join(
            FieldEmployee, Trip.employee_id == FieldEmployee.id
        ).where(FieldEmployee.branch_id == branch_id)
    if trip_status is not None:
        stmt = stmt.where(Trip.status == trip_status)
    return list(db.scalars(stmt).all())


def get_route(db: Session, trip_id: str) -> dict:
    trip = get_trip(db, trip_id)
    pings = list(
        db.scalars(
            select(TrackingPing)
            .where(TrackingPing.trip_id == trip.id)
            .order_by(TrackingPing.recorded_at)
        ).all()
    )
    start_fix: BoundaryFix | None = None
    if trip.start_lat is not None and trip.start_lng is not None:
        start_fix = {
            "lat": trip.start_lat,
            "lng": trip.start_lng,
            "recorded_at": trip.started_at or trip.created_at,
        }
    end_fix: BoundaryFix | None = None
    if (
        trip.end_lat is not None
        and trip.end_lng is not None
        and trip.ended_at is not None
    ):
        end_fix = {
            "lat": trip.end_lat,
            "lng": trip.end_lng,
            "recorded_at": trip.ended_at,
        }
    route = build_route(
        pings,
        gap_seconds=settings.untracked_gap_seconds,
        gap_meters=settings.untracked_gap_meters,
        start=start_fix,
        end=end_fix,
    )
    route["trip_id"] = trip.id
    # Fallback start for planned distance must be a REAL first ping (pings are
    # ordered by recorded_at) — never a synthetic start/end boundary, or an
    # end-only trip would compute distance from the destination back to itself.
    first_ping = pings[0] if pings else None
    fallback_start = (
        {"lat": first_ping.lat, "lng": first_ping.lng} if first_ping else None
    )
    route["planned_distance_km"] = _planned_distance_km(trip, fallback_start)
    route["planned_route"] = _planned_route_points(trip, fallback_start)
    return route
