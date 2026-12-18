# DENTORA Web (Next.js)

Frontend for DENTORA Phase 01 + 01.1 — Next.js 16 (App Router), TypeScript, Tailwind CSS 4, trilingual ku/ar/en with RTL/LTR.

Quick start (local):

```bash
npm ci
cp .env.example .env.local     # NEXT_PUBLIC_SITE_URL + DENTORA_API_ORIGIN=http://localhost:8000
npm run dev
```

All browser API calls are relative same-origin (`/api/*`, `/sanctum/csrf-cookie`, `/storage/*`) and are forwarded by the Next.js server proxy (`src/lib/proxy.ts`) to the server-only `DENTORA_API_ORIGIN`. On Netlify set `NEXT_PUBLIC_SITE_URL` and `DENTORA_API_ORIGIN` (never a `NEXT_PUBLIC_` prefix for the origin). See `../docs/FREE_HOSTING.md` and `../docs/SANCTUM_PROXY.md`.

Scripts: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run start`, `npm run test:proxy`, `npm run test:e2e`.

Full documentation: `../docs/` and `../README.md`.
