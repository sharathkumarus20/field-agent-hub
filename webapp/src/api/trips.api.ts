import { apiRequest } from "@/api/client";
import type { RouteResponse, Trip, TripStatus } from "@/types";

export interface TripFilters {
  employee_id?: string;
  branch_id?: string;
  trip_status?: TripStatus;
}

export function listTrips(filters: TripFilters = {}): Promise<Trip[]> {
  return apiRequest<Trip[]>("/trips", { query: { ...filters } });
}

export function getTrip(tripId: string): Promise<Trip> {
  return apiRequest<Trip>(`/trips/${tripId}`);
}

export function getTripRoute(tripId: string): Promise<RouteResponse> {
  return apiRequest<RouteResponse>(`/trips/${tripId}/route`);
}
