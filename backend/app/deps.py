"""Shared FastAPI dependencies for authentication and authorization."""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import (
    TOKEN_TYPE_ADMIN,
    TOKEN_TYPE_EMPLOYEE,
    decode_token,
)
from app.db.session import get_db
from app.modules.auth.models import Admin
from app.modules.users.models import FieldEmployee

bearer_scheme = HTTPBearer(auto_error=True)


def _decode(creds: HTTPAuthorizationCredentials) -> dict:
    try:
        return decode_token(creds.credentials)
    except jwt.PyJWTError as exc:  # expired / invalid signature / malformed
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc


def get_current_admin(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Admin:
    payload = _decode(creds)
    if payload.get("type") != TOKEN_TYPE_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required"
        )
    admin = db.get(Admin, payload.get("sub"))
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Admin not found"
        )
    return admin


def get_current_employee(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> FieldEmployee:
    payload = _decode(creds)
    if payload.get("type") != TOKEN_TYPE_EMPLOYEE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Employee access required"
        )
    employee = db.get(FieldEmployee, payload.get("sub"))
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Employee not found"
        )
    return employee


@dataclass
class EmployeeSession:
    """An authenticated employee plus when their access token was issued."""

    employee: FieldEmployee
    issued_at: dt.datetime | None


def get_current_employee_session(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> EmployeeSession:
    payload = _decode(creds)
    if payload.get("type") != TOKEN_TYPE_EMPLOYEE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Employee access required"
        )
    employee = db.get(FieldEmployee, payload.get("sub"))
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Employee not found"
        )
    iat = payload.get("iat")
    issued_at = (
        dt.datetime.fromtimestamp(iat, tz=dt.timezone.utc)
        if isinstance(iat, (int, float))
        else None
    )
    return EmployeeSession(employee=employee, issued_at=issued_at)


@dataclass
class Principal:
    """An authenticated caller that may be either an admin or an employee."""

    kind: str
    admin: Admin | None = None
    employee: FieldEmployee | None = None

    @property
    def is_admin(self) -> bool:
        return self.kind == TOKEN_TYPE_ADMIN


def get_current_principal(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Principal:
    payload = _decode(creds)
    token_type = payload.get("type")
    subject = payload.get("sub")
    if token_type == TOKEN_TYPE_ADMIN:
        admin = db.get(Admin, subject)
        if admin is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Admin not found"
            )
        return Principal(kind=TOKEN_TYPE_ADMIN, admin=admin)
    if token_type == TOKEN_TYPE_EMPLOYEE:
        employee = db.get(FieldEmployee, subject)
        if employee is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Employee not found"
            )
        return Principal(kind=TOKEN_TYPE_EMPLOYEE, employee=employee)
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token"
    )
