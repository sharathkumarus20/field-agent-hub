// Assigned trips waiting for the signed-in agent to start.

import { apiRequest } from "@/src/api/client";
import type { Assignment } from "@/src/types";

export function listMyAssignments(): Promise<Assignment[]> {
  return apiRequest<Assignment[]>("/me/assignments");
}
