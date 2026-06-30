// Trips: list, create, start, end, GPS pings, and route playback.

import { apiRequest } from "@/src/api/client";
import type {
  PingAccepted,
  PingInput,
  RouteResponse,
  Trip,
  TripCreateInput,
  TripLocation,
} from "@/src/types";

export function listMyTrips(): Promise<Trip[]> {
  return apiRequest<Trip[]>("/me/trips");
}

export function getTrip(tripId: string): Promise<Trip> {
  return apiRequest<Trip>(`/trips/${tripId}`);
}

export function createTrip(input: TripCreateInput): Promise<Trip> {
  return apiRequest<Trip>("/trips", { method: "POST", body: input });
}

export function startTrip(
  tripId: string,
  location: TripLocation,
): Promise<Trip> {
  return apiRequest<Trip>(`/trips/${tripId}/start`, {
    method: "POST",
    body: location,
  });
}

export function endTrip(tripId: string, location: TripLocation): Promise<Trip> {
  return apiRequest<Trip>(`/trips/${tripId}/end`, {
    method: "POST",
    body: location,
  });
}

export function sendPings(
  tripId: string,
  pings: PingInput[],
): Promise<PingAccepted> {
  return apiRequest<PingAccepted>(`/trips/${tripId}/pings`, {
    method: "POST",
    body: { pings },
  });
}

export function getTripRoute(tripId: string): Promise<RouteResponse> {
  return apiRequest<RouteResponse>(`/trips/${tripId}/route`);
}
