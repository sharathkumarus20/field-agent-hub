// Pure, fail-closed consent-gating logic shared by the consent store and the
// root navigator. Kept dependency-free so the compliance-critical gate can be
// exhaustively unit-tested without rendering native screens.
//
// Fail-closed means: unless a consent-status fetch has SUCCEEDED and explicitly
// reports `required === false`, the agent must never reach the app. A pending or
// failed fetch keeps them out of the app (loading / error screen), so a network
// hiccup can never silently skip consent.

import type { ConsentStatus } from "@/src/types";

// "idle"    — not signed in / no fetch attempted yet
// "loading" — a status fetch is in flight
// "ready"   — a status fetch succeeded; `required` is authoritative
// "error"   — the last status fetch failed; gate fail-closed (never enter app)
export type ConsentPhase = "idle" | "loading" | "ready" | "error";

export type AuthStatus = "loading" | "signed-out" | "signed-in";

// Which top-level screen group the root navigator must show.
export type ConsentGate = "loading" | "error" | "auth" | "consent" | "app";

/**
 * Authoritative ONLY when phase === "ready". For every other phase (idle /
 * loading / error) consent is treated as required so a pending or failed status
 * fetch can never grant app access. When ready, a missing `required` flag also
 * defaults to required (fail-closed).
 */
export function isConsentRequired(
  phase: ConsentPhase,
  status: ConsentStatus | null,
): boolean {
  if (phase !== "ready") return true;
  return status?.required ?? true;
}

/**
 * Decide which screen group the root navigator should render. Order matters and
 * mirrors the gate's safety priorities:
 *   1. auth/consent still resolving -> loading (never fall through)
 *   2. signed-in but consent fetch failed -> error (never enter app)
 *   3. signed-out -> auth
 *   4. signed-in + consent required -> consent
 *   5. signed-in + consent not required -> app
 */
export function selectConsentGate(args: {
  authStatus: AuthStatus;
  consentPhase: ConsentPhase;
  consentRequired: boolean;
}): ConsentGate {
  const { authStatus, consentPhase, consentRequired } = args;
  const signedIn = authStatus === "signed-in";

  const resolving =
    authStatus === "loading" ||
    (signedIn && (consentPhase === "loading" || consentPhase === "idle"));
  if (resolving) return "loading";

  // Fail-closed: could not confirm consent status -> do NOT enter the app.
  if (signedIn && consentPhase === "error") return "error";

  if (!signedIn) return "auth";
  return consentRequired ? "consent" : "app";
}
