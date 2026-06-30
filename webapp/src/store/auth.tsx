import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { adminLogin, adminSignup } from "@/api/auth.api";
import {
  clearAuth,
  getStoredAdmin,
  getToken,
  setStoredAdmin,
  setToken,
  UNAUTHORIZED_EVENT,
} from "@/lib/auth-token";
import type { Admin, AdminLoginInput, AdminSignupInput, TokenResponse } from "@/types";

interface AuthContextValue {
  admin: Admin | null;
  isAuthenticated: boolean;
  login: (input: AdminLoginInput) => Promise<void>;
  signup: (input: AdminSignupInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(() => getStoredAdmin());
  const [token, setTokenState] = useState<string | null>(() => getToken());

  const applySession = useCallback((res: TokenResponse) => {
    setToken(res.access_token);
    setTokenState(res.access_token);
    if (res.admin) {
      setStoredAdmin(res.admin);
      setAdmin(res.admin);
    }
  }, []);

  const login = useCallback(
    async (input: AdminLoginInput) => {
      const res = await adminLogin(input);
      applySession(res);
    },
    [applySession],
  );

  const signup = useCallback(
    async (input: AdminSignupInput) => {
      const res = await adminSignup(input);
      applySession(res);
    },
    [applySession],
  );

  const logout = useCallback(() => {
    clearAuth();
    setAdmin(null);
    setTokenState(null);
  }, []);

  // React to 401s emitted by the API client from anywhere in the app.
  useEffect(() => {
    const handler = () => {
      setAdmin(null);
      setTokenState(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handler);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handler);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      admin,
      isAuthenticated: Boolean(token),
      login,
      signup,
      logout,
    }),
    [admin, token, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
