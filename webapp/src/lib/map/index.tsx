// Provider resolver. Selects the active map provider based on configuration.
// Today only the placeholder provider exists; when a real provider is added
// (e.g. Google Maps gated on env.googleMapsApiKey), register it here and the
// rest of the app continues to use <MapView /> unchanged.

import { env } from "@/lib/env";
import { PlaceholderMap } from "@/lib/map/PlaceholderMap";
import type { MapProvider, MapViewProps } from "@/lib/map/types";

const placeholderProvider: MapProvider = {
  id: "placeholder",
  available: true,
  MapView: PlaceholderMap,
};

export function resolveMapProvider(): MapProvider {
  // Future: if (env.googleMapsApiKey) return googleMapsProvider;
  return placeholderProvider;
}

const activeProvider = resolveMapProvider();

export const isRealMapAvailable = Boolean(env.googleMapsApiKey);

export function MapView(props: MapViewProps) {
  const Provider = activeProvider.MapView;
  return <Provider {...props} />;
}

export type { LatLng, MapMarker, MapPolyline, MapViewProps } from "@/lib/map/types";
