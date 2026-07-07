---
name: External database override on Replit
description: How to point this project's backend at an external Postgres when Replit manages DATABASE_URL
---

# External database override

Rule: `DATABASE_URL` is populated directly by Replit's managed-database integration — it cannot be requested or replaced as a user secret (`requestEnvVar` rejects it). To point the app at an external Postgres (e.g. AWS RDS), use the `APP_DATABASE_URL` secret; the backend settings prefer it over `DATABASE_URL` when set and non-empty.

**Why:** During the July 2026 RDS migration, attempting to request/override `DATABASE_URL` failed with "directly populated by Replit from the user's account". The override var keeps zero risk of the platform re-syncing the value back to the managed DB.

**SSL in transit:** libpq's default `sslmode=prefer` happened to negotiate TLS to RDS, but `prefer` silently downgrades to plaintext if the server stops offering SSL. The backend config layer now appends `sslmode=require` to any Postgres URL that doesn't already pin an `sslmode` (explicit values like `disable`/`verify-full` are respected), so both the app engine and Alembic are covered without editing the secret. Verify with `select ssl, version from pg_stat_ssl where pid = pg_backend_pid()`.

**How to apply:** Any future DB switch (staging/prod RDS, different cluster) = update the `APP_DATABASE_URL` secret and restart the API workflow — no code change. Removing/blanking `APP_DATABASE_URL` falls back to the Replit-managed DB (which was left intact as rollback after the RDS migration). Cross-region data copies from Replit to RDS: use psycopg2 `COPY TO STDOUT`/`COPY FROM STDIN` streaming — SQLAlchemy `executemany` inserts are ~100× slower over the WAN and will time out. Also note: a bash-tool timeout kill can orphan a child python process that keeps running and commits later — re-check target state before retrying a "failed" copy.
