// Auth state for the field employee: token hydration, profile, sign in / out.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { getMe } from "@/src/api/users.api";
import {
  clearToken,
  loadToken,
  setToken,
  setUnauthorizedHandler,
} from "@/src/lib/auth-token";
import type { Employee } from "@/src/types";

type Status = "loading" | "signed-out" | "signed-in";

interface AuthContextValue {
  status: Status;
  employee: Employee | null;
  signIn: (token: string, employee: Employee) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [employee, setEmployee] = useState<Employee | null>(null);

  const signOut = useCallback(async () => {
    await clearToken();
    setEmployee(null);
    setStatus("signed-out");
  }, []);

  const signIn = useCallback(async (token: string, emp: Employee) => {
    await setToken(token);
    setEmployee(emp);
    setStatus("signed-in");
  }, []);

  const refreshProfile = useCallback(async () => {
    const me = await getMe();
    setEmployee(me);
  }, []);

  // A 401 from anywhere drops the session back to the login flow.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setEmployee(null);
      setStatus("signed-out");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Hydrate token from secure storage and validate it on launch.
  useEffect(() => {
    let active = true;
    (async () => {
      const token = await loadToken();
      if (!token) {
        if (active) setStatus("signed-out");
        return;
      }
      try {
        const me = await getMe();
        if (!active) return;
        setEmployee(me);
        setStatus("signed-in");
      } catch {
        if (!active) return;
        await clearToken();
        setStatus("signed-out");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, employee, signIn, signOut, refreshProfile }),
    [status, employee, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
