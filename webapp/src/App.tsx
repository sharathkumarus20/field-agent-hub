import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/store/auth";
import { ApiError } from "@/api/client";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";

import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import Signup from "@/pages/signup";
import Dashboard from "@/pages/dashboard";
import Analytics from "@/pages/analytics";
import Employees from "@/pages/employees";
import EmployeeDetail from "@/pages/employee-detail";
import Branches from "@/pages/branches";
import BranchDetail from "@/pages/branch-detail";
import Trips from "@/pages/trips";
import TripDetail from "@/pages/trip-detail";
import Assignments from "@/pages/assignments";
import Config from "@/pages/config";
import Settings from "@/pages/settings";
import CreateAdmin from "@/pages/create-admin";
import AppShell from "@/components/layout/AppShell";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status < 500) return false;
        return failureCount < 2;
      },
    },
    mutations: { retry: false },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/signup" component={Signup} />

      <Route>
        <ProtectedRoute>
          <AppShell>
            <Switch>
              <Route path="/" component={Dashboard} />
              <Route path="/dashboard" component={Dashboard} />
              <Route path="/analytics" component={Analytics} />
              <Route path="/employees" component={Employees} />
              <Route path="/employees/:id" component={EmployeeDetail} />
              <Route path="/branches" component={Branches} />
              <Route path="/branches/:id" component={BranchDetail} />
              <Route path="/trips" component={Trips} />
              <Route path="/trips/:id" component={TripDetail} />
              <Route path="/assignments" component={Assignments} />
              <Route path="/config" component={Config} />
              <Route path="/settings" component={Settings} />
              <Route path="/admins/new" component={CreateAdmin} />
              <Route component={NotFound} />
            </Switch>
          </AppShell>
        </ProtectedRoute>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <ErrorBoundary>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
          </ErrorBoundary>
          <Toaster />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
