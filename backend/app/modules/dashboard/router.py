"""Admin dashboard routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.deps import get_current_admin
from app.modules.auth.models import Admin
from app.modules.dashboard import service
from app.modules.dashboard.schemas import DashboardSummaryResponse, MovementItem

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def dashboard_summary(
    _: Admin = Depends(get_current_admin), db: Session = Depends(get_db)
):
    return service.get_summary(db)


@router.get("/movements", response_model=list[MovementItem])
def dashboard_movements(
    limit: int = Query(default=50, ge=1, le=200),
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.get_movements(db, limit)
