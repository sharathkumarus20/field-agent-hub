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


# ---- Employee overview (redesigned productivity dashboard) ----
#
# A single date-range-filterable read model that powers the mobile Analytics
# page. Everything is derived on the fly from existing trip / assignment /
# tracking-ping data — no new persistence, and the existing endpoints above are
# left completely untouched.


class TripSummaryItem(BaseModel):
    """One row in the Recent Trips list, enriched for the mobile dashboard."""

    id: str
    destination_text: str
    customer_name: str | None = None
    mode_of_transport: str
    status: str
    created_at: str
    started_at: str | None = None
    ended_at: str | None = None
    distance_km: float
    tracked_km: float
    untracked_km: float
    duration_minutes: float
    # "ASSIGNED" (created from an admin assignment) or "SELF" (agent-created).
    source: str
    # Full name of the admin who created the assignment (assigned trips only).
    assigned_by: str | None = None


class AssignedBreakdown(BaseModel):
    """Counts for trips assigned by a bank admin (the assignment lifecycle)."""

    total: int
    pending: int
    accepted: int
    active: int
    completed: int
    cancelled: int


class MyTripsBreakdown(BaseModel):
    """Counts for trips the agent created themselves (no admin assignment)."""

    total: int
    active: int
    completed: int
    cancelled: int


class PerformanceSummary(BaseModel):
    total_distance_km: float
    total_travel_minutes: float
    avg_distance_km: float
    avg_duration_minutes: float
    tracking_accuracy_pct: float
    tracked_pct: float
    untracked_pct: float


class OverviewTotals(BaseModel):
    total_trips: int
    trips_active: int
    trips_completed: int
    today_trips: int
    total_pings: int
    avg_trip_duration_minutes: float


class EmployeeOverviewResponse(BaseModel):
    totals: OverviewTotals
    distance: DistanceStat
    performance: PerformanceSummary
    assigned: AssignedBreakdown
    my_trips: MyTripsBreakdown
    trips: list[TripSummaryItem]
