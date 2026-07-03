// Analytics: per-employee (self) aggregates. Read-only.

import { apiRequest } from "@/src/api/client";
import type {
  EmployeeAnalyticsResponse,
  EmployeeOverviewResponse,
} from "@/src/types";

export function getMyAnalytics(): Promise<EmployeeAnalyticsResponse> {
  return apiRequest<EmployeeAnalyticsResponse>("/analytics/me");
}

// Date-range-filterable productivity overview for the redesigned dashboard.
// `start`/`end` are ISO-8601 timestamps (omit for all-time).
export function getMyOverview(range?: {
  start?: string;
  end?: string;
}): Promise<EmployeeOverviewResponse> {
  return apiRequest<EmployeeOverviewResponse>("/analytics/me/overview", {
    query: { start: range?.start, end: range?.end },
  });
}
