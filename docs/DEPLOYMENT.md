# Deployment guide

DENTORA deploys as **three managed services** with no custom domain required:

| Part | Service | Runtime | Configuration |
|---|---|---|---|
| Frontend | **Netlify** | Next.js 16 (server runtime kept; no static export) | `netlify.toml`, env: `NEXT_PUBLIC_SITE_URL`, `DENTORA_API_ORIGIN` |
| Backend | **Render** | Laravel 13 on PHP 8.3 + Apache, Docker web service | `render.yaml`, `backend/Dockerfile`, `backend/docker/start.sh` |
| Database | **Neon** | PostgreSQL 16 with TLS | `DB_*` env vars on Render, `DB_SSLMODE=require` |

Step-by-step beginner instructions (Windows): **[FREE_HOSTING.md](FREE_HOSTING.md)**.
Same-origin authentication design: **[SANCTUM_PROXY.md](SANCTUM_PROXY.md)**.
Super Admin: **[SUPER_ADMIN.md](SUPER_ADMIN.md)**. Rollback: **[ROLLBACK.md](ROLLBACK.md)**.

## 1. Architecture

```
Browser ── HTTPS ──> Netlify (Next.js)
   │  /api/*, /sanctum/csrf-cookie, /storage/*  (relative, same-origin)
   │        └─ Next route handlers proxy → DENTORA_API_ORIGIN (server-only, fixed)
   ▼
Render (Docker: php:8.3-apache, docroot backend/public)
   │  Laravel 13 · Sanctum SPA sessions · RBAC · /api/v1 · /up · /api/v1/health
   ▼  PostgreSQL over TLS (DB_SSLMODE=require)
Neon PostgreSQL 16
```

- **Why the proxy:** the browser only sees the Netlify origin, so Sanctum's `dentora-session` / `XSRF-TOKEN` cookies are first-party even on `*.netlify.app` + `*.onrender.com`, where browsers restrict third-party cookies. Sanctum is unchanged (no token-auth replacement).
- **Trusted proxies:** Render's edge is the only network path to the container; `render.yaml` sets `TRUSTED_PROXIES=*`, and `bootstrap/app.php` trusts **only** `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Port` (never `X-Forwarded-Host`). For a self-hosted deployment set the real proxy IPs/CIDRs instead of `*`.
- **Laravel runtime caches** (`config:cache`, `route:cache`, `view:cache`) are built in the container entrypoint from the platform environment at every boot — never at Docker build time.
- **Migrations:** one migration process at boot: `php artisan migrate --force --isolated=file` (file cache lock; retried up to 5 times for Neon cold start), followed by the idempotent RBAC seeder (`db:seed --force`, roles/permissions only, no users). No second migration process exists.

## 2. Render configuration (`render.yaml`)

- `type: web`, `runtime: docker`, `plan: free`, `region: frankfurt`, `dockerfilePath: ./backend/Dockerfile`, `dockerContext: ./backend`, `healthCheckPath: /api/v1/health`, `autoDeploy: true`.
- Fixed env vars: `APP_ENV=production`, `APP_DEBUG=false`, `APP_VERSION`, `TRUSTED_PROXIES=*`, `DB_CONNECTION=pgsql`, `DB_PORT=5432`, `DB_SSLMODE=require`, `SESSION_DRIVER=database`, `SESSION_SECURE_COOKIE=true`, `SESSION_HTTP_ONLY=true`, `SESSION_SAME_SITE=lax`, `CACHE_STORE=database`, `FILESYSTEM_DISK=public`, `AVATAR_DISK=public`, `QUEUE_CONNECTION=database`, `BCRYPT_ROUNDS=12`, `MAIL_MAILER=log`, `MAIL_PORT=587`, `MAIL_FROM_ADDRESS=no-reply@dentora.example`, `MAIL_FROM_NAME=DENTORA`, `LOG_CHANNEL=stderr`, `LOG_LEVEL=warning`.
- Prompted (`sync: false`) values to fill when applying the Blueprint: `APP_KEY`, `APP_URL`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `SANCTUM_STATEFUL_DOMAINS`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`.
- Optional values added later in the dashboard: SMTP (`MAIL_MAILER=smtp`, `MAIL_SCHEME`, `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`), S3-compatible storage (`AVATAR_DISK=s3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_BUCKET`, `AWS_ENDPOINT`, `AWS_URL`, `AWS_USE_PATH_STYLE_ENDPOINT`, `AVATAR_VISIBILITY`).

**Docker image** (`backend/Dockerfile`): `php:8.3-apache-bookworm`, extensions `pdo_pgsql pgsql mbstring zip gd opcache bcmath`, `mod_rewrite` + `mod_headers`, composer dependencies with `--no-dev --optimize-autoloader`, `package:discover` at build with a throwaway key, `expose_php=Off`, upload limits `upload_max_filesize=4M` / `post_max_size=6M`, Apache docroot `/var/www/html/public` with `AllowOverride All` and `Options +FollowSymLinks -Indexes`, logs to stdout/stderr, listener on `${PORT}` (Render sets `PORT`, default 10000), writable `storage/` + `bootstrap/cache/`. The entrypoint fails fast if `APP_KEY` is missing, runs `storage:link`, caches config/routes/views, migrates + seeds, then starts `apache2-foreground`.

## 3. Neon configuration

- Create a free Neon project (region closest to users, e.g. Frankfurt).
- Use the **direct endpoint** host (no `-pooler`) for Laravel and migrations. Connection pooling is not required for one Render free instance; the direct endpoint avoids transaction-pooler caveats with prepared statements.
- Copy `DB_HOST`, `DB_PORT=5432`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, and set `DB_SSLMODE=require` (Neon requires TLS). `config/database.php` passes `sslmode` to the pdo_pgsql DSN (`PostgresConnector::addSslOptions`).
- Alternative: set `DB_URL=postgresql://USER:PASSWORD@HOST/neondb?sslmode=require` and leave `DB_*` host/credentials empty. Do not mix both — if `DB_URL` is set it overrides the individual connection parts.
- No database credentials go into the frontend, the repository, or any `NEXT_PUBLIC_*` variable.

## 4. Netlify configuration (`netlify.toml`)

- `base = "frontend"`, `command = "npm run build"`, `publish = ".next"`, `NODE_VERSION = "22"`, `NEXT_TELEMETRY_DISABLED = "1"`, `[[plugins]] package = "@netlify/plugin-nextjs"`, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- Environment variables: `NEXT_PUBLIC_SITE_URL` (public site URL, baked at build) and `DENTORA_API_ORIGIN` (**server-only**, the Render API origin; never `NEXT_PUBLIC_`). `NEXT_PUBLIC_API_URL` is no longer used: the browser calls relative same-origin paths and the Next proxy forwards them.
- Server route handlers are preserved: `src/app/api/[...path]`, `src/app/sanctum/csrf-cookie`, `src/app/storage/[...path]`, `src/app/healthz`, `src/app/healthz/proxy`.

## 5. Backend environment for the proxy architecture

| Variable | Value |
|---|---|
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_KEY` | generated `base64:...` (Render env) |
| `APP_URL` | `https://YOUR-API.onrender.com` |
| `FRONTEND_URL` | `https://YOUR-SITE.netlify.app` |
| `CORS_ALLOWED_ORIGINS` | `https://YOUR-SITE.netlify.app` (explicit allowlist; production strips `*`) |
| `SANCTUM_STATEFUL_DOMAINS` | `YOUR-SITE.netlify.app` (host only) |
| `SESSION_DOMAIN` | unset/empty (host-only cookie; proxy strips `Domain`) |
| `SESSION_SECURE_COOKIE=true`, `SESSION_HTTP_ONLY=true`, `SESSION_SAME_SITE=lax`, `SESSION_DRIVER=database` | required |
| `TRUSTED_PROXIES` | `*` on Render (edge-only), or real CIDRs on self-hosting |
| `AVATAR_DISK` | `public` (ephemeral) or `s3` + `AWS_*` for persistent avatars |
| `MAIL_MAILER` | `log` (sends nothing) until `smtp` + credentials are configured |

Full variable reference: [ENVIRONMENT.md](ENVIRONMENT.md).

## 6. Health endpoints

| Endpoint | Checks | Notes |
|---|---|---|
| `GET https://api.onrender.com/up` | Laravel liveness | Framework health route, 200 |
| `GET https://api.onrender.com/api/v1/health` | API + database (`select 1`) | JSON `status`, `service`, `version`, `database`, `timestamp`; 200 or 503; no environment/paths/secrets; used by Render health check |
| `GET https://site.netlify.app/healthz` | Frontend availability | `{"status":"ok","service":"dentora-web"}` |
| `GET https://site.netlify.app/healthz/proxy` | Proxy → API → DB | `ok`/`degraded`, never reveals the upstream URL |
| `GET https://site.netlify.app/api/v1/health` | End-to-end through the proxy | Same JSON as the API health |

## 7. Production configuration checklist

- [ ] `APP_ENV=production`, `APP_DEBUG=false`, `APP_KEY` set (not committed), `APP_URL`/`FRONTEND_URL`/`CORS_ALLOWED_ORIGINS`/`SANCTUM_STATEFUL_DOMAINS` match the real URLs.
- [ ] Neon TLS (`DB_SSLMODE=require`), direct endpoint, least-privilege credential; manual `pg_dump` taken.
- [ ] Secure cookies on; `SESSION_DOMAIN` unset; `SESSION_DRIVER=database`.
- [ ] Render health check green; `/healthz/proxy` returns `ok`; `/api/v1/health` has `database: ok`.
- [ ] Registration works, refresh keeps the session, logout works, wrong password rejected, `/admin` blocked for students.
- [ ] Super Admin created manually via `dentora:setup-super-admin`; no default credentials exist.
- [ ] Real SMTP configured and test email received (verification + reset) before relying on email.
- [ ] Avatar storage decision made: accept ephemeral resets (documented) or configure S3 (`AVATAR_DISK=s3`).
- [ ] Dependency audits (`composer audit`, `npm audit`) run; logs monitored (Render logs via `LOG_CHANNEL=stderr`).
- [ ] Privacy/legal pages and data-processing terms added before collecting personal data (not part of Phase 01).
- [ ] **No sensitive clinical records or clinical images** on the free tier — migrate to paid hosting first.

## 7b. Phase 02 deployment and migration instructions

Phase 02 adds five new migrations (profile fields, Academy, quizzes, community, notifications) and
new permissions/categories in the seeder. No new mandatory environment variables are required.

1. **Back up first** — take a Neon branch/snapshot or `pg_dump` before migrating production.
2. **Deploy the backend** (Render) with the updated `backend/` directory (Docker/`render.yaml`
   unchanged). Render builds the image and runs `docker/start.sh`; apply the new migrations
   explicitly right after the deploy (Render Shell, or Render's pre-deploy command if configured):
   ```bash
   php artisan migrate --force
   php artisan db:seed --force   # idempotent: adds Phase 02 permissions, roles and categories
   php artisan config:cache && php artisan route:cache
   ```
   Confirm `GET https://YOUR-API.onrender.com/api/v1/health` reports `"version":"1.0.0-phase02"`
   and `"database":"ok"`.
3. **Deploy the frontend** (Netlify) with the updated `frontend/`. No config change is needed —
   `netlify.toml`, the `/api/*`, `/sanctum/csrf-cookie`, `/storage/*` proxy and
   `DENTORA_API_ORIGIN` stay the same. Node 22 is pinned in `netlify.toml`.
4. **Storage decision**:
   - Public media (avatars, course thumbnails, lesson images, community post images) is stored on
     `AVATAR_DISK`. Keep `AVATAR_DISK=s3` on Render if you already set it up; with a bucket set
     `AWS_*` as documented in `docs/FREE_HOSTING.md`. Without `s3`, files on Render's ephemeral disk
     disappear on redeploy (documented limitation).
   - Downloadable lesson resources use the private `RESOURCES_DISK` (default `local`,
     `storage/app/private`) and are streamed only through the authorised
     `/api/v1/academy/lessons/{lesson}/resource` route. This is also ephemeral on Render free
     instances; configure object storage for resources in a later phase if you need durable large
     files.
   - Uploads are capped at 2 MB (avatars) and 4 MB (images/resources). Avoid raising them past the
     Netlify Functions request-body limit (~6 MB) unless you switch to direct-to-storage uploads.
5. **Optional new env var**: `RESOURCES_DISK=local` (default; only change if you extend storage).
   `AVATAR_DISK` continues to control all public media. See `backend/.env.example` /
   `backend/.env.production.example`.
6. **Smoke test on production** after deploy:
   - Sign in → role dashboard loads (student/instructor/admin).
   - Instructor: create/publish a course with a text lesson, upload a thumbnail/image; create and
     publish a quiz.
   - Student: catalog shows the course, enroll, open lesson, mark complete; take quiz and see
     graded review; create a community post with image and comment.
   - Admin/Super Admin: `/admin` overview shows academy/quiz/moderation stats; verify queue and
     moderation pages work; suspend/reactivate a test account via confirmation dialog.
   - Check `/healthz/proxy` = `ok`, `/storage/...` proxy serves uploaded images when `AVATAR_DISK=public`.
7. **Rollback**: application rollback via Render/Netlify deploy history; database rollback of the
   five Phase 02 migrations with `php artisan migrate:rollback --step=5 --force` (see
   `docs/ROLLBACK.md` — this deletes Phase 02 data, so prefer a Neon branch restore if data exists).

## 8. Migrating to paid/self-hosted hosting later

The free-tier design migrates without code changes:

1. **Same-domain custom domain (recommended):** put frontend and API under one site (e.g. `app.example.com` + `api.example.com` with `SESSION_DOMAIN=.example.com`, or one domain with `/api` reverse-proxied to Laravel). Keep or remove the Next proxy — if the browser calls the API directly on the same site, set the client base back to that same-origin path (or keep the proxy pointing at `DENTORA_API_ORIGIN`).
2. **Paid Render / VPS / cPanel:** the Docker image or a standard PHP 8.3 host with docroot `backend/public` works; replace `TRUSTED_PROXIES=*` with your proxy's IPs/CIDRs; run `composer install --no-dev --optimize-autoloader`, `php artisan config:cache route:cache view:cache`, `php artisan migrate --force`, `php artisan db:seed --force`.
3. **Managed PostgreSQL:** Neon paid tier or another PostgreSQL provider; keep `DB_SSLMODE=require`, enable backups/PITR, restrict network access.
4. **Object storage:** `AVATAR_DISK=s3` with any S3-compatible provider.
5. **Email:** real SMTP with SPF/DKIM; keep `MAIL_FROM_ADDRESS` on a verified domain.
6. **Operations:** real backups, monitoring/alerting, log retention, WAF/rate limits, external penetration test and accessibility audit, CSP, privacy policy/terms before real clinical data.

### Self-hosted notes (Nginx / Apache)

- Document root must be `backend/public` (never the repository root); `public/.htaccess` is included for Apache (`AllowOverride All`).
- Nginx: `try_files $uri $uri/ /index.php?$query_string;` and deny dotfiles.
- Required PHP extensions: `pdo_pgsql`, `pgsql`, `mbstring`, `openssl`, `curl`, `fileinfo`, `gd`, `zip`, `bcmath`, `xml`, `ctype`, `tokenizer`.
- HTTPS required (`SESSION_SECURE_COOKIE=true`); schedule queue/scheduler only when later phases add jobs (Phase 01 API is synchronous).
