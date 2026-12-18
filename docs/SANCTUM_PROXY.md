# Same-origin Sanctum proxy (no custom domain)

## Why

The Phase 01 frontend and API are deployed on different provider subdomains (`*.netlify.app` and `*.onrender.com`). Modern browsers block or partition third-party cookies, so Sanctum's cookie-based SPA sessions cannot be relied on cross-site. A custom domain is not available to make both same-site.

Instead of changing the authentication model, the Next.js server acts as a **same-origin proxy**: the browser only ever calls the Netlify origin, and the Next.js route handlers forward the authentication traffic to a fixed API origin. Sanctum remains the authentication system: HttpOnly session cookie, CSRF token, session regeneration, same Laravel behaviour.

```
Browser ──> https://site.netlify.app  (only origin the browser sees)
               │
               ├─ /api/*               → Next route handler → https://api.onrender.com/api/*
               ├─ /sanctum/csrf-cookie → Next route handler → https://api.onrender.com/sanctum/csrf-cookie
               ├─ /storage/*           → Next route handler → https://api.onrender.com/storage/*
               ├─ /healthz             → frontend health
               └─ /healthz/proxy       → proxy + API + DB health (no details)
```

## Files

| File | Purpose |
|---|---|
| `frontend/src/lib/proxy.ts` | Shared proxy implementation: fixed-origin validation, path allowlist, traversal rejection, header whitelists, independent Set-Cookie forwarding, no-store, safe errors |
| `frontend/src/app/api/[...path]/route.ts` | Handles `/api/*` for `GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS` |
| `frontend/src/app/sanctum/csrf-cookie/route.ts` | Handles the Sanctum CSRF cookie bootstrap |
| `frontend/src/app/storage/[...path]/route.ts` | Proxies public storage files (avatars) through the frontend origin |
| `frontend/src/app/healthz/route.ts` | Frontend liveness |
| `frontend/src/app/healthz/proxy/route.ts` | Proxy → API → DB health (reports `ok`/`unavailable` only) |
| `frontend/src/lib/api.ts` | Browser API client now uses **relative** URLs (`/api/v1/...`, `/sanctum/csrf-cookie`) — no `NEXT_PUBLIC_API_URL` |

## Security requirements and how they are met

| Requirement | Implementation |
|---|---|
| Fixed upstream origin, never client-controlled | `DENTORA_API_ORIGIN` is a server-only variable read in `getApiOrigin()`. It must be an origin only (no path/userinfo/query/hash), must be `https://`, and plain `http://` is accepted only for `localhost`/`127.0.0.1`/`::1` during local development. Requests cannot pass a destination URL. |
| No open proxy | Only three path prefixes are forwarded: `/api/`, `/sanctum/csrf-cookie`, `/storage/`. Anything else returns a 404 JSON envelope. Encoded separators, `.`/`..` segments, backslashes, double slashes and NUL bytes are rejected before joining with the fixed origin. |
| Methods | `GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS` are exported by the route handlers and preserved (exact request method is sent upstream). Other methods → 405. |
| Query strings | `url.search` is preserved verbatim on the upstream URL. |
| Bodies | Raw request body is read as an `ArrayBuffer` and forwarded unchanged, preserving JSON and multipart boundaries. Over 6 MB → 413 (avatars are capped at 2 MB). |
| Headers | Whitelist only: `accept`, `accept-language`, `authorization`, `content-type`, `cookie`, `origin`, `referer`, `user-agent`, `x-xsrf-token`, `x-requested-with`, `if-none-match`, `if-modified-since`, `range`. Hop-by-hop headers, `host`, `content-length`, `x-forwarded-*`/`forwarded` from the browser are never forwarded. |
| Cookies / Set-Cookie | Every `Set-Cookie` from upstream is forwarded **independently** (via `Headers.getSetCookie()`), with only the `Domain` attribute removed so it is stored for the Netlify host. `Path`, `SameSite`, `HttpOnly`, `Secure`, `Max-Age` and the encoded value are untouched. |
| Status codes | Upstream status is returned unchanged (200/201/204/401/403/404/419/422/429/503…); 204/304/HEAD send no body. |
| No caching of auth responses | Route handlers are `dynamic = "force-dynamic"`, `revalidate = 0`, `fetchCache = "force-no-store"`, upstream fetch uses `cache: "no-store"`, and `/api/*` + `/sanctum/*` responses always get `Cache-Control: no-store, private` (ETag/Last-Modified stripped). |
| Safe errors | Missing/invalid origin → `503 SERVICE_UNAVAILABLE`; upstream timeout/unreachable → `502 UPSTREAM_UNAVAILABLE`; both return a generic JSON envelope with no URL, hostname, stack trace or credential. |
| Client IP | Netlify's edge-set `x-nf-client-connection-ip` (validated as an IP) is forwarded as `X-Forwarded-For`, so Laravel's per-IP rate limits see the real visitor rather than the proxy. If absent, the right-most valid IP of the incoming `x-forwarded-for` is used; otherwise nothing is sent. |
| Response headers | Whitelist: `content-type`, `content-disposition`, `etag`, `last-modified`, `location`, `www-authenticate`, `x-ratelimit-limit/remaining/reset`, `retry-after`, `vary`, `content-range`, `accept-ranges`; `X-Content-Type-Options: nosniff` is always set. `Server`, `X-Powered-By` etc. are not forwarded. |

## Backend configuration that makes this work

Through the proxy the API sees the browser's `Origin` and `Referer` (both `https://site.netlify.app`) while connecting from the proxy server. Therefore:

| Backend variable | Value | Why |
|---|---|---|
| `SANCTUM_STATEFUL_DOMAINS` | `your-site.netlify.app` (host only) | Sanctum treats requests whose Origin/Referer is this host as first-party SPA requests and applies session + CSRF middleware. Without it, registration/login work as stateless requests and `/me` returns 401 afterwards. |
| `CORS_ALLOWED_ORIGINS` | `https://your-site.netlify.app` | Explicit allowlist (production strips `*` in `config/cors.php`). |
| `SESSION_DOMAIN` | *(unset/empty)* | Host-only cookie; the proxy strips any upstream `Domain`, so the browser stores `dentora-session` for the Netlify host. Laravel normalises an empty value to `null`. |
| `SESSION_SECURE_COOKIE` | `true` | The browser talks to Netlify over HTTPS. |
| `SESSION_HTTP_ONLY` | `true` | JS cannot read the session cookie (the JS-readable `XSRF-TOKEN` is the CSRF cookie). |
| `SESSION_SAME_SITE` | `lax` | Cookies are first-party on the Netlify origin. |
| `SESSION_DRIVER` | `database` | Sessions survive Render container restarts/deploys (Render disk is ephemeral). |
| `TRUSTED_PROXIES` | `*` on Render (or explicit CIDRs) | Trusts only `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Port` from Render's edge so `https` scheme and client IP are correct. `X-Forwarded-Host` is not trusted. |
| `APP_URL` | `https://api.onrender.com` | In production `URL::forceRootUrl(APP_URL)` keeps signed email-verification URLs stable (`/api/v1/auth/email/verify/{id}/{hash}?expires=…&signature=…`). The frontend link points at `FRONTEND_URL/verify-email?...`; the browser calls the **same-origin** `/api/v1/auth/email/verify/...` through the proxy, where Laravel validates the signature. |
| `FRONTEND_URL` | `https://your-site.netlify.app` | Verification/reset links and `avatarUrl` (`FRONTEND_URL/storage/avatars/...` → proxied `/storage/*`). |

CSRF flow through the proxy (tested): `GET /sanctum/csrf-cookie` → Laravel sets `XSRF-TOKEN` (JS-readable) and `dentora-session` (HttpOnly) → proxy forwards both Set-Cookie headers with `Domain` stripped → the frontend reads `XSRF-TOKEN` via `document.cookie` and sends `X-XSRF-TOKEN` on writes → proxy forwards the header → Laravel's `ValidateCsrfToken` decrypts and compares it with the session token. A request without the header receives the normal `419 CSRF_TOKEN_MISMATCH` JSON envelope.

## Verification performed (local, real stack)

- `frontend/e2e/proxy-tests.mjs` (`npm run test:proxy`) — 13/13 checks through the Next.js server proxy:
  health endpoints, two independent `Set-Cookie` headers without `Domain`, 419 without CSRF token, CSRF-cookie + registration (201), session persistence across repeated `/me` calls, PATCH with JSON body and query string, 403 for a student on admin API / 401 anonymous, 404 envelope, encoded traversal rejection, logout invalidation, login, wrong-credentials 422.
- `frontend/e2e/run.mjs` (`npm run test:e2e`) — the full **19/19** browser (Chrome/Playwright) suite now runs **through the proxy**: landing/i18n/RTL, sign-up, email verification link from the log mailer, profile save, avatar upload, session refresh, logout, wrong credentials, password reset, protected route, admin role guard, `dentora:setup-super-admin`, admin login/overview/users/roles/audit, dentist verification approval.
- Proxy error handling: an unreachable upstream returns a generic `502 UPSTREAM_UNAVAILABLE` envelope; a missing/invalid `DENTORA_API_ORIGIN` returns `503 SERVICE_UNAVAILABLE`; neither body contains the upstream URL.
- Production-style environments: `php artisan config:cache`, `route:cache`, `view:cache` succeed; `DB_SSLMODE=require` connects to PostgreSQL 16 with TLS.

## What is still pending external verification

- The actual Netlify runtime executing these route handlers (the local production build was tested with `next start`, not on Netlify's servers). On the first real deploy:
  1. Open `https://YOUR-SITE.netlify.app/healthz/proxy` — must be `ok`.
  2. Confirm `/sanctum/csrf-cookie` response in DevTools → Network shows **two** `Set-Cookie` headers and `/api/v1/me` returns 200 after sign-in and refresh.
  3. If Netlify merges multiple `Set-Cookie` headers into one (a runtime limitation), the session cookie may fail to store. The secure fallback is a Netlify Edge Function at the same paths (Web Fetch API, same header logic) or moving to a paid custom domain; the authentication design (Sanctum SPA sessions) is **not** replaced with tokens.
- Netlify may change the Next.js runtime's handling of `Set-Cookie` in future versions; re-run `npm run test:proxy` after any Netlify/Next upgrade.
