"""Analytics routes: admin-wide aggregates and per-employee (self) aggregates."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.deps import get_current_admin, get_current_employee
from app.modules.analytics import service
from app.modules.analytics.schemas import (
    AdminAnalyticsResponse,
    EmployeeAnalyticsResponse,
    EmployeeOverviewResponse,
)
from app.modules.auth.models import Admin
from app.modules.users.models import FieldEmployee

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview", response_model=AdminAnalyticsResponse)
def admin_analytics(
    _: Admin = Depends(get_current_admin), db: Session = Depends(get_db)
):
    """Aggregate analytics across all employees (admin only)."""
    return service.get_admin_analytics(db)


@router.get("/me", response_model=EmployeeAnalyticsResponse)
def my_analytics(
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    """Analytics scoped to the authenticated field agent."""
    return service.get_employee_analytics(db, employee.id)


@router.get("/me/overview", response_model=EmployeeOverviewResponse)
def my_overview(
    start: dt.datetime | None = None,
    end: dt.datetime | None = None,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    """Date-range-filterable productivity overview for the field agent.

    ``start``/``end`` are optional ISO-8601 timestamps (inclusive/exclusive).
    Powers the redesigned mobile Analytics dashboard.
    """
    return service.get_employee_overview(db, employee.id, start, end)
