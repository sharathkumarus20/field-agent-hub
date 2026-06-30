// React Query hooks for trip data.

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  createTrip,
  endTrip,
  getTrip,
  getTripRoute,
  listMyTrips,
  startTrip,
} from "@/src/api/trips.api";
import type { TripCreateInput, TripLocation } from "@/src/types";

export const tripKeys = {
  all: ["trips"] as const,
  list: () => [...tripKeys.all, "list"] as const,
  detail: (id: string) => [...tripKeys.all, "detail", id] as const,
  route: (id: string) => [...tripKeys.all, "route", id] as const,
};

export function useMyTrips() {
  return useQuery({ queryKey: tripKeys.list(), queryFn: listMyTrips });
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

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TripCreateInput) => createTrip(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tripKeys.list() });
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
    },
  });
}
