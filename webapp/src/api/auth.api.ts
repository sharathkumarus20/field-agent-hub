import { apiRequest } from "@/api/client";
import type {
  Admin,
  AdminCreated,
  AdminCreateInput,
  AdminLoginInput,
  AdminSignupInput,
  TokenResponse,
} from "@/types";

export function adminSignup(input: AdminSignupInput): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/admin/signup", {
    method: "POST",
    body: input,
    auth: false,
  });
}

// Provision an additional admin. Requires an authenticated admin session
// (the backend rejects this when not called by an existing admin).
export function createAdmin(input: AdminCreateInput): Promise<AdminCreated> {
  return apiRequest<AdminCreated>("/auth/admins", {
    method: "POST",
    body: input,
  });
}

export function getAdminCount(): Promise<{ count: number }> {
  return apiRequest<{ count: number }>("/auth/admins/count", {
    method: "GET",
  });
}

export function adminLogin(input: AdminLoginInput): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/admin/login", {
    method: "POST",
    body: input,
    auth: false,
  });
}
