# DENTORA Phase 01.1 — Free hosting deployment guide (beginner-friendly, Windows)

This guide takes the DENTORA project from a ZIP file to a **live, working** deployment on three free services:

| Part | Service | What it hosts | Free URL looks like |
|---|---|---|---|
| Frontend | Netlify | Next.js 16 app (pages + server-side API proxy) | `https://your-site-name.netlify.app` |
| Backend | Render | Laravel 13 API in Docker (Apache + PHP 8.3) | `https://dentora-api-xxxx.onrender.com` |
| Database | Neon | Managed PostgreSQL 16 (TLS) | `ep-xxxx.region.aws.neon.tech` |

No custom domain and no credit card are required. You will need about 45–60 minutes the first time.

> **Read this first (important):** free hosting is for development, an MVP and early validation. It is **not** suitable for sensitive patient records, clinical images or other regulated health data. Free services sleep, the Render disk is temporary, backups are limited and email delivery is not configured until you add SMTP. See [Known limitations](KNOWN_LIMITATIONS.md) and the [free-tier limits](#free-tier-limits-you-should-know) below.

## How the pieces fit together

```
Browser (Chrome / Edge)
   │
   ▼  HTTPS — one origin only: https://your-site.netlify.app
┌───────────────────────────── Netlify ─────────────────────────────┐
│  Next.js pages (landing, sign-in, dashboard, admin)               │
│  Server-side proxy: /api/*, /sanctum/csrf-cookie, /storage/*      │
│      │  forwards to a fixed server-only origin (DENTORA_API_ORIGIN)│
└──────┼────────────────────────────────────────────────────────────┘
       ▼  HTTPS
┌───────────────────────────── Render ──────────────────────────────┐
│  Laravel 13 + Apache in Docker · Sanctum cookie sessions           │
│  /api/v1/* · /up · /api/v1/health                                 │
└──────┬────────────────────────────────────────────────────────────┘
       ▼  PostgreSQL over TLS (DB_SSLMODE=require)
┌───────────────────────────── Neon ────────────────────────────────┐
│  PostgreSQL 16 database                                            │
└────────────────────────────────────────────────────────────────────┘
```

The browser never talks to Render directly. It calls `/api/...` on the Netlify site; the Next.js server proxy forwards the request to Render. That keeps Sanctum's session cookie **first-party**, so login works even in browsers that block third-party cookies — with no custom domain. Details: [SANCTUM_PROXY.md](SANCTUM_PROXY.md).

---

## Before you start — checklist

- [ ] A Windows 10/11 computer with a web browser (Chrome or Edge).
- [ ] The extracted project folder (e.g. `C:\projects\dentora`) containing `frontend\`, `backend\`, `docs\`, `render.yaml`, `netlify.toml`.
- [ ] A text editor (Notepad works; password managers are better for secrets).
- [ ] Optional but recommended for local commands: **GitHub Desktop** (https://desktop.github.com) and **Node.js 22 LTS** (https://nodejs.org). You only need Node.js if you want to build locally.
- [ ] Accounts (all free): GitHub, Netlify, Render, Neon. Use the same email; **never** put passwords or keys into the project files or Git.

---

## Step 1 — Create a GitHub account (or use your existing one)

1. Go to https://github.com and click **Sign up** if you do not have an account.
2. Verify your email address.
3. You will use GitHub as the bridge: Netlify and Render read the code from your GitHub repository and redeploy automatically when you push changes.

## Step 2 — Create a private repository

1. In GitHub click **+** (top right) → **New repository**.
2. Repository name: `dentora`.
3. Choose **Private**.
4. Do **not** tick "Add a README", ".gitignore" or a license (the project already has them).
5. Click **Create repository**. Keep the page open; you need its URL in the next step.

## Step 3 — Upload / push the project to GitHub

**Option A — GitHub Desktop (recommended for beginners)**

1. Install GitHub Desktop from https://desktop.github.com and sign in with your GitHub account.
2. Extract the supplied ZIP, e.g. to `C:\projects\dentora`. Check that `C:\projects\dentora\frontend` and `C:\projects\dentora\backend` exist.
3. In GitHub Desktop: **File → Add local repository…** → choose `C:\projects\dentora`.
4. It will say the folder is not a Git repository; click **create a repository** (leave "Git ignore" and "License" as None).
5. In the left box write a summary such as `DENTORA Phase 01.1`, click **Commit to main**, then **Publish repository**.
6. In the publish dialog tick **Keep this code private** and click **Publish repository**.

**Option B — command line (if you have Git for Windows)**

```powershell
cd C:\projects\dentora
git init
git add .
git commit -m "DENTORA Phase 01.1 free-hosting ready"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/dentora.git
git push -u origin main
```

When Git asks to sign in, use a GitHub Personal Access Token or Git Credential Manager (GitHub Desktop handles this automatically).

**Never commit `.env` files.** The repository's `.gitignore` already ignores them; only `*.env.example` templates are uploaded.

> Later, when you change code, commit in GitHub Desktop and click **Push origin** — Netlify and Render redeploy automatically.

## Step 4 — Create the Neon PostgreSQL database

1. Go to https://neon.com (Neon) and sign up (GitHub sign-in is quickest).
2. Create a project:
   - Name: `dentora`.
   - PostgreSQL version: default (16+).
   - Region: the one nearest your users, e.g. **AWS Europe (Frankfurt)** for Iraq.
3. On the project dashboard open **Connect** (or **Connection string**) and select the **direct** endpoint — the host that does **not** contain `-pooler`. Copy these five values:

   | What Neon shows | Where it goes on Render |
   |---|---|
   | Host, e.g. `ep-cool-name-123456.eu-central-1.aws.neon.tech` | `DB_HOST` |
   | Database, usually `neondb` | `DB_DATABASE` |
   | User, usually `neondb_owner` | `DB_USERNAME` |
   | Password (click Reveal / Copy) | `DB_PASSWORD` |
   | Port, usually `5432` | `DB_PORT` |

   A full Neon connection string looks like:
   `postgresql://neondb_owner:PASSWORD@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
4. Keep the password secret. You will paste it only into Render's Environment page.
5. We use `DB_SSLMODE=require` (TLS). **Do not use the `-pooler` host for Laravel** — it is a transaction pooler and is not needed for one Render instance. See [ENVIRONMENT.md](ENVIRONMENT.md) if you later need pooling.

> Neon's free plan has a storage/compute allowance and suspends the compute when idle. The first query after a pause takes a second or two. It may ask you to keep the project active on the dashboard — that is normal for the free tier.

## Step 5 — Create a Render account and deploy the Laravel API Blueprint

1. Go to https://render.com and sign up with GitHub (**Sign up → GitHub**).
2. First, generate an **APP_KEY** (a random 32-byte key for Laravel). On Windows PowerShell, run:

   ```powershell
   $bytes = New-Object byte[] 32
   [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
   "base64:" + [Convert]::ToBase64String($bytes)
   ```

   Copy the output (it starts with `base64:`). If you have PHP installed you can instead run `php artisan key:generate --show` inside `backend\`. Keep it in a password manager; never commit it.

3. In Render click **New +** → **Blueprint**.
4. Connect your GitHub account if asked and select the `dentora` repository. Render finds `render.yaml` at the repository root and shows a service named **dentora-api** (Free plan, Docker, region Frankfurt, health check `/api/v1/health`).
5. Render asks for the values marked `sync: false` (no safe default). Enter:

   | Key | Value |
   |---|---|
   | `APP_KEY` | the `base64:...` key you generated |
   | `APP_URL` | `https://placeholder.example` for now — you will replace it with the real Render URL in Step 7 |
   | `FRONTEND_URL` | `https://placeholder.example` for now — replaced in Step 7 |
   | `CORS_ALLOWED_ORIGINS` | `https://placeholder.example` for now — replaced in Step 7 |
   | `SANCTUM_STATEFUL_DOMAINS` | `placeholder.example` for now — replaced in Step 7 |
   | `DB_HOST` | Neon host from Step 4 (direct endpoint, no `-pooler`) |
   | `DB_DATABASE` | Neon database (usually `neondb`) |
   | `DB_USERNAME` | Neon user (usually `neondb_owner`) |
   | `DB_PASSWORD` | Neon password |

   The other variables (`APP_ENV=production`, `APP_DEBUG=false`, `DB_SSLMODE=require`, session/cookie settings, `TRUSTED_PROXIES=*`, `AVATAR_DISK=public`, `MAIL_MAILER=log`, …) are already filled in by the Blueprint.
6. Click **Apply** (or **Create Service**). Render builds the Docker image from `backend/Dockerfile` and starts the container. The first build takes several minutes.
7. When the build finishes, Render shows a URL like `https://dentora-api-xxxx.onrender.com`. **Copy it** (without any trailing slash). This is your API URL.
8. Open the service → **Logs**. You should see lines similar to:

   ```
   [dentora] preparing Laravel runtime caches
   [dentora] running database migrations
   [dentora] seeding RBAC roles and permissions
   [dentora] starting Apache on port 10000
   ```

   The container automatically runs `php artisan migrate --force` once at boot (file-locked so overlapping boots cannot migrate twice) and then seeds the RBAC roles/permissions idempotently (no users are created). Open `https://YOUR-API-URL/api/v1/health` in a browser; it should return JSON with `"status":"ok","database":"ok"`.

> If the first deploy fails because the database values were typed wrongly, fix them under **Environment** and Render redeploys. Nothing is lost.

## Step 6 — Deploy the frontend on Netlify

1. Go to https://netlify.com and sign up (GitHub sign-in is quickest).
2. Click **Add new site** → **Import an existing project** → **GitHub** → authorize Netlify → select `dentora`.
3. Netlify reads `netlify.toml` automatically. Confirm the build settings:
   - Branch: `main`
   - Base directory: `frontend`
   - Build command: `npm run build`
   - Publish directory: `.next`
   - Node.js is set to 22 by `netlify.toml`; the Next.js runtime plugin is declared there and Netlify installs it during the build.
4. **Before clicking Deploy**, open **Site configuration → General → Site details → Change site name** and pick a memorable name, e.g. `dentora-yourname`. Your site URL becomes `https://dentora-yourname.netlify.app`. (You can also change it after the first deploy and redeploy.)
5. Now add the environment variables: **Site configuration → Environment variables → Add a variable** (scope: production):

   | Key | Value |
   |---|---|
   | `NEXT_PUBLIC_SITE_URL` | `https://dentora-yourname.netlify.app` |
   | `DENTORA_API_ORIGIN` | `https://YOUR-API-URL.onrender.com` (the Render URL from Step 5, no trailing slash) |

   `DENTORA_API_ORIGIN` is **server-only**. Never rename it to `NEXT_PUBLIC_DENTORA_API_ORIGIN`; values starting with `NEXT_PUBLIC_` are copied into the browser code.
6. Click **Deploy site**. Netlify runs `npm ci` (via install) and `npm run build`, then publishes the site. This takes a few minutes.
7. When it is green, open `https://dentora-yourname.netlify.app/healthz` — you should see `{"status":"ok","service":"dentora-web"}`. Then open `/healthz/proxy` — it should say `{"status":"ok","service":"dentora-proxy","api":"ok"}` (this proves Netlify's server can reach Render and Render can reach Neon).

## Step 7 — Connect the frontend and backend (environment variables)

Now that both URLs exist, put the real values into Render.

1. Open Render → **dentora-api** → **Environment**.
2. Replace the placeholders with:

   | Key | Value |
   |---|---|
   | `APP_URL` | `https://YOUR-API-URL.onrender.com` (exact Render URL, https, no trailing slash) |
   | `FRONTEND_URL` | `https://dentora-yourname.netlify.app` |
   | `CORS_ALLOWED_ORIGINS` | `https://dentora-yourname.netlify.app` |
   | `SANCTUM_STATEFUL_DOMAINS` | `dentora-yourname.netlify.app` — **hostname only**, no `https://`, no trailing slash |

3. Click **Save changes**. Render redeploys automatically and rebuilds Laravel's cached configuration from the new environment values.
4. If you changed the Netlify site name after deploying, also update `NEXT_PUBLIC_SITE_URL` on Netlify and click **Deploys → Trigger deploy → Deploy site** (this value is baked in at build time).
5. Check the connection again: open `https://dentora-yourname.netlify.app/healthz/proxy` (should be `ok`) and `https://dentora-yourname.netlify.app/api/v1/health` (JSON with `database: ok`).

> **What these variables mean, in plain words:** `APP_URL` is the API's own address (used inside signed email links). `FRONTEND_URL` is where users open DENTORA (used in email links and avatar URLs). `CORS_ALLOWED_ORIGINS` is the list of websites allowed to call the API from a browser (never `*`). `SANCTUM_STATEFUL_DOMAINS` tells Laravel which frontend hostname may use cookie sessions — it must match the Netlify hostname exactly.

## Step 8 — Test registration and login in the browser

1. Open `https://dentora-yourname.netlify.app` in Chrome or Edge. The default language is Kurdish Sorani (right-to-left); use the language switcher for العربية or English.
2. Click **Sign up** (or **Create account**), choose Student, fill in the form, and submit. You should land on the dashboard with an "verify your email" banner. If the page shows a network error, check `/healthz/proxy` and the Render logs (see Troubleshooting).
3. **Refresh the page (F5).** You should stay signed in — this proves the session cookie survives a refresh through the proxy.
4. Open **Profile**, change your city, save, then refresh: the change persists. Upload a small avatar image (JPG/PNG/WebP, under 2 MB) — it appears immediately.
5. Sign out from the account menu; you return to the landing page. Sign in again with your email and password — you reach the dashboard.
6. **Email verification without SMTP:** until you configure SMTP (Step 10), Laravel uses the `log` mailer and sends nothing. The verification link is written to Render logs: open Render → dentora-api → **Logs**, find the line containing `verify-email?`, copy that URL and open it in your browser. The account becomes verified.
7. **Password reset without SMTP:** same idea — click "Forgot password", then read the `reset-password?` link from Render logs and open it.
8. Visit `/admin` as a normal student — you should see the "Administrator access required" screen (authorization works).

## Step 9 — Initialize the first Super Admin

The first Super Admin is **never** seeded or hardcoded. It is created once by the Artisan command `dentora:setup-super-admin`. Full details and alternatives: [SUPER_ADMIN.md](SUPER_ADMIN.md).

**Method A — Render Shell (interactive, easiest if available):**

1. Render → **dentora-api** → **Shell** tab.
2. Run:

   ```bash
   php artisan dentora:setup-super-admin --name="Your Full Name" --email="you@example.com"
   ```

3. Type a strong password when prompted (minimum 12 characters, upper and lower case, a number and a symbol) and confirm it.
4. You should see `Super Admin created: you@example.com`. The command refuses to run a second time.
5. Sign in on the Netlify site with that email and password, then open `/admin`.

**Method B — non-interactive Render Shell (password not typed interactively):**

```bash
DENTORA_SETUP_PASSWORD='Your-Strong-Passw0rd!' php artisan dentora:setup-super-admin --name="Your Full Name" --email="you@example.com"
```

The variable exists only for that one command; do not add it to the Render Environment page and do not leave it in your shell history on a shared machine.

**Method C — if Render Shell is unavailable on your plan:** run the command from your Windows PC against the same Neon database. You need PHP 8.3 + Composer locally (see [WINDOWS_SETUP.md](WINDOWS_SETUP.md)):

1. In `C:\projects\dentora\backend`, run `composer install`.
2. Copy `.env.example` to `.env`; set `APP_ENV=local`, `APP_DEBUG=false`, a freshly generated `APP_KEY` (`php artisan key:generate`), and the **Neon** `DB_HOST` (direct), `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE=require`.
3. Run:
   ```powershell
   php artisan dentora:setup-super-admin --name="Your Full Name" --email="you@example.com"
   ```
4. Delete the local `.env` afterwards (or remove the Neon password from it). The account is stored in Neon and works immediately on the deployed site; no redeploy is needed.

## Step 10 — Configure real email delivery later (SMTP)

Until you configure SMTP, `MAIL_MAILER=log` writes verification and password-reset emails to logs and **sends nothing**. Never tell users mail was sent until this step is done.

1. Choose an email provider (free tiers exist at Brevo, Resend, Mailgun, SendGrid; or your own mailbox provider). Create an SMTP username/password/key and verify your sender address or domain (SPF/DKIM) with the provider.
2. Render → **dentora-api** → **Environment** → set/update:

   | Key | Value |
   |---|---|
   | `MAIL_MAILER` | `smtp` |
   | `MAIL_SCHEME` | leave empty (or `smtp`) |
   | `MAIL_HOST` | provider SMTP host, e.g. `smtp-relay.brevo.com` |
   | `MAIL_PORT` | `587` (STARTTLS) or `465` (TLS) |
   | `MAIL_USERNAME` | provider username |
   | `MAIL_PASSWORD` | provider password/API key — keep secret |
   | `MAIL_FROM_ADDRESS` | the sender address approved by your provider |
   | `MAIL_FROM_NAME` | `DENTORA` |

   Render blocks outbound port 25; use 587 or 465. Save: Render redeploys.
3. Test with **Forgot password** on the live site and confirm the email arrives (check spam). Then test email verification with a new account.
4. To go back to the safe fallback, set `MAIL_MAILER=log` again.

## Step 11 — Optional: persistent avatars with S3-compatible storage

Render's free filesystem is **ephemeral**: avatar files stored on the `public` disk are lost on every deploy, restart or sleep-wake. The avatar feature works, but photos disappear. For persistence use an S3-compatible bucket (Cloudflare R2 free tier, Backblaze B2, Supabase Storage S3, MinIO, or AWS S3):

1. Create a bucket and an access key + secret. Make the bucket publicly readable (or use its public URL/domain). For Cloudflare R2, enable public access and copy the `pub-xxxx.r2.dev` URL.
2. On Render add/update:
   - `AVATAR_DISK=s3`
   - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
   - `AWS_DEFAULT_REGION` (e.g. `auto` for R2, `us-east-1` for AWS)
   - `AWS_BUCKET`
   - `AWS_ENDPOINT` (for R2/B2/MinIO; leave empty for AWS S3)
   - `AWS_URL` (public base URL of the bucket, used to build avatar links)
   - `AWS_USE_PATH_STYLE_ENDPOINT=true` for R2/B2/MinIO; `false` for AWS S3
3. Save (Render redeploys) and upload an avatar. It should survive a redeploy.

Cover image of the storage: avatars are validated as JPEG/PNG/WebP up to 2 MB; the frontend sends them through the same-origin `/api/*` proxy. Credentials stay on Render only — never in Netlify variables.

## Step 12 — Free-tier limits you should know

| Area | Free-tier reality | What to do |
|---|---|---|
| **Render cold starts** | A free web service sleeps after ~15 minutes without traffic. The next request waits ~30–60 s while it wakes; the first request may show a 502/503 from the proxy. | Wait and refresh; or open the site before a demo. Upgrade to a paid instance to avoid sleeping. |
| **Render ephemeral disk** | Files written inside the container (including `storage/app/public` avatars, logs, sessions if file-driven) disappear on every deploy/restart. Sessions and cache use PostgreSQL, so logins survive. | Use S3 storage for avatars; do not store anything important on disk. |
| **Render container & build** | Free build minutes / bandwidth limits; builds can take several minutes; one free web service per workspace. | Don't rebuild for tiny changes; keep dependencies as they are. |
| **Neon free database** | Limited storage and compute hours; compute suspends when idle; limited history/restore window (hours, not days). No paid-grade backups. | Periodically export a dump (`pg_dump`), keep a Neon branch before big changes, and do not treat it as a backup. |
| **Netlify free** | 300 build minutes/month, 100 GB bandwidth/month; serverless function invocation limits; builds run on every push. | Fine for MVP testing; avoid huge media through functions; avatars go through the proxy on `/api/*` and `/storage/*`. |
| **Email** | No mailbox is included anywhere. `MAIL_MAILER=log` delivers nothing; free SMTP providers have daily send caps and require verified sender/domain. | Configure SMTP when needed; test password reset; expect caps. |
| **Sleep/suspension** | Providers can sleep or suspend free services after inactivity or policy violations. | Do not promise uptime; keep the repository so you can redeploy anywhere. |
| **No custom domain** | URLs are the provider subdomains. If a provider renames/recycles one, update env vars. | Document URLs; avoid printing QR codes on paper until on a paid domain. |
| **Backups** | None guaranteed. Free database restore window is short; Netlify/Render do not back up your data. | Manual `pg_dump` regularly; keep this ZIP and your repo tags. |
| **Production readiness** | Free tier = development / MVP / early validation only. No SLA, no dedicated resources, no compliance controls. | **Do not store sensitive patient records or clinical images.** Migrate to paid hosting before real clinical data (see [DEPLOYMENT.md](DEPLOYMENT.md)). |

## Step 13 — Troubleshooting common deployment errors

| Symptom | Likely cause | Fix |
|---|---|---|
| Netlify build fails: "base directory not found" / wrong folder | Site created from the wrong repo/folder or `netlify.toml` edited | Confirm repository root `netlify.toml` exists; clear the override in **Site configuration → Build & deploy → Build settings** so it uses `base = "frontend"`, command `npm run build`, publish `.next`. |
| Netlify build fails on Node version | `NODE_VERSION` not read | Ensure `netlify.toml` has `NODE_VERSION = "22"` and trigger a fresh deploy with cache cleared (**Deploys → Trigger deploy → Clear cache and deploy site**). |
| Site loads, but sign-up says "Network request failed" | `DENTORA_API_ORIGIN` missing/empty on Netlify, or values start with `NEXT_PUBLIC_`, or Render is awake but URL wrong | Check Netlify env var; must be `https://YOUR-API.onrender.com` with no trailing slash, **not** `NEXT_PUBLIC_...`. Visit `/healthz/proxy`. |
| `/healthz/proxy` says `api: not_configured` | `DENTORA_API_ORIGIN` missing or invalid (not https, has path/credentials) | Fix the Netlify variable, redeploy site. |
| `/healthz/proxy` says `api: unavailable` | Render service asleep/crashed/building, or `APP_KEY` missing on Render | Open Render logs; wait for a cold start and retry; ensure `APP_KEY` is set; open `https://YOUR-API.onrender.com/api/v1/health`. |
| Render deploy stops with `APP_KEY is not set` | Missing `APP_KEY` env var | Add the generated `base64:...` key in Render → Environment. |
| Render deploy fails at migrations / health check | Wrong Neon values, wrong port, `-pooler` host used, or Neon suspended | Compare `DB_HOST`/`DB_DATABASE`/`DB_USERNAME`/`DB_PASSWORD` with Neon; remove `-pooler` from host; keep `DB_SSLMODE=require`; retry deploy. |
| API returns 500 after deploy | `APP_DEBUG=false` hides details by design | Read Render **Logs** (Laravel logs go there via `LOG_CHANNEL=stderr`). |
| Login returns **419 CSRF token mismatch** | `SANCTUM_STATEFUL_DOMAINS` does not match the Netlify hostname, or `CORS_ALLOWED_ORIGINS` is wrong, or you opened the site via a different hostname | `SANCTUM_STATEFUL_DOMAINS=dentora-yourname.netlify.app` (no scheme/slash); `CORS_ALLOWED_ORIGINS=https://dentora-yourname.netlify.app`; `FRONTEND_URL` the same; save so Render redeploys; make sure you open the exact Netlify URL. |
| Login says success but refresh logs you out | Cookies not stored: `DENTORA_API_ORIGIN` wrong/empty, or proxy not used (you opened the API URL directly), or browser blocking cookies | Check `/healthz/proxy`; open only the Netlify URL; allow cookies; ensure the proxy forwards cookies (the code strips `Domain` and keeps `Secure`/`HttpOnly`). |
| Redirected to `https://placeholder.example` after registration / email link wrong | Placeholder values from Step 5 still in `FRONTEND_URL`/`APP_URL` | Replace with the real URLs (Step 7) and save on Render. |
| Avatar disappears after a redeploy | Ephemeral Render disk | Expected with `AVATAR_DISK=public`; configure S3 (Step 11) or document the limitation. |
| Avatar upload 422 | File too large (>2 MB) or wrong type | Use JPG/PNG/WebP under 2 MB. The proxy also rejects bodies over 6 MB. |
| Avatar image broken (404) | `/storage/*` proxy or `storage:link` failed | Open `https://YOUR-API.onrender.com/storage/...` directly; check Render logs for symlink errors; ensure `FRONTEND_URL` is the Netlify URL so `avatarUrl` points through the proxy. |
| Emails never arrive | `MAIL_MAILER=log` fallback | That is expected. Read the link in Render logs, or configure SMTP (Step 10). |
| Super Admin command says "A Super Admin already exists" | It only provisions the **first** one | Sign in as that admin, or manage roles in `/admin`; the command intentionally refuses a second run. |
| Render Blueprint asks for a value you do not know | `sync: false` variables need values after both URLs exist | Enter placeholders for URL variables, finish, then update in Environment (Step 7). |
| "Too many requests" (429) while testing | Existing rate limits (login 5/min, register 10/min, password reset 3/min) | Wait a minute; this is intended protection. |

## Step 14 — Updating and rolling back later

- **Update code:** edit locally → commit and push in GitHub Desktop → Render rebuilds + migrates, Netlify rebuilds automatically.
- **Environment changes:** Render and Netlify apply them on the next deploy (Render redeploys automatically when you save env vars).
- **Rollback:** see [ROLLBACK.md](ROLLBACK.md) — Netlify instant rollback to an older deploy, Render rollback/older commit, Neon restore/branch, migration rollback caveats, and secret rotation.

## Quick verification checklist after deployment

- [ ] `https://YOUR-SITE.netlify.app/healthz` → `{"status":"ok"}`
- [ ] `https://YOUR-SITE.netlify.app/healthz/proxy` → `{"api":"ok"}`
- [ ] `https://YOUR-SITE.netlify.app/api/v1/health` → `status: ok`, `database: ok` (no environment info exposed)
- [ ] `https://YOUR-API.onrender.com/up` → 200
- [ ] Sign up → dashboard; refresh stays signed in; sign out → sign in again
- [ ] Profile update persists; avatar uploads and displays
- [ ] Forgot password link works (via Render logs until SMTP is configured)
- [ ] Student sees "Administrator access required" on `/admin`
- [ ] Super Admin can sign in and open `/admin` (users, roles, audit logs)
- [ ] Browser devtools → Application → Cookies: `dentora-session` is `HttpOnly`, `Secure`, `SameSite=Lax`, and its domain is the **Netlify** host (not `onrender.com`)

## Free-tier limitations summary

Free hosting here is intentionally for development, MVP testing and early validation. Expect cold starts of ~30–60 seconds on Render, temporary file storage, limited database compute/storage and a short restore window on Neon, capped build minutes on Netlify, no email delivery without an external SMTP provider, no backups and no compliance controls. **Do not use this setup for sensitive patient records or clinical images.** Move to paid hosting with proper backups, monitoring, logging and a security review before handling real clinical data.
