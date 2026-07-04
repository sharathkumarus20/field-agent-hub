// Pluggable map abstraction.
//
// The app renders routes through this interface so a real provider
// (e.g. Google Maps) can be dropped in later — when VITE_GOOGLE_MAPS_API_KEY
// is provided — WITHOUT changing any page/component code. Until then a clean
// placeholder provider stands in.

import type { ComponentType } from "react";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapMarker {
  position: LatLng;
  label?: string;
  // "start" | "end" | "destination" | "current"
  kind?: string;
}

export interface MapPolyline {
  path: LatLng[];
  // "tracked" | "untracked" | "planned"
  variant?: "tracked" | "untracked" | "planned";
}

export interface MapViewProps {
  markers?: MapMarker[];
  polylines?: MapPolyline[];
  // Optional point to emphasize (e.g. playback cursor).
  highlight?: LatLng | null;
  center?: LatLng | null;
  className?: string;
  // Shown by placeholder providers / empty states.
  emptyMessage?: string;
}

export interface MapProvider {
  id: string;
  available: boolean;
  MapView: ComponentType<MapViewProps>;
}
