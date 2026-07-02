"""Aggregate read logic for analytics (admin-wide and per-employee).

Everything is computed on the fly from the existing trip / tracking-ping data,
so adding analytics has no impact on any write path. Distance is folded from
tracking pings using the same tracked/untracked thresholds the route playback
uses (``settings.untracked_gap_*``), keeping the numbers consistent app-wide.
"""
from __future__ import annotations

import datetime as dt

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.base import utcnow
from app.modules.analytics.schemas import (
    AdminAnalyticsResponse,
    AdminAnalyticsTotals,
    BranchTripStat,
    CountItem,
    DailyCount,
    DistanceStat,
    EmployeeAnalyticsResponse,
    EmployeeAnalyticsTotals,
    EmployeeTripStat,
)
from app.modules.trips.models import TrackingPing, Trip, TripStatus
from app.modules.trips.route_builder import haversine_km
from app.modules.users.models import Branch, FieldEmployee


def _count(db: Session, stmt) -> int:
    return db.scalar(stmt) or 0


def _date_bounds() -> tuple[dt.datetime, dt.datetime, dt.datetime]:
    now = utcnow()
    start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_of_week = start_of_day - dt.timedelta(days=start_of_day.weekday())
    start_of_month = start_of_day.replace(day=1)
    return start_of_day, start_of_week, start_of_month


def _status_counts(db: Session, employee_id: str | None = None) -> dict[TripStatus, int]:
    stmt = select(Trip.status, func.count())
    if employee_id is not None:
        stmt = stmt.where(Trip.employee_id == employee_id)
    stmt = stmt.group_by(Trip.status)
    return {row[0]: row[1] for row in db.execute(stmt).all()}


def _transport_counts(db: Session, employee_id: str | None = None) -> list[CountItem]:
    stmt = select(Trip.mode_of_transport, func.count())
    if employee_id is not None:
        stmt = stmt.where(Trip.employee_id == employee_id)
    stmt = stmt.group_by(Trip.mode_of_transport).order_by(func.count().desc())
    return [CountItem(label=row[0], count=row[1]) for row in db.execute(stmt).all()]


def _completed_in_range(
    db: Session, start: dt.datetime, employee_id: str | None = None
) -> int:
    stmt = (
        select(func.count())
        .select_from(Trip)
        .where(Trip.status == TripStatus.COMPLETED, Trip.ended_at >= start)
    )
    if employee_id is not None:
        stmt = stmt.where(Trip.employee_id == employee_id)
    return _count(db, stmt)


def _completed_last_7_days(
    db: Session, employee_id: str | None = None
) -> list[DailyCount]:
    start_of_day, _, _ = _date_bounds()
    items: list[DailyCount] = []
    for offset in range(6, -1, -1):
        day = start_of_day - dt.timedelta(days=offset)
        nxt = day + dt.timedelta(days=1)
        stmt = (
            select(func.count())
            .select_from(Trip)
            .where(
                Trip.status == TripStatus.COMPLETED,
                Trip.ended_at >= day,
                Trip.ended_at < nxt,
            )
        )
        if employee_id is not None:
            stmt = stmt.where(Trip.employee_id == employee_id)
        items.append(DailyCount(date=day.date().isoformat(), count=_count(db, stmt)))
    return items


def _avg_trip_duration_minutes(
    db: Session, employee_id: str | None = None
) -> float:
    stmt = select(
        func.avg(func.extract("epoch", Trip.ended_at - Trip.started_at))
    ).where(
        Trip.status == TripStatus.COMPLETED,
        Trip.started_at.is_not(None),
        Trip.ended_at.is_not(None),
    )
    if employee_id is not None:
        stmt = stmt.where(Trip.employee_id == employee_id)
    seconds = db.scalar(stmt)
    return round(float(seconds) / 60.0, 1) if seconds else 0.0


def _per_trip_distance(
    db: Session, employee_id: str | None = None
) -> dict[str, list[float]]:
    """Fold tracking pings into per-trip [total, tracked, untracked] km.

    Streams pings ordered by trip so memory stays bounded regardless of volume.
    """
    stmt = select(TrackingPing)
    if employee_id is not None:
        stmt = stmt.join(Trip, TrackingPing.trip_id == Trip.id).where(
            Trip.employee_id == employee_id
        )
    stmt = stmt.order_by(TrackingPing.trip_id, TrackingPing.recorded_at)

    gap_seconds = settings.untracked_gap_seconds
    gap_meters = settings.untracked_gap_meters

    result: dict[str, list[float]] = {}
    prev: TrackingPing | None = None
    for ping in db.scalars(stmt).yield_per(500):
        acc = result.setdefault(ping.trip_id, [0.0, 0.0, 0.0])
        if prev is not None and prev.trip_id == ping.trip_id:
            distance_km = haversine_km(prev.lat, prev.lng, ping.lat, ping.lng)
            duration_seconds = (ping.recorded_at - prev.recorded_at).total_seconds()
            is_untracked = (
                duration_seconds > gap_seconds or distance_km * 1000 > gap_meters
            )
            acc[0] += distance_km
            if is_untracked:
                acc[2] += distance_km
            else:
                acc[1] += distance_km
        prev = ping
    return result


def _distance_totals(per_trip: dict[str, list[float]]) -> DistanceStat:
    total = tracked = untracked = 0.0
    for t, tr, un in per_trip.values():
        total += t
        tracked += tr
        untracked += un
    return DistanceStat(
        total_km=round(total, 2),
        tracked_km=round(tracked, 2),
        untracked_km=round(untracked, 2),
    )


def _trips_by_branch(db: Session) -> list[BranchTripStat]:
    out: list[BranchTripStat] = []
    for branch in db.scalars(select(Branch).order_by(Branch.name)).all():
        employee_count = _count(
            db,
            select(func.count())
            .select_from(FieldEmployee)
            .where(FieldEmployee.branch_id == branch.id),
        )
        base = (
            select(func.count())
            .select_from(Trip)
            .join(FieldEmployee, Trip.employee_id == FieldEmployee.id)
            .where(FieldEmployee.branch_id == branch.id)
        )
        out.append(
            BranchTripStat(
                branch_id=branch.id,
                branch_name=branch.name,
                employee_count=employee_count,
                total_trips=_count(db, base),
                active_trips=_count(db, base.where(Trip.status == TripStatus.ACTIVE)),
                completed_trips=_count(
                    db, base.where(Trip.status == TripStatus.COMPLETED)
                ),
            )
        )
    return out


def _top_employees(db: Session, limit: int = 10) -> list[EmployeeTripStat]:
    completed = func.sum(
        case((Trip.status == TripStatus.COMPLETED, 1), else_=0)
    )
    active = func.sum(case((Trip.status == TripStatus.ACTIVE, 1), else_=0))
    rows = db.execute(
        select(
            FieldEmployee.id,
            FieldEmployee.name,
            Branch.name,
            func.count(Trip.id),
            completed,
            active,
        )
        .select_from(FieldEmployee)
        .join(Trip, Trip.employee_id == FieldEmployee.id)
        .outerjoin(Branch, FieldEmployee.branch_id == Branch.id)
        .group_by(FieldEmployee.id, FieldEmployee.name, Branch.name)
        .order_by(func.count(Trip.id).desc())
        .limit(limit)
    ).all()
    return [
        EmployeeTripStat(
            employee_id=row[0],
            employee_name=row[1],
            branch_name=row[2],
            total_trips=int(row[3] or 0),
            completed_trips=int(row[4] or 0),
            active_trips=int(row[5] or 0),
        )
        for row in rows
    ]


def get_admin_analytics(db: Session) -> AdminAnalyticsResponse:
    start_of_day, start_of_week, start_of_month = _date_bounds()
    status = _status_counts(db)

    total_employees = _count(db, select(func.count()).select_from(FieldEmployee))
    active_employees = _count(
        db,
        select(func.count())
        .select_from(FieldEmployee)
        .where(FieldEmployee.is_active.is_(True)),
    )
    total_trips = sum(status.values())

    totals = AdminAnalyticsTotals(
        total_employees=total_employees,
        active_employees=active_employees,
        inactive_employees=total_employees - active_employees,
        total_branches=_count(db, select(func.count()).select_from(Branch)),
        total_trips=total_trips,
        trips_created=status.get(TripStatus.CREATED, 0),
        trips_active=status.get(TripStatus.ACTIVE, 0),
        trips_completed=status.get(TripStatus.COMPLETED, 0),
        trips_cancelled=status.get(TripStatus.CANCELLED, 0),
        completed_today=_completed_in_range(db, start_of_day),
        completed_this_week=_completed_in_range(db, start_of_week),
        completed_this_month=_completed_in_range(db, start_of_month),
        total_pings=_count(db, select(func.count()).select_from(TrackingPing)),
        avg_trips_per_employee=(
            round(total_trips / total_employees, 1) if total_employees else 0.0
        ),
        avg_trip_duration_minutes=_avg_trip_duration_minutes(db),
    )

    trips_by_status = [
        CountItem(label=s.value, count=status.get(s, 0)) for s in TripStatus
    ]

    return AdminAnalyticsResponse(
        totals=totals,
        distance=_distance_totals(_per_trip_distance(db)),
        trips_by_status=trips_by_status,
        trips_by_transport=_transport_counts(db),
        trips_by_branch=_trips_by_branch(db),
        top_employees=_top_employees(db),
        completed_last_7_days=_completed_last_7_days(db),
    )


def get_employee_analytics(
    db: Session, employee_id: str
) -> EmployeeAnalyticsResponse:
    start_of_day, start_of_week, start_of_month = _date_bounds()
    status = _status_counts(db, employee_id)
    total_trips = sum(status.values())

    per_trip = _per_trip_distance(db, employee_id)
    longest = max((v[0] for v in per_trip.values()), default=0.0)

    total_pings = _count(
        db,
        select(func.count())
        .select_from(TrackingPing)
        .join(Trip, TrackingPing.trip_id == Trip.id)
        .where(Trip.employee_id == employee_id),
    )

    totals = EmployeeAnalyticsTotals(
        total_trips=total_trips,
        trips_created=status.get(TripStatus.CREATED, 0),
        trips_active=status.get(TripStatus.ACTIVE, 0),
        trips_completed=status.get(TripStatus.COMPLETED, 0),
        trips_cancelled=status.get(TripStatus.CANCELLED, 0),
        completed_today=_completed_in_range(db, start_of_day, employee_id),
        completed_this_week=_completed_in_range(db, start_of_week, employee_id),
        completed_this_month=_completed_in_range(db, start_of_month, employee_id),
        total_pings=total_pings,
        avg_trip_duration_minutes=_avg_trip_duration_minutes(db, employee_id),
        longest_trip_km=round(longest, 2),
    )

    return EmployeeAnalyticsResponse(
        totals=totals,
        distance=_distance_totals(per_trip),
        trips_by_status=[
            CountItem(label=s.value, count=status.get(s, 0)) for s in TripStatus
        ],
        trips_by_transport=_transport_counts(db, employee_id),
        completed_last_7_days=_completed_last_7_days(db, employee_id),
    )
