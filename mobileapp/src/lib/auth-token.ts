// Secure persistence for the employee auth token.
//
// Kept separate from the React auth context so the HTTP client can read the
// token synchronously (from an in-memory cache) without a circular dependency.
// The token is persisted with expo-secure-store (Keychain / Keystore on native,
// localStorage-backed on web).

import * as SecureStore from "expo-secure-store";

// SecureStore keys must be alphanumeric plus ".", "-", "_".
const TOKEN_KEY = "fieldagent.token";

let inMemoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

// Synchronous read used by the HTTP client on every request.
export function getToken(): string | null {
  return inMemoryToken;
}

// Hydrate the in-memory token from secure storage. Call once at app start.
export async function loadToken(): Promise<string | null> {
  try {
    inMemoryToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    inMemoryToken = null;
  }
  return inMemoryToken;
}

export async function setToken(token: string): Promise<void> {
  inMemoryToken = token;
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    /* ignore storage failures */
  }
}

export async function clearToken(): Promise<void> {
  inMemoryToken = null;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

// The auth context registers a handler so a 401 anywhere logs the user out.
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

export function emitUnauthorized(): void {
  unauthorizedHandler?.();
}
