// Quick status filters for the trip list (search + chips).

import type { TripSummaryItem } from "@/src/types";

export type StatusFilterKey =
  | "all"
  | "assigned"
  | "self"
  | "pending"
  | "active"
  | "completed"
  | "cancelled";

export const STATUS_FILTERS: { key: StatusFilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "assigned", label: "Assigned" },
  { key: "self", label: "My Trips" },
  { key: "pending", label: "Pending" },
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export function matchesStatusFilter(
  item: TripSummaryItem,
  key: StatusFilterKey,
): boolean {
  switch (key) {
    case "all":
      return true;
    case "assigned":
      return item.source === "ASSIGNED";
    case "self":
      return item.source === "SELF";
    case "pending":
      return item.status === "CREATED";
    case "active":
      return item.status === "ACTIVE";
    case "completed":
      return item.status === "COMPLETED";
    case "cancelled":
      return item.status === "CANCELLED";
  }
}
