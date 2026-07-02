import { apiRequest, ApiError } from "@/api/client";
import { getToken, clearAuth, emitUnauthorized } from "@/lib/auth-token";
import { env } from "@/lib/env";
import type { Assignment, AssignmentStatus, AssignmentUploadResult } from "@/types";

export interface AssignmentFilters {
  branch_id?: string;
  assignment_status?: AssignmentStatus;
}

export function listAssignments(
  filters: AssignmentFilters = {},
): Promise<Assignment[]> {
  return apiRequest<Assignment[]>("/assignments", { query: { ...filters } });
}

export function assignAssignment(
  assignmentId: string,
  employeeId: string,
): Promise<Assignment> {
  return apiRequest<Assignment>(`/assignments/${assignmentId}/assign`, {
    method: "POST",
    body: { employee_id: employeeId },
  });
}

export function cancelAssignment(assignmentId: string): Promise<Assignment> {
  return apiRequest<Assignment>(`/assignments/${assignmentId}/cancel`, {
    method: "POST",
  });
}

// Downloads the reference .xlsx template (header row + example rows) and
// triggers a browser save. Goes direct (not the JSON client) because the
// response is a binary file, while reusing the same base URL and bearer token.
export async function downloadAssignmentTemplate(): Promise<void> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${env.apiBaseUrl}/assignments/template`, {
      method: "GET",
      headers,
    });
  } catch {
    throw new ApiError(0, "Network error — could not reach the server.", null);
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearAuth();
      emitUnauthorized();
    }
    throw new ApiError(
      response.status,
      response.statusText || "Could not download the template.",
      null,
    );
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "trip-assignments-template.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Multipart upload. The shared JSON client can't send FormData, so this posts
// directly while reusing the same base URL, bearer token, and error shape.
export async function uploadAssignments(
  file: File,
): Promise<AssignmentUploadResult> {
  const form = new FormData();
  form.append("file", file);

  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${env.apiBaseUrl}/assignments/upload`, {
      method: "POST",
      headers,
      body: form,
    });
  } catch {
    throw new ApiError(0, "Network error — could not reach the server.", null);
  }

  const isJson = response.headers
    .get("content-type")
    ?.includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    if (response.status === 401) {
      clearAuth();
      emitUnauthorized();
    }
    const message = extractMessage(payload, response.statusText || "Upload failed");
    throw new ApiError(response.status, message, payload);
  }

  return payload as AssignmentUploadResult;
}

function extractMessage(data: unknown, fallback: string): string {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const error = record.error;
    if (typeof error === "string") return error;
    if (error && typeof error === "object") {
      const nested = error as Record<string, unknown>;
      if (typeof nested.message === "string") return nested.message;
    }
    const detail = record.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as Record<string, unknown>;
      if (typeof first?.msg === "string") return String(first.msg);
    }
  }
  return fallback;
}
