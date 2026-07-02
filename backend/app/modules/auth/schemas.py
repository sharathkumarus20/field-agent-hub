"""Pydantic schemas for admin and employee authentication."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.modules.users.schemas import EmployeeRead


class AdminSignupRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class AdminCreateRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=255)
    # Optional: when omitted the backend generates a temporary password and
    # returns it once so the creating admin can share it with the new admin.
    password: str | None = Field(default=None, min_length=8, max_length=128)


class AdminLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AdminRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: EmailStr
    full_name: str


class AdminCreatedResponse(AdminRead):
    # Present only when the backend auto-generated the password (i.e. the
    # request omitted one). Shown to the creating admin a single time.
    temporary_password: str | None = None


class AdminCountResponse(BaseModel):
    count: int


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    admin: AdminRead | None = None


class OtpRequestRequest(BaseModel):
    phone_number: str = Field(min_length=6, max_length=20)


class OtpRequestResponse(BaseModel):
    message: str
    expires_in_minutes: int
    # Populated only when OTP dev mode is enabled (no real SMS is sent).
    dev_otp: str | None = None


class OtpVerifyRequest(BaseModel):
    phone_number: str = Field(min_length=6, max_length=20)
    code: str = Field(min_length=4, max_length=12)


class EmployeeAuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    employee: EmployeeRead
