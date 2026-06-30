// Presentation helpers shared across screens.

import type { TripStatus } from "@/src/types";

export const TRANSPORT_OPTIONS = [
  { value: "WALK", label: "Walking", icon: "navigation" },
  { value: "BIKE", label: "Bike", icon: "wind" },
  { value: "CAR", label: "Car", icon: "truck" },
  { value: "PUBLIC_TRANSPORT", label: "Public transport", icon: "map" },
] as const;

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
