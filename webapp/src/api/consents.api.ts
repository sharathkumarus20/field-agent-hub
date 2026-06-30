import { apiRequest } from "@/api/client";
import type { Configuration, ConfigurationInput } from "@/types";

export function getConfiguration(): Promise<Configuration> {
  return apiRequest<Configuration>("/config");
}

export function updateConfiguration(
  input: ConfigurationInput,
): Promise<Configuration> {
  return apiRequest<Configuration>("/config", { method: "PUT", body: input });
}
