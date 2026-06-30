"""Trip lifecycle and tracking-ping business logic."""
from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.base import utcnow
from app.modules.trips.models import TrackingPing, Trip, TripStatus
from app.modules.trips.route_builder import build_route
from app.modules.trips.schemas import PingCreate, TripCreate
from app.modules.users.models import FieldEmployee


def create_trip(db: Session, employee_id: str, data: TripCreate) -> Trip:
    trip = Trip(
        employee_id=employee_id,
        mode_of_transport=data.mode_of_transport.strip(),
        destination_text=data.destination_text.strip(),
        destination_lat=data.destination_lat,
        destination_lng=data.destination_lng,
        status=TripStatus.CREATED,
    )
    db.add(trip)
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


def start_trip(db: Session, trip: Trip, lat: float, lng: float) -> Trip:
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


def end_trip(db: Session, trip: Trip, lat: float, lng: float) -> Trip:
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
    records = [
        TrackingPing(
            trip_id=trip.id,
            lat=p.lat,
            lng=p.lng,
            accuracy=p.accuracy,
            source=p.source,
            recorded_at=p.recorded_at or now,
        )
        for p in pings
    ]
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
    route = build_route(
        pings,
        gap_seconds=settings.untracked_gap_seconds,
        gap_meters=settings.untracked_gap_meters,
    )
    route["trip_id"] = trip.id
    return route
