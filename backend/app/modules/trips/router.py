"""Routes for trip lifecycle, tracking pings, and route playback."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.deps import (
    Principal,
    get_current_admin,
    get_current_employee,
    get_current_principal,
)
from app.modules.auth.models import Admin
from app.modules.trips import service
from app.modules.trips.models import Trip, TripStatus
from app.modules.trips.schemas import (
    PingAccepted,
    PingBatchCreate,
    RouteResponse,
    TripCreate,
    TripLocation,
    TripRead,
)
from app.modules.users.models import FieldEmployee

router = APIRouter(tags=["trips"])


def _authorize_view(principal: Principal, trip: Trip) -> None:
    if principal.is_admin:
        return
    if principal.employee is not None and principal.employee.id == trip.employee_id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have access to this trip",
    )


# --- Employee actions ---
@router.post("/trips", response_model=TripRead, status_code=status.HTTP_201_CREATED)
def create_trip(
    payload: TripCreate,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    return service.create_trip(db, employee.id, payload)


@router.post("/trips/{trip_id}/start", response_model=TripRead)
def start_trip(
    trip_id: str,
    payload: TripLocation,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    trip = service.get_owned_trip(db, trip_id, employee.id)
    return service.start_trip(db, trip, payload.lat, payload.lng)


@router.post("/trips/{trip_id}/end", response_model=TripRead)
def end_trip(
    trip_id: str,
    payload: TripLocation,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    trip = service.get_owned_trip(db, trip_id, employee.id)
    return service.end_trip(db, trip, payload.lat, payload.lng)


@router.post("/trips/{trip_id}/pings", response_model=PingAccepted)
def add_pings(
    trip_id: str,
    payload: PingBatchCreate,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    trip = service.get_owned_trip(db, trip_id, employee.id)
    accepted = service.add_pings(db, trip, payload.pings)
    return PingAccepted(accepted=accepted)


@router.get("/me/trips", response_model=list[TripRead])
def list_my_trips(
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    return service.list_trips(db, employee_id=employee.id)


# --- Admin listing ---
@router.get("/trips", response_model=list[TripRead])
def list_trips(
    employee_id: str | None = None,
    branch_id: str | None = None,
    trip_status: TripStatus | None = None,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.list_trips(db, employee_id, branch_id, trip_status)


# --- Shared: admin or the owning employee ---
@router.get("/trips/{trip_id}", response_model=TripRead)
def get_trip(
    trip_id: str,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    trip = service.get_trip(db, trip_id)
    _authorize_view(principal, trip)
    return trip


@router.get("/trips/{trip_id}/route", response_model=RouteResponse)
def get_trip_route(
    trip_id: str,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    trip = service.get_trip(db, trip_id)
    _authorize_view(principal, trip)
    return service.get_route(db, trip_id)
