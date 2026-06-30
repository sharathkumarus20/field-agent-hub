// Tracks whether the field employee owes consent (DPDP / SIM) for the current
// admin-configured interval. Drives the consent gate in the root navigator.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { getConsentStatus } from "@/src/api/consents.api";
import { useAuth } from "@/src/store/auth-context";
import type { ConsentStatus } from "@/src/types";

// "idle"    — not signed in / no fetch attempted yet
// "loading" — a status fetch is in flight
// "ready"   — a status fetch succeeded; `required` is authoritative
// "error"   — the last status fetch failed; gate fail-closed (never enter app)
type ConsentPhase = "idle" | "loading" | "ready" | "error";

interface ConsentContextValue {
  phase: ConsentPhase;
  status: ConsentStatus | null;
  /** Authoritative ONLY when phase === "ready". Defaults fail-closed otherwise. */
  required: boolean;
  refresh: () => Promise<void>;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const { status: authStatus } = useAuth();
  // Start as "loading" so the very first signed-in frame never falls through
  // the gate before the consent status has been resolved (fail-closed).
  const [phase, setPhase] = useState<ConsentPhase>("loading");
  const [status, setStatus] = useState<ConsentStatus | null>(null);

  const refresh = useCallback(async () => {
    setPhase("loading");
    try {
      const next = await getConsentStatus();
      setStatus(next);
      setPhase("ready");
    } catch {
      // Fail-closed: a failed status fetch must NOT grant app access.
      setStatus(null);
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    if (authStatus === "signed-in") {
      void refresh();
    } else if (authStatus === "signed-out") {
      setStatus(null);
      setPhase("idle");
    } else {
      // auth still resolving — keep consent unresolved (fail-closed)
      setStatus(null);
      setPhase("loading");
    }
  }, [authStatus, refresh]);

  // Only trust a resolved "ready" status; otherwise treat consent as required.
  const required = phase === "ready" ? (status?.required ?? true) : true;

  const value = useMemo<ConsentContextValue>(
    () => ({ phase, status, required, refresh }),
    [phase, status, required, refresh],
  );

  return (
    <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
  );
}

export function useConsent(): ConsentContextValue {
  const ctx = useContext(ConsentContext);
  if (!ctx) throw new Error("useConsent must be used within a ConsentProvider");
  return ctx;
}
