import { apiRequest } from "@/api/client";
import type { DashboardSummaryResponse, MovementItem } from "@/types";

export function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  return apiRequest<DashboardSummaryResponse>("/dashboard/summary");
}

export function getMovements(limit = 50): Promise<MovementItem[]> {
  return apiRequest<MovementItem[]>("/dashboard/movements", {
    query: { limit },
  });
}
