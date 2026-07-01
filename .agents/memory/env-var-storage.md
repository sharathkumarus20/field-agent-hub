---
name: Env var storage on Replit
description: Where to put API keys vs plain config so secrets never land in version control.
---

# Env var storage: `.replit` userenv vs Secrets

`setEnvVars({ environment: "shared" | "development" | ... })` persists the values
as plain text in the committed `.replit` file under `[userenv.*]`. That is fine
for non-sensitive config (ports, hostnames, feature flags, public base paths) but
**not** for API keys/tokens — even "publishable" frontend keys — because it puts
the value into version control.

**Rule:** store any API key/token/credential in Replit **Secrets** via
`requestEnvVar({ requestType: "secret", keys: [...] })`. Secrets are injected as
env vars at runtime/build but are NOT committed. This includes frontend keys like
`VITE_*` / `EXPO_PUBLIC_*` — they are inlined into the client bundle at build time
from `process.env`, and Secrets satisfy that just as well as userenv, without the
repo footprint.

**Why:** this project's `replit.md` requires "never hardcode secrets/API keys
anywhere." A key sitting in the committed `.replit` violates that even though the
app technically reads it from an env var.

**How to apply:** if you already ran `setEnvVars` for a key, remove it with
`deleteEnvVars({ keys, environment })` and re-add it via `requestEnvVar` as a
secret. Vite/Expo/pydantic all read these from `process.env`, so no code changes
are needed — only restart the workflows so the new env is picked up.
