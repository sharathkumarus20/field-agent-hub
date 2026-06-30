"""Authentication business logic for admins and field employees."""
from __future__ import annotations

import datetime as dt
import secrets

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.logging import get_logger
from app.core.security import (
    TOKEN_TYPE_ADMIN,
    TOKEN_TYPE_EMPLOYEE,
    create_access_token,
    hash_password,
    verify_password,
)
from app.db.base import utcnow
from app.modules.auth.models import Admin, OtpCode
from app.modules.users.models import FieldEmployee
from app.modules.users.service import normalize_phone

logger = get_logger("app.auth")


# --- Admin ---
def signup_admin(db: Session, email: str, full_name: str, password: str) -> Admin:
    # Bootstrap-only: public signup is permitted solely to create the first
    # administrator. Once any admin exists this endpoint is closed, so it can
    # never be used for unauthenticated privilege escalation. Additional admins
    # must be provisioned by an authenticated admin (see users module).
    if db.scalar(select(Admin).limit(1)) is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Admin self-signup is disabled. Contact an existing "
                "administrator to provision your account."
            ),
        )
    email = email.lower().strip()
    existing = db.scalar(select(Admin).where(Admin.email == email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An admin with this email already exists",
        )
    admin = Admin(
        email=email, full_name=full_name.strip(), hashed_password=hash_password(password)
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def create_admin(db: Session, email: str, full_name: str, password: str) -> Admin:
    # Provision an additional administrator. Unlike signup_admin this has no
    # bootstrap restriction: it is reachable only by an already-authenticated
    # admin (enforced at the route layer), so it is the supported way to add
    # more admins once the first one exists.
    email = email.lower().strip()
    existing = db.scalar(select(Admin).where(Admin.email == email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An admin with this email already exists",
        )
    admin = Admin(
        email=email, full_name=full_name.strip(), hashed_password=hash_password(password)
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def authenticate_admin(db: Session, email: str, password: str) -> Admin:
    admin = db.scalar(select(Admin).where(Admin.email == email.lower().strip()))
    if admin is None or not verify_password(password, admin.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
        )
    return admin


def issue_admin_token(admin: Admin) -> str:
    return create_access_token(
        admin.id, TOKEN_TYPE_ADMIN, settings.admin_token_expire_minutes
    )


# --- Employee OTP ---
def _generate_code() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(settings.otp_length))


def _get_active_employee(db: Session, phone: str) -> FieldEmployee:
    employee = db.scalar(
        select(FieldEmployee).where(FieldEmployee.phone_number == phone)
    )
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This phone number is not registered. Contact your administrator.",
        )
    if not employee.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive. Contact your administrator.",
        )
    return employee


def request_otp(db: Session, phone_number: str) -> tuple[OtpCode, str]:
    phone = normalize_phone(phone_number)
    _get_active_employee(db, phone)
    code = _generate_code()
    otp = OtpCode(
        phone_number=phone,
        code=code,
        expires_at=utcnow() + dt.timedelta(minutes=settings.otp_expire_minutes),
    )
    db.add(otp)
    db.commit()
    db.refresh(otp)
    if settings.otp_dev_mode:
        logger.info("Generated OTP for %s: %s (dev_mode)", phone, code)
    else:
        logger.info("Generated OTP for %s (delivery pending)", phone)
    return otp, code


def verify_otp(
    db: Session, phone_number: str, code: str
) -> tuple[FieldEmployee, str]:
    phone = normalize_phone(phone_number)
    employee = _get_active_employee(db, phone)
    otp = db.scalar(
        select(OtpCode)
        .where(
            OtpCode.phone_number == phone,
            OtpCode.code == code,
            OtpCode.consumed.is_(False),
            OtpCode.expires_at >= utcnow(),
        )
        .order_by(OtpCode.created_at.desc())
    )
    if otp is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification code",
        )
    otp.consumed = True
    db.add(otp)
    db.commit()
    token = create_access_token(
        employee.id, TOKEN_TYPE_EMPLOYEE, settings.employee_token_expire_minutes
    )
    return employee, token
