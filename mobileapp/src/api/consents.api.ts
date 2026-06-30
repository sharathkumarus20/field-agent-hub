// Consent status + submission (DPDP + SIM tracking).

import { apiRequest } from "@/src/api/client";
import type { ConsentRecord, ConsentStatus } from "@/src/types";

export function getConsentStatus(): Promise<ConsentStatus> {
  return apiRequest<ConsentStatus>("/consents/status");
}

export function submitConsents(input: {
  dpdp: boolean;
  sim_tracking: boolean;
}): Promise<ConsentRecord[]> {
  return apiRequest<ConsentRecord[]>("/consents", {
    method: "POST",
    body: input,
  });
}
