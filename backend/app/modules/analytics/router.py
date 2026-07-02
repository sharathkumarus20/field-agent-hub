"""Analytics routes: admin-wide aggregates and per-employee (self) aggregates."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.deps import get_current_admin, get_current_employee
from app.modules.analytics import service
from app.modules.analytics.schemas import (
    AdminAnalyticsResponse,
    EmployeeAnalyticsResponse,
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
