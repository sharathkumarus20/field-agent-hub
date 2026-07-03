// Shared TypeScript types mirroring the backend API read models.
// These intentionally live in the mobile project only (strict isolation) —
// they are hand-maintained against the FastAPI schemas, not generated.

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
  branch?: Branch | null;
}

export interface OtpRequestResponse {
  message: string;
  expires_in_minutes: number;
  dev_otp?: string | null;
}

export interface EmployeeAuthResponse {
  access_token: string;
  token_type: string;
  expires_in_minutes: number;
  employee: Employee;
}

export type ConsentTypeKey = "DPDP" | "SIM_TRACKING";

export interface ConsentStatus {
  required: boolean;
  interval_days: number;
  types_needed: string[];
  dpdp_granted_at?: string | null;
  sim_granted_at?: string | null;
}

export interface ConsentRecord {
  id: string;
  consent_type: ConsentTypeKey;
  granted: boolean;
  created_at: string;
}

export type TripStatus = "CREATED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type PingSource = "DEVICE" | "SIM";

export interface Trip {
  id: string;
  employee_id: string;
  mode_of_transport: string;
  destination_text: string;
  destination_lat?: number | null;
  destination_lng?: number | null;
  start_lat?: number | null;
  start_lng?: number | null;
  end_lat?: number | null;
  end_lng?: number | null;
  status: TripStatus;
  started_at?: string | null;
  ended_at?: string | null;
  created_at: string;
  employee?: Employee | null;
}

export interface TripCreateInput {
  mode_of_transport: string;
  destination_text: string;
  destination_lat?: number | null;
  destination_lng?: number | null;
  // When set, the trip is created from an admin assignment and the backend
  // links + marks that assignment as STARTED (and copies its customer name).
  assignment_id?: string | null;
}

export type AssignmentStatus = "PENDING" | "ASSIGNED" | "STARTED" | "CANCELLED";

export interface Assignment {
  id: string;
  branch_id: string;
  employee_id: string | null;
  customer_name: string | null;
  destination_text: string;
  destination_lat: number | null;
  destination_lng: number | null;
  status: AssignmentStatus;
  trip_id: string | null;
  created_at: string;
  assigned_at: string | null;
  started_at: string | null;
  branch?: Branch | null;
  employee?: Employee | null;
}

// Start/end position for a trip. Coordinates are optional: an agent may start
// a trip where GPS is unavailable (web preview, no fix yet) — the trip still
// transitions and the coordinates stay null server-side.
export interface TripLocation {
  lat: number | null;
  lng: number | null;
}

export interface PlaceSuggestion {
  place_id: string;
  description: string;
  main_text: string;
  secondary_text: string;
}

export interface PlaceDetails {
  place_id: string;
  formatted_address: string;
  lat: number;
  lng: number;
}

export type TravelMode = "driving" | "walking" | "bicycling" | "transit";

export interface DistanceResult {
  distance_text: string;
  distance_meters: number;
  duration_text: string;
  duration_seconds: number;
  mode: TravelMode;
}

export interface DirectionsPoint {
  lat: number;
  lng: number;
}

export interface DirectionStep {
  // Turn maneuver for a single road step (turn-left / turn-slight-right /
  // roundabout-left / …). Empty maneuver means continue straight.
  maneuver: string;
  instruction: string;
  distance_text: string;
  distance_meters: number;
  start_lat: number;
  start_lng: number;
  end_lat: number;
  end_lng: number;
}

export interface DirectionsResult {
  // Decoded overview polyline (the actual road route) plus distance/ETA.
  points: DirectionsPoint[];
  distance_text: string;
  distance_meters: number;
  duration_text: string;
  duration_seconds: number;
  mode: TravelMode;
  steps: DirectionStep[];
}

export interface ReverseGeocodeResult {
  formatted_address: string | null;
}

export interface PingInput {
  lat: number;
  lng: number;
  accuracy?: number | null;
  source?: PingSource;
  recorded_at?: string | null;
  // Stable device-generated id so retried pings aren't double-counted server-side.
  client_id?: string;
}

export interface PingAccepted {
  accepted: number;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  recorded_at: string;
  source: string;
  accuracy?: number | null;
}

export interface RouteSegment {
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
  // Actual distance travelled (tracked + untracked, from GPS pings).
  total_distance_km: number;
  tracked_distance_km: number;
  untracked_distance_km: number;
  // Google route distance between start and destination (null when unavailable).
  planned_distance_km: number | null;
}

// ---- Analytics (per-employee / self) ----

export interface CountItem {
  label: string;
  count: number;
}

export interface DailyCount {
  date: string; // YYYY-MM-DD (UTC)
  count: number;
}

export interface DistanceStat {
  total_km: number;
  tracked_km: number;
  untracked_km: number;
}

export interface EmployeeAnalyticsTotals {
  total_trips: number;
  trips_created: number;
  trips_active: number;
  trips_completed: number;
  trips_cancelled: number;
  completed_today: number;
  completed_this_week: number;
  completed_this_month: number;
  total_pings: number;
  avg_trip_duration_minutes: number;
  longest_trip_km: number;
}

export interface EmployeeAnalyticsResponse {
  totals: EmployeeAnalyticsTotals;
  distance: DistanceStat;
  trips_by_status: CountItem[];
  trips_by_transport: CountItem[];
  completed_last_7_days: DailyCount[];
}

// ---- Employee overview (redesigned productivity dashboard) ----

export type TripSource = "ASSIGNED" | "SELF";

export interface TripSummaryItem {
  id: string;
  destination_text: string;
  customer_name: string | null;
  mode_of_transport: string;
  status: TripStatus;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  distance_km: number;
  tracked_km: number;
  untracked_km: number;
  duration_minutes: number;
  source: TripSource;
  assigned_by: string | null;
}

export interface AssignedBreakdown {
  total: number;
  pending: number;
  accepted: number;
  active: number;
  completed: number;
  cancelled: number;
}

export interface MyTripsBreakdown {
  total: number;
  active: number;
  completed: number;
  cancelled: number;
}

export interface PerformanceSummary {
  total_distance_km: number;
  total_travel_minutes: number;
  avg_distance_km: number;
  avg_duration_minutes: number;
  tracking_accuracy_pct: number;
  tracked_pct: number;
  untracked_pct: number;
}

export interface OverviewTotals {
  total_trips: number;
  trips_active: number;
  trips_completed: number;
  today_trips: number;
  total_pings: number;
  avg_trip_duration_minutes: number;
}

export interface EmployeeOverviewResponse {
  totals: OverviewTotals;
  distance: DistanceStat;
  performance: PerformanceSummary;
  assigned: AssignedBreakdown;
  my_trips: MyTripsBreakdown;
  trips: TripSummaryItem[];
}
