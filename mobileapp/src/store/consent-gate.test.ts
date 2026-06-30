import { describe, expect, it } from "vitest";

import {
  type ConsentPhase,
  isConsentRequired,
  selectConsentGate,
} from "@/src/store/consent-gate";
import type { ConsentStatus } from "@/src/types";

const requiredStatus: ConsentStatus = {
  required: true,
  interval_days: 30,
  types_needed: ["DPDP", "SIM_TRACKING"],
};

const satisfiedStatus: ConsentStatus = {
  required: false,
  interval_days: 30,
  types_needed: [],
  dpdp_granted_at: "2026-06-01T00:00:00Z",
  sim_granted_at: "2026-06-01T00:00:00Z",
};

describe("isConsentRequired (fail-closed default)", () => {
  const unresolvedPhases: ConsentPhase[] = ["idle", "loading", "error"];

  it.each(unresolvedPhases)(
    "treats consent as required while phase is %s, even with a stale status",
    (phase) => {
      // Even if a previously-fetched satisfied status lingers, an unresolved
      // phase must never report consent as satisfied.
      expect(isConsentRequired(phase, satisfiedStatus)).toBe(true);
      expect(isConsentRequired(phase, null)).toBe(true);
    },
  );

  it("trusts a resolved status that reports consent satisfied", () => {
    expect(isConsentRequired("ready", satisfiedStatus)).toBe(false);
  });

  it("trusts a resolved status that reports consent required", () => {
    expect(isConsentRequired("ready", requiredStatus)).toBe(true);
  });

  it("defaults to required when a ready status is missing the flag", () => {
    expect(isConsentRequired("ready", null)).toBe(true);
  });
});

describe("selectConsentGate", () => {
  it("shows loading while auth is still resolving", () => {
    expect(
      selectConsentGate({
        authStatus: "loading",
        consentPhase: "idle",
        consentRequired: true,
      }),
    ).toBe("loading");
  });

  it("routes signed-out users to the auth flow", () => {
    expect(
      selectConsentGate({
        authStatus: "signed-out",
        consentPhase: "idle",
        consentRequired: true,
      }),
    ).toBe("auth");
  });

  it("shows loading while a signed-in user's consent status is in flight", () => {
    for (const consentPhase of ["loading", "idle"] as ConsentPhase[]) {
      expect(
        selectConsentGate({
          authStatus: "signed-in",
          consentPhase,
          consentRequired: true,
        }),
      ).toBe("loading");
    }
  });

  // Scenario 1: a consent-required user is routed to the consent screen.
  it("routes a consent-required user to the consent screen", () => {
    expect(
      selectConsentGate({
        authStatus: "signed-in",
        consentPhase: "ready",
        consentRequired: true,
      }),
    ).toBe("consent");
  });

  // Scenario 2: a failed consent-status fetch must show the error screen and
  // never fall through to the app — this is the network-hiccup safety property.
  it("blocks app access with the error screen when the consent fetch fails", () => {
    const gate = selectConsentGate({
      authStatus: "signed-in",
      consentPhase: "error",
      // required can momentarily read false from stale state; the error phase
      // must still win so a network hiccup can never open the gate.
      consentRequired: false,
    });
    expect(gate).toBe("error");
    expect(gate).not.toBe("app");
  });

  // Scenario 3: after submitting consent the user lands in the app.
  it("routes a consented user into the app", () => {
    expect(
      selectConsentGate({
        authStatus: "signed-in",
        consentPhase: "ready",
        consentRequired: false,
      }),
    ).toBe("app");
  });

  it("never returns app for any unresolved or errored consent phase", () => {
    const phases: ConsentPhase[] = ["idle", "loading", "error"];
    for (const consentPhase of phases) {
      // consentRequired derives fail-closed (true) for these phases, but assert
      // the gate stays out of the app regardless of that derived value.
      for (const consentRequired of [true, false]) {
        expect(
          selectConsentGate({
            authStatus: "signed-in",
            consentPhase,
            consentRequired,
          }),
        ).not.toBe("app");
      }
    }
  });
});
