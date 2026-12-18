# Phase 01.1 — change plan and change log

Internal plan written before editing (from inspection of the supplied ZIPs `DENTORA Phase 01 source` and `DENTORA environment examples`) and the resulting changes. Phase 01.1 prepares the existing Phase 01 project for free-hosted deployment; it does not rebuild or extend it.

## 1. What was inspected first

- Source ZIP structure: `frontend/` (Next.js 16 App Router, React 19, TypeScript 5, Tailwind 4, e2e), `backend/` (Laravel 13, Sanctum SPA sessions, 10 migrations, PHPUnit tests), `docs/` (11 documents), root `netlify.toml`, `.gitignore`.
- Existing README and docs: `ARCHITECTURE.md`, `DEPLOYMENT.md`, `ENVIRONMENT.md`, `WINDOWS_SETUP.md`, `TEST_RESULTS.md`, `KNOWN_LIMITATIONS.md`, `FOLDER_STRUCTURE.md`, `API.md`, `FEATURES.md`, `DATABASE.md`, `PHASE_02.md`.
- Authentication: Sanctum stateful SPA (`$middleware->statefulApi()`), session driver `database`, `config/sanctum.php` stateful domains from `SANCTUM_STATEFUL_DOMAINS`, `config/cors.php` allowlist, `config/session.php` env-driven cookie settings, `AuthService` register/login/logout with session regeneration, signed verification link (`DentoraVerifyEmail`) wrapped in a `FRONTEND_URL/verify-email?...` link, password reset (`DentoraResetPassword`) to `FRONTEND_URL/reset-password?...`.
- API response format: `ApiResponse` envelope `{success, message, data|errors, error{code,details}, meta}`; JSON error rendering in `bootstrap/app.php`; health at `/api/v1/health` (exposed `environment`), `/up` from Laravel.
- Frontend API client: `src/lib/api.ts` using `NEXT_PUBLIC_API_URL` defaulting to `http://localhost:8000`, `credentials: "include"`, CSRF bootstrap from `/sanctum/csrf-cookie`, `X-XSRF-TOKEN` header, 419 retry.
- Storage: `ProfileService::updateAvatar()` hardcoded `$file->store('avatars', 'public')`; `UserResource` built avatar URL from `APP_URL/storage/...`; filesystem `s3` disk already configured with `AWS_*`.
- Email: log mailer default; SMTP variables already supported by `config/mail.php`.
- Super Admin: `SetupSuperAdmin` command (`dentora:setup-super-admin`), accepts `--name`, `--email`, `DENTORA_SETUP_PASSWORD`; refuses if a super_admin exists; requires seeded roles.
- Roles/permissions: 6 roles in `config/rbac.php`; registration needs seeded roles.
- Database: PostgreSQL-only config, `DB_URL` supported by Laravel URL parser and `DB_SSLMODE` supported by `PostgresConnector` (verified in vendor source and with a live `sslmode=require` connection).
- Known gaps for free hosting: no Docker/Render setup; Render's proxy was configured as `trustProxies(at: '*')` with all default headers; no persistent option for avatars on ephemeral disk; `NEXT_PUBLIC_API_URL` requires cross-origin calls which fail with third-party cookie restrictions; no proxy; `/health` exposed `environment`; no production env template; docs were aimed at a generic PHP host with a custom domain.

## 2. Change plan (decisions)

1. **Frontend deployment (Netlify)** — keep server runtime (App Router route handlers, server components); no static export. Refine root `netlify.toml` (base `frontend`, `npm run build`, publish `.next`, Node 22, `@netlify/plugin-nextjs`, security headers). Pin Node engine `>=20.9` in `package.json`.
2. **Same-origin proxy** — add Next.js route handlers for `/api/*`, `/sanctum/csrf-cookie`, `/storage/*` with a shared `lib/proxy.ts`; switch the browser API client to relative URLs and remove `NEXT_PUBLIC_API_URL` (not needed and easy to misconfigure). Server-only `DENTORA_API_ORIGIN`, fixed origin, allowlisted paths, header whitelists, independent Set-Cookie with `Domain` stripped, no-store, safe errors, all HTTP methods.
3. **Backend deployment (Render + Docker)** — `backend/Dockerfile` (PHP 8.3 Apache, `pdo_pgsql`/`pgsql`/`mbstring`/`zip`/`gd`/`opcache`/`bcmath`, composer `--no-dev --optimize-autoloader`, docroot `public`, php.ini upload limits, `package:discover`), `backend/.dockerignore`, `backend/docker/start.sh` (Apache port from `PORT`, runtime Laravel caches, `storage:link`, single file-locked migration with retries, idempotent RBAC seed, chown storage, foreground Apache), `render.yaml` Blueprint (free plan, Docker, health check `/api/v1/health`, env vars with `sync:false` for user-supplied values).
4. **Database (Neon)** — keep existing `pgsql` config; use individual `DB_*` with `DB_SSLMODE=require` (documented; `DB_URL` remains supported and mutually exclusive); use the direct (non-pooler) Neon endpoint; single migration process at container boot; no migrations added or changed.
5. **Sanctum/CSRF/CORS** — production session cookie defaults (`SESSION_SECURE_COOKIE` defaults to true when `APP_ENV=production`, `SESSION_DOMAIN` normalised empty→null), CORS strips `*` in production, trusted proxies read from `TRUSTED_PROXIES` and limited to `X-Forwarded-For` + `X-Forwarded-Proto` + `X-Forwarded-Port` (Render sets `*` because only its edge reaches the container), `URL::forceRootUrl(APP_URL)` in production for stable signed email links.
6. **Storage** — add `AVATAR_DISK` (`public` default, `s3` for S3-compatible), use it in `ProfileService` and `UserResource` via `Storage::disk()->url()`, public disk URL built from `FRONTEND_URL` so avatars travel through `/storage/*` proxy; document ephemeral-disk limitation and S3 env vars.
7. **Email** — keep verification and password reset, keep links via `FRONTEND_URL`, add `MAIL_SCHEME`, SMTP docs, explicit "log mailer sends nothing" limitation, link generation tested.
8. **Super Admin** — keep command manual/single-use, no credentials anywhere; document Render Shell (interactive and non-interactive), local-against-Neon no-shell method, RBAC prerequisite (auto-seeded at boot).
9. **Health** — remove `environment` from `/api/v1/health`; add frontend `/healthz` and `/healthz/proxy`; keep `/up`; document all; no anonymous sensitive data.
10. **Security hardening** — `.gitignore` production env patterns, upload limits via php.ini (4 MB / 6 MB), existing validation/CSRF/CORS/rate limits/security headers retained, HSTS added to Next headers and Netlify headers, error disclosure checked.
11. **Env examples** — rewrite `backend/.env.example` (local, annotated) and `frontend/.env.example` (local), add `backend/.env.production.example` (Render/Neon) and `frontend/.env.production.example` (Netlify), with legend required/optional/generated/provider-specific; package separately as an env ZIP.
12. **Docs** — update README, DEPLOYMENT, ENVIRONMENT, WINDOWS_SETUP, ARCHITECTURE, FOLDER_STRUCTURE, KNOWN_LIMITATIONS, TEST_RESULTS, API; add FREE_HOSTING (beginner Windows guide), SANCTUM_PROXY, SUPER_ADMIN, ROLLBACK, CHANGES_PHASE_01_1.
13. **Tests** — add `DeploymentConfigTest` (health shape/headers, avatar URL via frontend proxy, avatar disk selection, upload validation, verification link URL, Super Admin command single-use), add `frontend/e2e/proxy-tests.mjs` (`npm run test:proxy`), run existing suites (PHPUnit, Playwright 19-step E2E now through the proxy), plus clean `npm ci`, tsc, lint, build, composer validate, migrations/seed, config/route/view cache, production-mode config check, DB TLS test.

## 3. Files added / changed

### Added
| File | Purpose |
|---|---|
| `backend/Dockerfile` | PHP 8.3 Apache image for Render |
| `backend/.dockerignore` | Keeps secrets/build/runtime files out of the image |
| `backend/docker/start.sh` | Container entrypoint: Apache port, Laravel caches, migrations (single, locked), RBAC seed, security hardening |
| `backend/docker/php.ini` | Production PHP limits, `expose_php=Off`, OPcache |
| `backend/.env.production.example` | Render + Neon production template |
| `backend/tests/Feature/DeploymentConfigTest.php` | Deployment/auth-adjacent regression tests (6 tests) |
| `render.yaml` | Render Blueprint (Docker web service, free plan, health check, env vars) |
| `frontend/src/lib/proxy.ts` | Same-origin proxy implementation |
| `frontend/src/app/api/[...path]/route.ts` | `/api/*` proxy route handler (all methods) |
| `frontend/src/app/sanctum/csrf-cookie/route.ts` | CSRF cookie proxy |
| `frontend/src/app/storage/[...path]/route.ts` | `/storage/*` proxy |
| `frontend/src/app/healthz/route.ts` | Frontend liveness |
| `frontend/src/app/healthz/proxy/route.ts` | Proxy + API + DB health |
| `frontend/.env.production.example` | Netlify production template |
| `frontend/e2e/proxy-tests.mjs` | Proxy/Sanctum integration test suite (13 checks) |
| `docs/FREE_HOSTING.md` | Beginner Windows deployment guide (Netlify + Render + Neon) |
| `docs/SANCTUM_PROXY.md` | Proxy architecture, security behavior, evidence, pending verification |
| `docs/SUPER_ADMIN.md` | Super Admin setup (Shell / non-interactive / no-shell / local-Neon) |
| `docs/ROLLBACK.md` | Rollback and secret-rotation instructions |
| `docs/CHANGES_PHASE_01_1.md` | This plan and change log |

### Modified
| File | Change |
|---|---|
| `netlify.toml` | Node 22, telemetry off, Next.js plugin, build env, security headers |
| `render.yaml` (new) | see above |
| `frontend/src/lib/api.ts` | Relative same-origin URLs; removed `NEXT_PUBLIC_API_URL` usage |
| `frontend/next.config.ts` | Added HSTS header (kept existing headers) |
| `frontend/package.json` | `engines.node >=20.9`, `test:proxy` script |
| `frontend/package-lock.json` | Synced with package.json (`engines`) |
| `frontend/.env.example`, `frontend/.env.production.example` | New variables (`DENTORA_API_ORIGIN`, `NEXT_PUBLIC_SITE_URL`); removed `NEXT_PUBLIC_API_URL` |
| `frontend/.gitignore` | Keep `.env.production.example` tracked |
| `frontend/e2e/proxy-tests.mjs` | New suite |
| `backend/bootstrap/app.php` | Trusted proxies from `TRUSTED_PROXIES`, only FOR/PORT/PROTO headers |
| `backend/config/session.php` | Secure cookie defaults true in production; empty `SESSION_DOMAIN` → null |
| `backend/config/cors.php` | Removes `*` from allowed origins in production |
| `backend/config/filesystems.php` | `avatars_disk` config; public disk URL uses `FRONTEND_URL`; `AVATAR_VISIBILITY` for s3 |
| `backend/app/Services/ProfileService.php` | Avatar upload/delete uses configured avatar disk |
| `backend/app/Http/Resources/UserResource.php` | Avatar URL via `Storage::disk(avatar disk)->url()` |
| `backend/app/Http/Controllers/Api/V1/HealthController.php` | Removed `environment` from public health payload |
| `backend/app/Providers/AppServiceProvider.php` | `URL::forceRootUrl(APP_URL)` in production |
| `backend/.env.example` | Rewritten, annotated (local development; new `TRUSTED_PROXIES`, `AVATAR_DISK`, `DB_URL`, `DB_SSLMODE`, `AWS_ENDPOINT/URL`) |
| `.gitignore` | Ignores `.env.production` / `*.env.local` variants everywhere |
| `README.md`, `docs/DEPLOYMENT.md`, `docs/ENVIRONMENT.md`, `docs/WINDOWS_SETUP.md`, `docs/ARCHITECTURE.md`, `docs/FOLDER_STRUCTURE.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/TEST_RESULTS.md`, `docs/API.md` | Updated for the free-hosting architecture and Phase 01.1 results |

### Explicitly NOT changed
- Brand identity, monochrome palette, typography, logo and landing content.
- Kurdish Sorani, Arabic, English dictionaries, RTL/LTR switching and locale cookie.
- All Phase 01 routes, features, pages, role model (6 roles, mapping, permissions, guards), API envelope, endpoint paths.
- Database schema: the same **10 migrations**; no new tables, no changed columns.
- Frontend/backend separation; no secrets in frontend; no fake auth; no Phase 02 modules (Academy, Cases, AI, 3D anatomy, payments, mobile).
- Authentication model: Laravel Sanctum SPA cookie sessions with CSRF (not replaced with token auth).
- Existing security controls: rate limits, password hashing, RBAC, validation, audit logging, security headers.
