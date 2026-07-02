"""Schemas for analytics aggregates (admin-wide and per-employee).

All values are numeric so the web and mobile clients can render pure-number
dashboards. Everything here is read-only and derived from existing trip /
tracking data — no new persistence.
"""
from __future__ import annotations

from pydantic import BaseModel


class CountItem(BaseModel):
    """A single labelled tally, e.g. a transport mode or a status bucket."""

    label: str
    count: int


class DailyCount(BaseModel):
    date: str  # YYYY-MM-DD (UTC)
    count: int


class DistanceStat(BaseModel):
    total_km: float
    tracked_km: float
    untracked_km: float


class BranchTripStat(BaseModel):
    branch_id: str
    branch_name: str
    employee_count: int
    total_trips: int
    active_trips: int
    completed_trips: int


class EmployeeTripStat(BaseModel):
    employee_id: str
    employee_name: str
    branch_name: str | None = None
    total_trips: int
    active_trips: int
    completed_trips: int


class AdminAnalyticsTotals(BaseModel):
    total_employees: int
    active_employees: int
    inactive_employees: int
    total_branches: int
    total_trips: int
    trips_created: int
    trips_active: int
    trips_completed: int
    trips_cancelled: int
    completed_today: int
    completed_this_week: int
    completed_this_month: int
    total_pings: int
    avg_trips_per_employee: float
    avg_trip_duration_minutes: float


class AdminAnalyticsResponse(BaseModel):
    totals: AdminAnalyticsTotals
    distance: DistanceStat
    trips_by_status: list[CountItem]
    trips_by_transport: list[CountItem]
    trips_by_branch: list[BranchTripStat]
    top_employees: list[EmployeeTripStat]
    completed_last_7_days: list[DailyCount]


class EmployeeAnalyticsTotals(BaseModel):
    total_trips: int
    trips_created: int
    trips_active: int
    trips_completed: int
    trips_cancelled: int
    completed_today: int
    completed_this_week: int
    completed_this_month: int
    total_pings: int
    avg_trip_duration_minutes: float
    longest_trip_km: float


class EmployeeAnalyticsResponse(BaseModel):
    totals: EmployeeAnalyticsTotals
    distance: DistanceStat
    trips_by_status: list[CountItem]
    trips_by_transport: list[CountItem]
    completed_last_7_days: list[DailyCount]
