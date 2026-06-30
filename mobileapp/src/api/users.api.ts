// Current employee profile.

import { apiRequest } from "@/src/api/client";
import type { Employee } from "@/src/types";

export function getMe(): Promise<Employee> {
  return apiRequest<Employee>("/me");
}
