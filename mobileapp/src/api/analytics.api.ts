// Analytics: per-employee (self) aggregates. Read-only.

import { apiRequest } from "@/src/api/client";
import type { EmployeeAnalyticsResponse } from "@/src/types";

export function getMyAnalytics(): Promise<EmployeeAnalyticsResponse> {
  return apiRequest<EmployeeAnalyticsResponse>("/analytics/me");
}
