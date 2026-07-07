#!/usr/bin/env bash
# Rebuild and redeploy ONLY the backend API service.
# Run from the repo root or deploy/. Requires deploy/.env (see .env.example)
# with APP_DATABASE_URL pointing at the RDS Postgres instance.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  echo "ERROR: deploy/.env not found. Copy .env.example to .env and fill in values." >&2
  exit 1
fi

docker compose --env-file .env build backend
docker compose --env-file .env up -d backend

echo "Waiting for backend health..."
for i in $(seq 1 30); do
  if docker compose --env-file .env exec -T backend python -c \
    "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://localhost:8080/api/healthz', timeout=5).status == 200 else 1)" \
    2>/dev/null; then
    echo "Backend healthy."
    exit 0
  fi
  sleep 2
done

echo "ERROR: backend failed health check. Recent logs:" >&2
docker compose --env-file .env logs --tail=50 backend >&2
exit 1
