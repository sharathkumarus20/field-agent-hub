"""Aggregate read logic for the admin dashboard."""
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.modules.dashboard.schemas import (
    BranchStat,
    DashboardSummary,
    DashboardSummaryResponse,
    MovementItem,
)
from app.modules.trips.models import TrackingPing, Trip, TripStatus
from app.modules.users.models import Branch, FieldEmployee


def _count(db: Session, stmt) -> int:
    return db.scalar(stmt) or 0


def get_summary(db: Session) -> DashboardSummaryResponse:
    start_of_day = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)

    summary = DashboardSummary(
        total_branches=_count(db, select(func.count()).select_from(Branch)),
        total_employees=_count(db, select(func.count()).select_from(FieldEmployee)),
        active_employees=_count(
            db,
            select(func.count())
            .select_from(FieldEmployee)
            .where(FieldEmployee.is_active.is_(True)),
        ),
        total_trips=_count(db, select(func.count()).select_from(Trip)),
        active_trips=_count(
            db,
            select(func.count())
            .select_from(Trip)
            .where(Trip.status == TripStatus.ACTIVE),
        ),
        completed_trips_today=_count(
            db,
            select(func.count())
            .select_from(Trip)
            .where(
                Trip.status == TripStatus.COMPLETED,
                Trip.ended_at >= start_of_day,
            ),
        ),
    )

    branches: list[BranchStat] = []
    for branch in db.scalars(select(Branch).order_by(Branch.name)).all():
        employee_count = _count(
            db,
            select(func.count())
            .select_from(FieldEmployee)
            .where(FieldEmployee.branch_id == branch.id),
        )
        active_trips = _count(
            db,
            select(func.count())
            .select_from(Trip)
            .join(FieldEmployee, Trip.employee_id == FieldEmployee.id)
            .where(
                FieldEmployee.branch_id == branch.id,
                Trip.status == TripStatus.ACTIVE,
            ),
        )
        branches.append(
            BranchStat(
                branch_id=branch.id,
                branch_name=branch.name,
                employee_count=employee_count,
                active_trips=active_trips,
            )
        )

    return DashboardSummaryResponse(summary=summary, branches=branches)


def get_movements(db: Session, limit: int = 50) -> list[MovementItem]:
    trips = db.scalars(
        select(Trip)
        .where(Trip.status == TripStatus.ACTIVE)
        .order_by(Trip.started_at.desc())
        .limit(limit)
    ).all()

    items: list[MovementItem] = []
    for trip in trips:
        last_ping = db.scalar(
            select(TrackingPing)
            .where(TrackingPing.trip_id == trip.id)
            .order_by(TrackingPing.recorded_at.desc())
        )
        ping_count = _count(
            db,
            select(func.count())
            .select_from(TrackingPing)
            .where(TrackingPing.trip_id == trip.id),
        )
        employee = trip.employee
        items.append(
            MovementItem(
                trip_id=trip.id,
                employee_id=employee.id,
                employee_name=employee.name,
                branch_name=employee.branch.name if employee.branch else None,
                mode_of_transport=trip.mode_of_transport,
                status=trip.status.value,
                started_at=trip.started_at,
                last_lat=last_ping.lat if last_ping else None,
                last_lng=last_ping.lng if last_ping else None,
                last_seen_at=last_ping.recorded_at if last_ping else None,
                ping_count=ping_count,
            )
        )
    return items
