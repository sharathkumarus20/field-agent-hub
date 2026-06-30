// Route guard for authenticated-only areas.
// Usage in App.tsx:
//   <Route path="/dashboard">{() => (
//     <ProtectedRoute><DashboardPage /></ProtectedRoute>
//   )}</Route>

import { type ReactNode } from "react";
import { Redirect } from "wouter";
import { useAuth } from "@/store/auth";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Redirect to="/login" />;
  }
  return <>{children}</>;
}
