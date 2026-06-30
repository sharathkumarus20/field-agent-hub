import { apiRequest } from "@/api/client";
import type { AdminLoginInput, AdminSignupInput, TokenResponse } from "@/types";

export function adminSignup(input: AdminSignupInput): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/admin/signup", {
    method: "POST",
    body: input,
    auth: false,
  });
}

export function adminLogin(input: AdminLoginInput): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/admin/login", {
    method: "POST",
    body: input,
    auth: false,
  });
}
