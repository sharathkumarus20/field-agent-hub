// Centralized TanStack Query hooks wrapping the typed API modules.
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import {
  createBranch,
  createEmployee,
  getEmployee,
  listBranches,
  listEmployees,
  updateEmployee,
} from "@/api/users.api";
import {
  getTrip,
  getTripRoute,
  listTrips,
  type TripFilters,
} from "@/api/trips.api";
import { getAdminCount } from "@/api/auth.api";
import { getDashboardSummary, getMovements } from "@/api/dashboard.api";
import { getAdminAnalytics } from "@/api/analytics.api";
import { getConfiguration, updateConfiguration } from "@/api/consents.api";
import {
  assignAssignment,
  cancelAssignment,
  listAssignments,
  uploadAssignments,
  type AssignmentFilters,
} from "@/api/assignments.api";
import type {
  AdminAnalyticsResponse,
  Assignment,
  Branch,
  Configuration,
  DashboardSummaryResponse,
  Employee,
  EmployeeUpdateInput,
  MovementItem,
  RouteResponse,
  Trip,
} from "@/types";

export const queryKeys = {
  branches: ["branches"] as const,
  employees: ["employees"] as const,
  employee: (id: string) => ["employees", id] as const,
  trips: (filters?: TripFilters) => ["trips", filters ?? {}] as const,
  trip: (id: string) => ["trips", "detail", id] as const,
  tripRoute: (id: string) => ["trips", "route", id] as const,
  dashboardSummary: ["dashboard", "summary"] as const,
  movements: (limit: number) => ["dashboard", "movements", limit] as const,
  analytics: ["analytics", "overview"] as const,
  config: ["config"] as const,
  adminCount: ["admins", "count"] as const,
  assignments: (filters?: AssignmentFilters) =>
    ["assignments", filters ?? {}] as const,
};

// ---- Admins ----
export function useAdminCount() {
  return useQuery<{ count: number }>({
    queryKey: queryKeys.adminCount,
    queryFn: () => getAdminCount(),
  });
}

// ---- Branches ----
export function useBranches() {
  return useQuery<Branch[]>({
    queryKey: queryKeys.branches,
    queryFn: () => listBranches(),
  });
}

export function useCreateBranch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createBranch,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.branches });
      qc.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      qc.invalidateQueries({ queryKey: queryKeys.analytics });
    },
  });
}

// ---- Employees ----
export function useEmployees() {
  return useQuery<Employee[]>({
    queryKey: queryKeys.employees,
    queryFn: () => listEmployees(),
  });
}

export function useEmployee(id: string | undefined) {
  return useQuery<Employee>({
    queryKey: queryKeys.employee(id ?? ""),
    queryFn: () => getEmployee(id as string),
    enabled: Boolean(id),
  });
}

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createEmployee,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.employees });
      qc.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      qc.invalidateQueries({ queryKey: queryKeys.analytics });
    },
  });
}

export function useUpdateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: EmployeeUpdateInput }) =>
      updateEmployee(id, input),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.employee(data.id), data);
      qc.invalidateQueries({ queryKey: queryKeys.employees });
      qc.invalidateQueries({ queryKey: queryKeys.dashboardSummary });
      qc.invalidateQueries({ queryKey: queryKeys.analytics });
    },
  });
}

// ---- Trips ----
export function useTrips(
  filters: TripFilters = {},
  options?: Partial<UseQueryOptions<Trip[]>>,
) {
  return useQuery<Trip[]>({
    queryKey: queryKeys.trips(filters),
    queryFn: () => listTrips(filters),
    ...options,
  });
}

export function useTrip(id: string | undefined) {
  return useQuery<Trip>({
    queryKey: queryKeys.trip(id ?? ""),
    queryFn: () => getTrip(id as string),
    enabled: Boolean(id),
  });
}

// Live-ish route polling: refetches while the trip is active.
export function useTripRoute(
  id: string | undefined,
  options?: Partial<UseQueryOptions<RouteResponse>>,
) {
  return useQuery<RouteResponse>({
    queryKey: queryKeys.tripRoute(id ?? ""),
    queryFn: () => getTripRoute(id as string),
    enabled: Boolean(id),
    ...options,
  });
}

// ---- Dashboard ----
export function useDashboardSummary() {
  return useQuery<DashboardSummaryResponse>({
    queryKey: queryKeys.dashboardSummary,
    queryFn: () => getDashboardSummary(),
  });
}

export function useMovements(
  limit = 50,
  options?: Partial<UseQueryOptions<MovementItem[]>>,
) {
  return useQuery<MovementItem[]>({
    queryKey: queryKeys.movements(limit),
    queryFn: () => getMovements(limit),
    ...options,
  });
}

// ---- Analytics ----
// Field agents execute trips on mobile, so the admin's browser has no local
// mutation to react to. Poll (and refetch on focus/reconnect) so the dashboard
// keeps reflecting trips as they happen, matching the live movement feed.
export function useAdminAnalytics() {
  return useQuery<AdminAnalyticsResponse>({
    queryKey: queryKeys.analytics,
    queryFn: () => getAdminAnalytics(),
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

// ---- Configuration ----
export function useConfiguration() {
  return useQuery<Configuration>({
    queryKey: queryKeys.config,
    queryFn: () => getConfiguration(),
  });
}

export function useUpdateConfiguration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateConfiguration,
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.config, data);
    },
  });
}

// ---- Trip assignments ----
export function useAssignments(filters: AssignmentFilters = {}) {
  return useQuery<Assignment[]>({
    queryKey: queryKeys.assignments(filters),
    queryFn: () => listAssignments(filters),
  });
}

export function useUploadAssignments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: uploadAssignments,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assignments"] });
    },
  });
}

export function useAssignAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, employeeId }: { id: string; employeeId: string }) =>
      assignAssignment(id, employeeId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assignments"] });
    },
  });
}

export function useCancelAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelAssignment(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assignments"] });
    },
  });
}
