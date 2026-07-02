import { apiRequest } from "@/api/client";
import type { AdminAnalyticsResponse } from "@/types";

export function getAdminAnalytics(): Promise<AdminAnalyticsResponse> {
  return apiRequest<AdminAnalyticsResponse>("/analytics/overview");
}
