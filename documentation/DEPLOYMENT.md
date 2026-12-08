# Deployment and operations guide (Phase 7)

This guide prepares the existing Phases 1–6 application for deployment. It does **not**
deploy anything, and no paid hosting was provisioned. The container files in
`deployment/` are **templates that were not executed in this workspace**; the manual
commands below are the verified local path.

## 1. Architecture and request flow

```text
Browser (React SPA, frontend/dist)
   |  HTTPS, JSON over fetch(), credentials: 'include' (HttpOnly cookie)
   v
Reverse proxy (nginx: TLS termination, /api proxy, SPA fallback)
   |
   +-- /api/* ----------> FastAPI (uvicorn) --> SQLAlchemy --> SQLite file
   +-- /* --------------> static index.html + hashed assets
```

- The frontend has **no secrets**. `VITE_API_BASE_URL` is compiled into public JS by design.
- The backend holds all secrets in server-side environment variables / `.env`.
- Optional LLM calls are server-side only; prompts contain no patient PII, and
  `LLM_PROVIDER=none` (deterministic fallback) is the verified default.

## 2. Secure configuration

1. Copy `backend/.env.production.example` to `backend/.env` on the **server** and fill real
   values. Never commit `.env`; it is gitignored.
2. Generate a fresh secret on the server:

   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

   Put the output in `SECRET_KEY`. With `ENVIRONMENT=production`, startup **refuses to run**
   if it is still a placeholder, if `COOKIE_SECURE=false`, or if `CORS_ORIGINS` contains `*`.
3. Use HTTPS end to end. `COOKIE_SECURE=true` and `COOKIE_SAMESITE=lax` are required in
   production; do not set `SameSite=none` unless you also add CSRF protection.
4. Set `CORS_ORIGINS` to the exact frontend origin(s), e.g.
   `["https://app.example.edu"]`. Because cookies are used, a wildcard is unsafe and is
   rejected by the production guard.
5. Keep `LLM_PROVIDER=none` unless a reviewed, approved provider is explicitly enabled.
   Never place an API key in a `VITE_` variable, the frontend, logs, or this repository.
6. Do not publish `backend/dementia.db`. It contains patient records and is gitignored.
   Restrict filesystem permissions to the service account.

Development and production are separated: `ENVIRONMENT` defaults to `development`, so the
local workflow and the automated test suite keep their permissive defaults.

## 3. Production startup (manual path)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# ensure backend/.env contains the production values from section 2
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Run uvicorn behind a process manager (systemd, supervisord) so it restarts on failure.
**Do not use `--reload` in production.** With SQLite, prefer a **single worker**: multiple
workers contend on one writer and can cause locking errors. If you need horizontal scaling,
migrate to a network database first (section 7) and then add workers.

### Frontend

```bash
cd frontend
cp .env.production.example .env.production   # set the real VITE_API_BASE_URL
npm ci
npm run build                                  # tsc -b && vite build -> dist/
```

Serve `frontend/dist` as static files with an SPA fallback (`try_files $uri /index.html`);
see `deployment/nginx.conf`. Built asset paths are absolute (`/assets/...`), so hosting
under a sub-path requires setting Vite's `base` option.

### Container template (optional, untested here)

From the project root, after creating `backend/.env`:

```bash
docker compose -f deployment/docker-compose.yml up --build -d
```

The compose file uses a named volume for the database (`DATABASE_URL=sqlite:////data/dementia.db`)
and exposes the app on port 8080. Adapt domains, TLS and secrets before any real use.

## 4. Health-check verification

`/api/health` (and its unversioned alias `/health`) returns liveness plus database
connectivity. It returns HTTP 503 with `{"detail":"Database unavailable"}` if the DB query
fails. It does **not** verify the LLM provider, disk writability or authenticated flows.

```bash
curl -fsS https://api.example.edu/api/health
# expected: {"status":"ok","service":"...","version":"0.1.0","database":"connected"}

# Shell probe suitable for a container/process supervisor:
curl -fsS https://api.example.edu/api/health >/dev/null && echo healthy
```

Use this as both liveness and readiness probe after startup and after any DB restore.

## 5. Database backup and restore

The development file is `backend/dementia.db` (~60 KB). It is preserved by startup
(`create_all` only adds missing tables). **Back it up before any potentially destructive
operation** (schema change, manual SQL, migration, server move, or restore test).

### Backup while the app is running (SQLite online backup)

```bash
# From the project root; writes a consistent snapshot even with active readers.
sqlite3 backend/dementia.db ".backup 'backup/dementia-$(date +%Y%m%d-%H%M%S).db'"
```

### Backup with the app stopped (simple copy)

```bash
# Stop uvicorn first, then copy the DB and any WAL/SHM sidecars together.
cp backend/dementia.db backup/dementia.manual.db
# If present, also copy backend/dementia.db-wal and backend/dementia.db-shm.
```

If `sqlite3` is unavailable, the same online backup can be made with Python's stdlib:

```bash
python -c "import sqlite3; s=sqlite3.connect('backend/dementia.db'); d=sqlite3.connect('backup/dementia.py.db'); s.backup(d); d.close(); s.close()"
```

### Restore

```bash
# Stop the app, keep a copy of the current DB, then restore the snapshot.
cp backup/dementia-YYYYMMDD-HHMMSS.db backend/dementia.db
sqlite3 backend/dementia.db "PRAGMA integrity_check;"   # expect: ok
# Restart the app and verify: curl -fsS .../api/health
```

Never delete the current DB until the restored copy has been verified. Store backups
off-host with restricted access; they contain patient data.

## 6. Database migration options (before changing anything)

- `Base.metadata.create_all` creates **missing tables only**; it does not alter existing
  columns/constraints. Future schema changes need an explicit migration path (e.g. Alembic)
  or carefully reviewed manual SQL, each preceded by the backup procedure above.
- SQLite is suitable for a single-process, single-node deployment. Single-file writes and
  the absence of network access make it a poor fit for multiple workers or multiple hosts.
- Migration options, in increasing effort: (1) stay on SQLite with one worker and scheduled
  backups; (2) move the file to a mounted volume with strict permissions; (3) switch the
  SQLAlchemy `DATABASE_URL` to PostgreSQL and run an explicit data migration. No change is
  made here — choose after review. The ORM models are standard SQLAlchemy, so option 3
  needs no application redesign.
- `PRAGMA foreign_keys=ON` is enabled per connection at startup so the declared
  `ON DELETE CASCADE` rules are honoured.

## 7. CORS and cookies

- Keep `CORS_ORIGINS` an explicit list of trusted origins with `allow_credentials=True`.
- Never use `["*"]` with credentialed cookies: the production guard rejects it.
- If frontend and backend are served from one origin via the nginx proxy, you may narrow
  `CORS_ORIGINS` to that single origin (or rely on same-origin requests).

## 8. Pre-deployment checklist

- [ ] `ENVIRONMENT=production`, fresh `SECRET_KEY`, `COOKIE_SECURE=true`, exact `CORS_ORIGINS`.
- [ ] HTTPS configured; no `.env`, DB, or patient data in the repository or image layers.
- [ ] Backend test suite: 145 passed. Frontend: 100 passed, lint clean, build successful.
- [ ] `curl -fsS /api/health` returns `status: ok` after startup and after any restore.
- [ ] A verified backup exists and a restore was rehearsed on a throwaway copy.
- [ ] Single uvicorn worker (SQLite), process supervisor enabled, `--reload` disabled.
- [ ] `frontend/dist` served with SPA fallback; `VITE_API_BASE_URL` points to the real API.
- [ ] LLM left on `none` unless reviewed; no keys in frontend, logs or prompts.

## 9. Troubleshooting

| Symptom | Likely cause / action |
|---|---|
| Startup fails with "Insecure production configuration" | Fix the exact setting named in the error (secret, secure cookie, or wildcard CORS). |
| Health returns 503 | Database path/permissions wrong, or restore incomplete; check `DATABASE_URL`. |
| Browser login works locally but not on deployed origin | `CORS_ORIGINS` mismatch or `COOKIE_SECURE=false` over HTTPS. |
| Deep links 404 | nginx missing `try_files ... /index.html` SPA fallback. |
| "Database is locked" | More than one uvicorn worker on SQLite; use a single worker or migrate. |
| Content always labelled "Standard content" | Expected: `LLM_PROVIDER=none` fallback. No live AI is claimed. |
