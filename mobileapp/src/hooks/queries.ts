// React Query hooks for trip data.

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { getMyAnalytics, getMyOverview } from "@/src/api/analytics.api";
import { listMyAssignments } from "@/src/api/assignments.api";
import { autocompletePlaces, getDirections } from "@/src/api/places.api";
import {
  createTrip,
  endTrip,
  getTrip,
  getTripRoute,
  listMyTrips,
  startTrip,
} from "@/src/api/trips.api";
import type { TravelMode, TripCreateInput, TripLocation } from "@/src/types";

export const tripKeys = {
  all: ["trips"] as const,
  list: () => [...tripKeys.all, "list"] as const,
  detail: (id: string) => [...tripKeys.all, "detail", id] as const,
  route: (id: string) => [...tripKeys.all, "route", id] as const,
};

export function useMyTrips() {
  return useQuery({ queryKey: tripKeys.list(), queryFn: listMyTrips });
}

export const analyticsKeys = {
  me: ["analytics", "me"] as const,
  overview: ["analytics", "overview"] as const,
  overviewRange: (start?: string, end?: string) =>
    ["analytics", "overview", start ?? "all", end ?? "all"] as const,
};

export function useMyAnalytics() {
  return useQuery({ queryKey: analyticsKeys.me, queryFn: getMyAnalytics });
}

// Date-range-filterable productivity overview (redesigned Analytics page).
export function useMyOverview(range: { start?: string; end?: string }) {
  return useQuery({
    queryKey: analyticsKeys.overviewRange(range.start, range.end),
    queryFn: () => getMyOverview(range),
  });
}

export const assignmentKeys = {
  me: ["assignments", "me"] as const,
};

// Assigned trips the agent hasn't started yet.
export function useMyAssignments() {
  return useQuery({ queryKey: assignmentKeys.me, queryFn: listMyAssignments });
}

export function useTrip(id: string, options?: { refetchInterval?: number }) {
  return useQuery({
    queryKey: tripKeys.detail(id),
    queryFn: () => getTrip(id),
    enabled: !!id,
    refetchInterval: options?.refetchInterval,
  });
}

export function useTripRoute(id: string, options?: { refetchInterval?: number }) {
  return useQuery({
    queryKey: tripKeys.route(id),
    queryFn: () => getTripRoute(id),
    enabled: !!id,
    refetchInterval: options?.refetchInterval,
  });
}

// Destination autocomplete. Only fires once the query is meaningful (>= 3
// chars); React Query cancels superseded requests via the passed AbortSignal.
export function usePlaceAutocomplete(
  query: string,
  sessionToken: string,
  origin?: { lat: number; lng: number } | null,
) {
  const trimmed = query.trim();
  // Round the bias point so tiny GPS jitter doesn't fragment the cache key.
  const biasKey = origin
    ? `${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}`
    : "none";
  return useQuery({
    // sessionToken is part of the request identity (Places billing), so it
    // belongs in the cache key too — otherwise a rotated session could reuse a
    // prior session's cached predictions for the same input.
    queryKey: ["places", "autocomplete", sessionToken, trimmed, biasKey],
    queryFn: ({ signal }) =>
      autocompletePlaces(trimmed, sessionToken, origin, signal),
    enabled: trimmed.length >= 3,
    staleTime: 60_000,
  });
}

// Road route (Directions) between the agent and the destination, used to draw
// the actual travel route + distance/ETA before a trip starts. Only fires when
// both endpoints are known.
export function useDirections(
  origin: { lat: number; lng: number } | null,
  dest: { lat: number; lng: number } | null,
  mode: TravelMode,
  enabled = true,
) {
  const originKey = origin
    ? `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`
    : "none";
  const destKey = dest ? `${dest.lat.toFixed(5)},${dest.lng.toFixed(5)}` : "none";
  return useQuery({
    queryKey: ["places", "directions", originKey, destKey, mode],
    queryFn: () => getDirections(origin!, dest!, mode),
    enabled: enabled && !!origin && !!dest,
    staleTime: 5 * 60_000,
  });
}

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TripCreateInput) => createTrip(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tripKeys.list() });
      void qc.invalidateQueries({ queryKey: analyticsKeys.me });
      void qc.invalidateQueries({ queryKey: analyticsKeys.overview });
      void qc.invalidateQueries({ queryKey: assignmentKeys.me });
    },
  });
}

export function useStartTrip(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (location: TripLocation) => startTrip(id, location),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tripKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: tripKeys.list() });
      void qc.invalidateQueries({ queryKey: analyticsKeys.me });
      void qc.invalidateQueries({ queryKey: analyticsKeys.overview });
    },
  });
}

export function useEndTrip(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (location: TripLocation) => endTrip(id, location),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tripKeys.detail(id) });
      void qc.invalidateQueries({ queryKey: tripKeys.route(id) });
      void qc.invalidateQueries({ queryKey: tripKeys.list() });
      void qc.invalidateQueries({ queryKey: analyticsKeys.me });
      void qc.invalidateQueries({ queryKey: analyticsKeys.overview });
    },
  });
}
