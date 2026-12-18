# Environment variables reference

Never commit real `.env` files, keys, passwords or tokens. Templates shipped in the project (also packaged separately as `DENTORA_Phase_01_1_environment_examples.zip`):

| File | Use |
|---|---|
| `backend/.env.example` | Local development defaults (`APP_ENV=local`, log mailer, local PostgreSQL) — copy to `backend/.env` |
| `backend/.env.production.example` | Render (Docker) + Neon production values — enter in Render → Environment |
| `frontend/.env.example` | Local development — copy to `frontend/.env.local` |
| `frontend/.env.production.example` | Netlify production values — enter in Netlify → Environment variables |

Legend: **[required]** must be set; **[optional]** has a safe default; **[generated]** must be generated; **[provider-specific]** value comes from a hosting/provider dashboard.

## Backend — Laravel API

### Application and URLs

| Variable | Local example | Production (Render) | Status | Notes |
|---|---|---|---|---|
| `APP_NAME` | `DENTORA` | `DENTORA` | optional | Also derives the default session cookie name `dentora-session`. |
| `APP_ENV` | `local` | `production` | **required** | `production` enables secure-cookie default and forces URL root to `APP_URL`. |
| `APP_DEBUG` | `true` (local only) | `false` | **required** | Must be `false` in production — never enable on a deployed site. |
| `APP_KEY` | generated | generated | **generated** | `php artisan key:generate --show` (32 bytes, `base64:...`). Never commit; changing it invalidates sessions/encrypted cookies. |
| `APP_URL` | `http://localhost:8000` | `https://YOUR-API.onrender.com` | **required** | Public API origin, https, no trailing slash. Used for signed verification URL generation in production. |
| `APP_VERSION` | `1.0.0-phase02` | `1.0.0-phase02` | optional | Reported by `/api/v1/health`. Default in `config/app.php` is `1.0.0-phase02`. |
| `FRONTEND_URL` | `http://localhost:3000` | `https://YOUR-SITE.netlify.app` | **required** | Public frontend origin used in verification/reset links and avatar URLs (`/storage/...`). |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | `https://YOUR-SITE.netlify.app` | **required** | Comma-separated origin allowlist. Wildcard `*` is stripped in production. |
| `SANCTUM_STATEFUL_DOMAINS` | `localhost:3000,127.0.0.1:3000` | `YOUR-SITE.netlify.app` | **required** | Host[:port] only, no scheme, no path. Must match the Netlify hostname seen in the browser's `Origin`/`Referer`. |
| `TRUSTED_PROXIES` | *(empty)* | `*` | provider-specific | Comma-separated proxy IPs/CIDRs. On Render `*` trusts Render's edge (only path to the container) for `X-Forwarded-For/Proto/Port` only. Never trust forwarded headers if the app is directly reachable. |
| `APP_LOCALE` / `APP_FALLBACK_LOCALE` | `en` | `en` | optional | Framework locale. |
| `APP_FAKER_LOCALE` | `en_US` | `en_US` | optional | Factory locale (dev). |
| `BCRYPT_ROUNDS` | `12` | `12` | optional | Password hashing cost. |
| `APP_MAINTENANCE_DRIVER` | `file` | `file` | optional | Maintenance mode driver. |
| `APP_PREVIOUS_KEYS` | *(empty)* | *(empty)* | optional | Key rotation support. |

### Logging

| Variable | Local | Production | Status | Notes |
|---|---|---|---|---|
| `LOG_CHANNEL` | `stack` | `stderr` | optional | Render collects stdout/stderr; `stderr` is the built-in channel. |
| `LOG_STACK` | `single` | — | optional | Only used when `LOG_CHANNEL=stack`. |
| `LOG_LEVEL` | `debug` | `warning` | optional | Production: `warning` or `error`. |
| `LOG_DEPRECATIONS_CHANNEL` | `null` | `null` | optional | |

### Database — PostgreSQL / Neon

The Laravel config (`config/database.php`) supports **either** individual `DB_*` values **or** a single `DB_URL`. Do not mix them: if `DB_URL` is set it overrides the connection parts.

| Variable | Production (Neon) | Status | Notes |
|---|---|---|---|
| `DB_CONNECTION` | `pgsql` | **required** | PostgreSQL driver. |
| `DB_HOST` | `ep-xxxxx.region.aws.neon.tech` | **required** (with `DB_*`) | Neon **direct** endpoint — not the `-pooler` host. |
| `DB_PORT` | `5432` | **required** (with `DB_*`) | |
| `DB_DATABASE` | `neondb` | **required** (with `DB_*`) | |
| `DB_USERNAME` | `neondb_owner` | **required** (with `DB_*`) | |
| `DB_PASSWORD` | *(secret)* | **required** (with `DB_*`) | Never in frontend or Git. |
| `DB_SSLMODE` | `require` | optional (default `prefer`) | **Required for Neon TLS.** Passed to the pgsql DSN (`sslmode=require`). |
| `DB_URL` | *(empty)* | optional | Alternative to `DB_HOST`/`PORT`/`DATABASE`/`USERNAME`/`PASSWORD`; e.g. `postgresql://user:pass@host/neondb?sslmode=require`. |
| `DB_CHARSET` | `utf8` | optional | |
| `DB_FOREIGN_KEYS` | `true` | optional | SQLite only. |

Pooling: the single free Render instance does not need Neon's connection pooler. If you later use the pooled endpoint (`-pooler`), note it runs PgBouncer in transaction mode; prefer the direct endpoint for migrations.

### Sessions, cache, queue, filesystem

| Variable | Local | Production | Status | Notes |
|---|---|---|---|---|
| `SESSION_DRIVER` | `database` | `database` | **required** | Database sessions survive Render restarts/deploys. |
| `SESSION_LIFETIME` | `120` | `120` | optional | Idle timeout in minutes. |
| `SESSION_ENCRYPT` | `false` | `false` | optional | |
| `SESSION_PATH` | `/` | `/` | optional | |
| `SESSION_DOMAIN` | *(empty)* | *(empty / unset)* | optional | **Leave unset with the same-origin proxy.** Empty is normalised to `null` (host-only cookie stored for the Netlify host). |
| `SESSION_SECURE_COOKIE` | `false` | `true` | **required** | HTTPS-only cookie. Defaults to `true` when `APP_ENV=production`. |
| `SESSION_HTTP_ONLY` | `true` | `true` | optional | JS cannot read the session cookie. |
| `SESSION_SAME_SITE` | `lax` | `lax` | optional | First-party through the proxy. |
| `SESSION_PARTITIONED_COOKIE` | `false` | `false` | optional | |
| `CACHE_STORE` | `database` | `database` | optional | Backs rate limiting and cache. |
| `CACHE_PREFIX` | `dentora` | `dentora` | optional | |
| `QUEUE_CONNECTION` | `database` | `database` | optional | Phase 01 API is synchronous; prepared for later phases. |
| `BROADCAST_CONNECTION` | `log` | `log` | optional | |
| `FILESYSTEM_DISK` | `local` | `public` | optional | Default disk; avatars use `AVATAR_DISK`. |
| `AVATAR_DISK` | `public` | `public` or `s3` | **required** | `public` = local storage (ephemeral on Render; served through frontend `/storage/*` proxy). `s3` = S3-compatible object storage. |
| `AVATAR_VISIBILITY` | `public` | `public` | optional | Visibility for uploaded S3 objects (R2 ignores ACLs; make the bucket public instead). |

### Mail — SMTP

| Variable | Production | Status | Notes |
|---|---|---|---|
| `MAIL_MAILER` | `log` (fallback) / `smtp` | **required** | `log` writes messages to logs and **sends nothing**. Switch to `smtp` when credentials are ready. |
| `MAIL_SCHEME` | *(empty)* or `smtp` | optional | Transport scheme. |
| `MAIL_HOST` | provider SMTP host | **required for smtp** | |
| `MAIL_PORT` | `587` (STARTTLS) or `465` | **required for smtp** | Render blocks port 25. |
| `MAIL_USERNAME` | provider user / key id | **required for smtp** | |
| `MAIL_PASSWORD` | *(secret)* | **required for smtp** | Never in frontend or Git. |
| `MAIL_FROM_ADDRESS` | verified sender address | **required** | Default `no-reply@dentora.example` is not deliverable — replace when using SMTP. |
| `MAIL_FROM_NAME` | `DENTORA` | optional | |
| `MAIL_EHLO_DOMAIN` | *(empty)* | optional | Defaults to the host of `APP_URL`. |
| `MAIL_LOG_CHANNEL` | *(empty)* | optional | Only for the log mailer. |

### Phase 02 media & lesson resources

| Variable | Example | Status | Notes |
|---|---|---|---|
| `AVATAR_DISK` | `public` (local) or `s3` | optional | Controls **all public media**: avatars, course thumbnails, lesson images and community post images. `public` is served through the frontend `/storage/*` proxy; `s3` uses the `AWS_*` values below. Ephemeral on Render's free tier when set to `public`. |
| `RESOURCES_DISK` | `local` | optional | Disk for downloadable lesson resources (default `local` = private `storage/app/private`, streamed only through an authorised API route). Added in Phase 02; leave as `local` unless you extend storage drivers. |

### S3-compatible object storage (when `AVATAR_DISK=s3`)

| Variable | Example | Status | Notes |
|---|---|---|---|
| `AWS_ACCESS_KEY_ID` | *(secret)* | provider-specific | Server-side only. |
| `AWS_SECRET_ACCESS_KEY` | *(secret)* | provider-specific | Server-side only. |
| `AWS_DEFAULT_REGION` | `us-east-1` / `auto` | provider-specific | `auto` for Cloudflare R2. |
| `AWS_BUCKET` | `dentora-avatars` | provider-specific | |
| `AWS_ENDPOINT` | `https://<account>.r2.cloudflarestorage.com` | provider-specific | R2/B2/MinIO; leave empty for AWS S3. |
| `AWS_URL` | `https://pub-xxxx.r2.dev` | provider-specific | Public base URL used to build avatar URLs. |
| `AWS_USE_PATH_STYLE_ENDPOINT` | `true` | provider-specific | `true` for R2/B2/MinIO; `false` for AWS S3. |

### Command-only variable

`DENTORA_SETUP_PASSWORD` — optional, used only for non-interactive `php artisan dentora:setup-super-admin`. Pass it inline for that one command (`DENTORA_SETUP_PASSWORD='…' php artisan …`); never store it in `.env`, Render's Environment page or Git. See [SUPER_ADMIN.md](SUPER_ADMIN.md).

### Not used / removed

- `NEXT_PUBLIC_API_URL` (frontend) — removed in Phase 01.1; the browser uses relative same-origin paths through the Next.js proxy.
- `VITE_APP_NAME` — leftover Laravel template value; harmless but unused.

## Frontend — Next.js

| Variable | Local `.env.local` | Netlify production | Status | Notes |
|---|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | `https://YOUR-SITE.netlify.app` | **required** | Public site URL for metadata/canonical links. Inlined at build time — changes need a redeploy. |
| `DENTORA_API_ORIGIN` | `http://localhost:8000` | `https://YOUR-API.onrender.com` | **required** | **Server-only.** Fixed upstream origin for the Next.js proxy (`/api/*`, `/sanctum/csrf-cookie`, `/storage/*`). Must be https in production, origin only (no path/userinfo). **Never** use a `NEXT_PUBLIC_` prefix — that would expose it to the browser and re-create the cross-site cookie problem. |

No backend secret, API key or database credential ever goes into the frontend environment or any `NEXT_PUBLIC_*` variable. Node version is pinned in `netlify.toml` (`NODE_VERSION=22`); `package.json` declares `engines.node >= 20.9`.

## Test-only configuration

`backend/phpunit.xml` sets testing values (PostgreSQL `dentora_test`, array cache/session/mail, `FRONTEND_URL=http://localhost:3000`, `SANCTUM_STATEFUL_DOMAINS=localhost:3000,127.0.0.1:3000`). Create the test DB once:

```sql
CREATE DATABASE dentora_test OWNER dentora;
```

E2E / proxy test scripts use optional variables: `E2E_BASE_URL`, `CHROME_PATH`, `E2E_API_LOG`, `E2E_SHOTS`, `PROXY_BASE_URL`.
