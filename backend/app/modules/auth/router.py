"""Authentication routes: admin signup/login and employee OTP login."""
from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.deps import get_current_admin
from app.modules.auth import service
from app.modules.auth.models import Admin
from app.modules.auth.schemas import (
    AdminCountResponse,
    AdminCreatedResponse,
    AdminCreateRequest,
    AdminLoginRequest,
    AdminSignupRequest,
    EmployeeAuthResponse,
    OtpRequestRequest,
    OtpRequestResponse,
    OtpVerifyRequest,
    TokenResponse,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/admin/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED
)
def admin_signup(payload: AdminSignupRequest, db: Session = Depends(get_db)):
    admin = service.signup_admin(
        db, payload.email, payload.full_name, payload.password
    )
    token = service.issue_admin_token(admin)
    return TokenResponse(
        access_token=token,
        expires_in_minutes=settings.admin_token_expire_minutes,
        admin=admin,
    )


@router.post(
    "/admins",
    response_model=AdminCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_admin(
    payload: AdminCreateRequest,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    admin, temporary_password = service.create_admin(
        db, payload.email, payload.full_name, payload.password
    )
    return AdminCreatedResponse(
        id=admin.id,
        email=admin.email,
        full_name=admin.full_name,
        temporary_password=temporary_password,
    )


@router.get("/admins/count", response_model=AdminCountResponse)
def count_admins(
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return AdminCountResponse(count=service.count_admins(db))


@router.post("/admin/login", response_model=TokenResponse)
def admin_login(payload: AdminLoginRequest, db: Session = Depends(get_db)):
    admin = service.authenticate_admin(db, payload.email, payload.password)
    token = service.issue_admin_token(admin)
    return TokenResponse(
        access_token=token,
        expires_in_minutes=settings.admin_token_expire_minutes,
        admin=admin,
    )


@router.post("/employee/request-otp", response_model=OtpRequestResponse)
def request_otp(payload: OtpRequestRequest, db: Session = Depends(get_db)):
    _, code = service.request_otp(db, payload.phone_number)
    return OtpRequestResponse(
        message="A verification code has been sent.",
        expires_in_minutes=settings.otp_expire_minutes,
        dev_otp=code if settings.otp_dev_mode else None,
    )


@router.post("/employee/verify-otp", response_model=EmployeeAuthResponse)
def verify_otp(payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    employee, token = service.verify_otp(db, payload.phone_number, payload.code)
    return EmployeeAuthResponse(
        access_token=token,
        expires_in_minutes=settings.employee_token_expire_minutes,
        employee=employee,
    )
