// Destination search: Google Places autocomplete, details, and distance.
//
// All calls go through the backend (env-driven base URL); the Google Maps key
// stays server-side and is never bundled into or exposed by the client.

import { apiRequest } from "@/src/api/client";
import type {
  DirectionsResult,
  DistanceResult,
  PlaceDetails,
  PlaceSuggestion,
  ReverseGeocodeResult,
  TravelMode,
} from "@/src/types";

export function autocompletePlaces(
  query: string,
  sessionToken: string,
  origin?: { lat: number; lng: number } | null,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  return apiRequest<PlaceSuggestion[]>("/places/autocomplete", {
    query: {
      query,
      session_token: sessionToken,
      // Bias (not restrict) results toward the agent's current area, like the
      // Google Maps search box.
      ...(origin ? { origin_lat: origin.lat, origin_lng: origin.lng } : {}),
    },
    signal,
  });
}

export function getPlaceDetails(
  placeId: string,
  sessionToken: string,
): Promise<PlaceDetails> {
  return apiRequest<PlaceDetails>("/places/details", {
    query: { place_id: placeId, session_token: sessionToken },
  });
}

export function getDistance(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  mode: TravelMode = "driving",
): Promise<DistanceResult> {
  return apiRequest<DistanceResult>("/places/distance", {
    query: {
      origin_lat: origin.lat,
      origin_lng: origin.lng,
      dest_lat: dest.lat,
      dest_lng: dest.lng,
      mode,
    },
  });
}

export function getDirections(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  mode: TravelMode = "driving",
): Promise<DirectionsResult> {
  return apiRequest<DirectionsResult>("/places/directions", {
    query: {
      origin_lat: origin.lat,
      origin_lng: origin.lng,
      dest_lat: dest.lat,
      dest_lng: dest.lng,
      mode,
    },
  });
}

export function reverseGeocode(point: {
  lat: number;
  lng: number;
}): Promise<ReverseGeocodeResult> {
  return apiRequest<ReverseGeocodeResult>("/places/reverse-geocode", {
    query: { lat: point.lat, lng: point.lng },
  });
}
