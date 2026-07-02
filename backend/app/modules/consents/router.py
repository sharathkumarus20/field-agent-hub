"""Routes for admin configuration and employee consent capture."""
from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.deps import (
    EmployeeSession,
    get_current_admin,
    get_current_employee,
    get_current_employee_session,
)
from app.modules.auth.models import Admin
from app.modules.consents import service
from app.modules.consents.schemas import (
    ConfigurationRead,
    ConfigurationUpdate,
    ConsentRecordRead,
    ConsentStatus,
    ConsentSubmit,
)
from app.modules.users.models import FieldEmployee

router = APIRouter(tags=["consents"])


@router.get("/config", response_model=ConfigurationRead)
def get_config(
    _: Admin = Depends(get_current_admin), db: Session = Depends(get_db)
):
    return service.get_configuration(db)


@router.put("/config", response_model=ConfigurationRead)
def update_config(
    payload: ConfigurationUpdate,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.update_configuration(db, payload.consent_interval_days)


@router.get("/consents/status", response_model=ConsentStatus)
def consent_status(
    session: EmployeeSession = Depends(get_current_employee_session),
    db: Session = Depends(get_db),
):
    return service.get_consent_status(
        db, session.employee.id, session_started_at=session.issued_at
    )


@router.post(
    "/consents",
    response_model=list[ConsentRecordRead],
    status_code=status.HTTP_201_CREATED,
)
def submit_consents(
    payload: ConsentSubmit,
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    return service.submit_consents(
        db, employee.id, payload.dpdp, payload.sim_tracking
    )
