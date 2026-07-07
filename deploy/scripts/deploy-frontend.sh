#!/usr/bin/env bash
# Rebuild and redeploy ONLY the Web Admin SPA (and reload the proxy).
# Run from the repo root or deploy/. Requires deploy/.env (see .env.example).
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "ERROR: deploy/.env not found. Copy .env.example to .env and fill in values." >&2
  exit 1
fi

docker compose --env-file .env build webapp
docker compose --env-file .env up -d webapp proxy

echo "Web Admin redeployed."
