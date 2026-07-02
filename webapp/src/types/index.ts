// Domain types mirroring the FastAPI backend response shapes.
// Kept hand-written (no codegen) so webapp stays fully isolated.

export type TripStatus = "CREATED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type PingSource = "DEVICE" | "SIM";
export type ConsentType = "DPDP" | "SIM_TRACKING";

export interface Admin {
  id: string;
  email: string;
  full_name: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in_minutes: number;
  admin: Admin | null;
}

export interface Branch {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  name: string;
  phone_number: string;
  branch_id: string;
  is_active: boolean;
  branch: Branch | null;
}

export interface Trip {
  id: string;
  employee_id: string;
  mode_of_transport: string;
  destination_text: string;
  destination_lat: number | null;
  destination_lng: number | null;
  start_lat: number | null;
  start_lng: number | null;
  end_lat: number | null;
  end_lng: number | null;
  status: TripStatus;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  employee: Employee | null;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  recorded_at: string;
  source: string;
  accuracy: number | null;
}

export interface RouteSegment {
  // "tracked" | "untracked"
  type: string;
  start: RoutePoint;
  end: RoutePoint;
  distance_km: number;
  duration_seconds: number;
}

export interface RouteResponse {
  trip_id: string;
  points: RoutePoint[];
  segments: RouteSegment[];
  point_count: number;
  untracked_segment_count: number;
  total_distance_km: number;
  tracked_distance_km: number;
  untracked_distance_km: number;
}

export interface DashboardSummary {
  total_branches: number;
  total_employees: number;
  active_employees: number;
  total_trips: number;
  active_trips: number;
  completed_trips_today: number;
}

export interface BranchStat {
  branch_id: string;
  branch_name: string;
  employee_count: number;
  active_trips: number;
}

export interface DashboardSummaryResponse {
  summary: DashboardSummary;
  branches: BranchStat[];
}

export interface MovementItem {
  trip_id: string;
  employee_id: string;
  employee_name: string;
  branch_name: string | null;
  mode_of_transport: string;
  status: string;
  started_at: string | null;
  last_lat: number | null;
  last_lng: number | null;
  last_seen_at: string | null;
  ping_count: number;
}

export interface Configuration {
  consent_interval_days: number;
  updated_at: string | null;
}

// ---- Request payloads ----

export interface AdminSignupInput {
  email: string;
  full_name: string;
  password: string;
}

export interface AdminLoginInput {
  email: string;
  password: string;
}

export interface AdminCreateInput {
  email: string;
  full_name: string;
}

export interface AdminCreated extends Admin {
  // Present only when the backend generated a temporary password. Shown once.
  temporary_password?: string | null;
}

export interface BranchInput {
  name: string;
}

export interface EmployeeInput {
  name: string;
  phone_number: string;
  branch_id: string;
}

export interface EmployeeUpdateInput {
  name?: string;
  phone_number?: string;
  branch_id?: string;
}

export interface ConfigurationInput {
  consent_interval_days: number;
}
