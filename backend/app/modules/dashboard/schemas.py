"""Schemas for admin dashboard aggregates."""
from __future__ import annotations

import datetime as dt

from pydantic import BaseModel


class DashboardSummary(BaseModel):
    total_branches: int
    total_employees: int
    active_employees: int
    total_trips: int
    active_trips: int
    completed_trips_today: int


class BranchStat(BaseModel):
    branch_id: str
    branch_name: str
    employee_count: int
    active_trips: int


class DashboardSummaryResponse(BaseModel):
    summary: DashboardSummary
    branches: list[BranchStat]


class MovementItem(BaseModel):
    trip_id: str
    employee_id: str
    employee_name: str
    branch_name: str | None = None
    mode_of_transport: str
    status: str
    started_at: dt.datetime | None = None
    last_lat: float | None = None
    last_lng: float | None = None
    last_seen_at: dt.datetime | None = None
    ping_count: int
