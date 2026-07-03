// Presentation helpers shared across screens.

import type { TripStatus } from "@/src/types";

export const TRANSPORT_OPTIONS = [
  { value: "TWO_WHEELER", label: "2 Wheeler", icon: "motorbike" },
  { value: "THREE_WHEELER", label: "3 Wheeler", icon: "rickshaw" },
  { value: "FOUR_WHEELER", label: "4 Wheeler", icon: "car" },
  { value: "BUS", label: "Bus", icon: "bus" },
  { value: "METRO", label: "Metro", icon: "subway-variant" },
  { value: "WALKING", label: "Walking", icon: "walk" },
] as const;

// Google travel mode used to estimate travel time for a transport option,
// mirroring how Google Maps switches ETA by mode.
export function transportTravelMode(
  value: string,
): "driving" | "walking" | "bicycling" | "transit" {
  switch (value) {
    case "WALKING":
      return "walking";
    case "BUS":
    case "METRO":
      return "transit";
    default:
      // 2/3/4-wheeler and anything unknown → road driving estimate.
      return "driving";
  }
}

// MaterialCommunityIcons glyph name for a transport option, used to badge the
// live navigation marker with the chosen vehicle (Google-Maps style). Falls
// back to a directional chevron for unknown modes.
export function transportIcon(value: string): string {
  const match = TRANSPORT_OPTIONS.find((o) => o.value === value);
  return match?.icon ?? "navigation-variant";
}

export function transportLabel(value: string): string {
  const match = TRANSPORT_OPTIONS.find((o) => o.value === value);
  if (match) return match.label;
  return value
    .toLowerCase()
    .split("_")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

export function formatDistanceKm(km: number | null | undefined): string {
  if (km == null) return "—";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(km < 10 ? 2 : 1)} km`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || seconds <= 0) return "0m";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export const TRIP_STATUS_META: Record<
  TripStatus,
  { label: string; tone: "neutral" | "primary" | "success" | "warning" }
> = {
  CREATED: { label: "Planned", tone: "neutral" },
  ACTIVE: { label: "In progress", tone: "primary" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "warning" },
};
