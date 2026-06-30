// Employee authentication: phone + OTP login.

import { apiRequest } from "@/src/api/client";
import type { EmployeeAuthResponse, OtpRequestResponse } from "@/src/types";

export function requestOtp(phoneNumber: string): Promise<OtpRequestResponse> {
  return apiRequest<OtpRequestResponse>("/auth/employee/request-otp", {
    method: "POST",
    body: { phone_number: phoneNumber },
    auth: false,
  });
}

export function verifyOtp(
  phoneNumber: string,
  code: string,
): Promise<EmployeeAuthResponse> {
  return apiRequest<EmployeeAuthResponse>("/auth/employee/verify-otp", {
    method: "POST",
    body: { phone_number: phoneNumber, code },
    auth: false,
  });
}
