"""Routes for trip lifecycle, tracking pings, and route playback."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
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
from app.modules.trips.places import places_client
from app.modules.trips.schemas import (
    DirectionsResult,
    DistanceResult,
    PingAccepted,
    PingBatchCreate,
    PlaceDetails,
    PlaceSuggestion,
    ReverseGeocodeResult,
    RouteResponse,
    TripCreate,
    TripLocationOptional,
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
    payload: TripLocationOptional,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    trip = service.get_owned_trip(db, trip_id, employee.id)
    return service.start_trip(db, trip, payload.lat, payload.lng)


@router.post("/trips/{trip_id}/end", response_model=TripRead)
def end_trip(
    trip_id: str,
    payload: TripLocationOptional,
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


# --- Destination search (Google Places + distance), for the trip create flow ---
@router.get("/places/autocomplete", response_model=list[PlaceSuggestion])
def places_autocomplete(
    query: str = Query(min_length=1, max_length=200),
    session_token: str | None = Query(default=None, max_length=64),
    # Optional caller position: biases (never restricts) results toward the
    # agent's area, like the Google Maps search box.
    origin_lat: float | None = Query(default=None, ge=-90, le=90),
    origin_lng: float | None = Query(default=None, ge=-180, le=180),
    _: FieldEmployee = Depends(get_current_employee),
):
    return places_client.autocomplete(query, session_token, origin_lat, origin_lng)


@router.get("/places/details", response_model=PlaceDetails)
def place_details(
    place_id: str = Query(min_length=1, max_length=512),
    session_token: str | None = Query(default=None, max_length=64),
    _: FieldEmployee = Depends(get_current_employee),
):
    details = places_client.place_details(place_id, session_token)
    if details is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Could not resolve that place.",
        )
    return details


@router.get("/places/distance", response_model=DistanceResult)
def places_distance(
    origin_lat: float = Query(ge=-90, le=90),
    origin_lng: float = Query(ge=-180, le=180),
    dest_lat: float = Query(ge=-90, le=90),
    dest_lng: float = Query(ge=-180, le=180),
    mode: str = Query(default="driving", pattern="^(driving|walking|bicycling|transit)$"),
    _: FieldEmployee = Depends(get_current_employee),
):
    result = places_client.distance(origin_lat, origin_lng, dest_lat, dest_lng, mode)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Distance is unavailable right now.",
        )
    return result


@router.get("/places/directions", response_model=DirectionsResult)
def places_directions(
    origin_lat: float = Query(ge=-90, le=90),
    origin_lng: float = Query(ge=-180, le=180),
    dest_lat: float = Query(ge=-90, le=90),
    dest_lng: float = Query(ge=-180, le=180),
    mode: str = Query(default="driving", pattern="^(driving|walking|bicycling|transit)$"),
    _: FieldEmployee = Depends(get_current_employee),
):
    result = places_client.directions(origin_lat, origin_lng, dest_lat, dest_lng, mode)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Route is unavailable right now.",
        )
    return result


@router.get("/places/reverse-geocode", response_model=ReverseGeocodeResult)
def places_reverse_geocode(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    _: FieldEmployee = Depends(get_current_employee),
):
    # Best-effort: returns {"formatted_address": null} when unresolvable so the
    # client can degrade gracefully (never a hard error for the create flow).
    return ReverseGeocodeResult(
        formatted_address=places_client.reverse_geocode(lat, lng)
    )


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
