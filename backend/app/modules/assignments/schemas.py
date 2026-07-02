"""Schemas for trip assignments."""
from __future__ import annotations

import datetime as dt

from pydantic import BaseModel, ConfigDict, Field

from app.modules.assignments.models import AssignmentStatus
from app.modules.users.schemas import BranchRead, EmployeeRead


class AssignmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    branch_id: str
    employee_id: str | None = None
    customer_name: str | None = None
    destination_text: str
    destination_lat: float | None = None
    destination_lng: float | None = None
    status: AssignmentStatus
    trip_id: str | None = None
    created_at: dt.datetime
    assigned_at: dt.datetime | None = None
    started_at: dt.datetime | None = None
    branch: BranchRead | None = None
    employee: EmployeeRead | None = None


class AssignmentAssign(BaseModel):
    employee_id: str = Field(min_length=1)


class UploadRowError(BaseModel):
    row: int
    message: str


class UploadResult(BaseModel):
    total_rows: int
    created: int
    assigned: int
    pending: int
    errors: list[UploadRowError] = []
