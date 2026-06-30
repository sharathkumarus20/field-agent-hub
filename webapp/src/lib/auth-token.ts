// Thin persistence layer for the auth token + admin profile.
// Kept separate from the React auth store so the HTTP client can read the
// token without creating a circular dependency on React context.

import type { Admin } from "@/types";

const TOKEN_KEY = "webadmin.token";
const ADMIN_KEY = "webadmin.admin";

export const UNAUTHORIZED_EVENT = "auth:unauthorized";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignore storage failures (e.g. private mode) */
  }
}

export function getStoredAdmin(): Admin | null {
  try {
    const raw = localStorage.getItem(ADMIN_KEY);
    return raw ? (JSON.parse(raw) as Admin) : null;
  } catch {
    return null;
  }
}

export function setStoredAdmin(admin: Admin): void {
  try {
    localStorage.setItem(ADMIN_KEY, JSON.stringify(admin));
  } catch {
    /* ignore */
  }
}

export function clearAuth(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ADMIN_KEY);
  } catch {
    /* ignore */
  }
}

// Broadcast a 401 so the app can react (redirect to login) from anywhere.
export function emitUnauthorized(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }
}
