# DENTORA — Phase 03 (Clinical Education & Advanced Case Library)

**The Digital World of Dentistry** — a premium digital dentistry platform for Iraq and the
Kurdistan Region. Kurdish Sorani (default, RTL) · Arabic (RTL) · English (LTR).

**Phase 03 builds on Phase 01 + 01.1 + 02** (brand, auth, 6-role RBAC, trilingual foundation,
free-hosting deployment, dashboards, Academy, quizzes, community, administration,
notifications) and adds **Clinical Education & Advanced Case Library**: a public clinical
case library with search/filters/pagination, structured case detail with an image gallery
and privacy controls, a 12-step authoring wizard with draft save/resume and preview, a
role-scoped review/publication workflow with audit trail, case discussion with moderation,
bookmarks, and an extended admin panel (case management, specialty/category/tag management,
configured review scope, database-backed analytics and publication settings).
Phase 04 modules (AI, 3D anatomy, patient records, payments, subscriptions, bookings, DM) are
intentionally **not** implemented.

See `docs/PHASE_03_COMPLETION_REPORT.md` and the other `docs/PHASE_03_*.md` files for the
Phase 03 specification-by-specification report, architecture, schema, API, security, test
results, Windows setup, deployment and limitations.

## Tech stack (unchanged)

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript 5 (strict), Tailwind CSS 4 |
| Backend | Laravel 13 (PHP 8.3+), Laravel Sanctum SPA sessions, services + policies + Form Requests |
| Database | PostgreSQL (Neon free tier with TLS; PostgreSQL 16 locally) |
| Hosting | Netlify (frontend) + Render Docker (API) + Neon (DB), same-origin `/api/*` proxy |

## Phase 02 at a glance

| Module | Routes | Backend |
|---|---|---|
| A. Role dashboards | `/dashboard` | `GET /api/v1/dashboard` (panels gated by role/permission) |
| B. Profiles | `/dashboard/profile`, `/u/[username]` | `PATCH /api/v1/profile`, `GET /api/v1/profiles/{username}` |
| C. Academy | `/academy`, `/academy/courses`, `/academy/courses/[slug]`, `/academy/my`, `/academy/learn/[slug]`, `/academy/manage`, `/academy/manage/[id]` | `/api/v1/academy/*` |
| D. Quizzes | `/quizzes`, `/quizzes/[slug]`, `/quizzes/attempts/[id]`, `/quizzes/history`, `/quizzes/manage`, `/quizzes/manage/[id]` | `/api/v1/quizzes/*` |
| E. Community | `/community`, `/community/[id]` | `/api/v1/community/*`, `/api/v1/admin/moderation/*` |
| F. Administration | `/admin`, `/admin/users`, `/admin/verifications`, `/admin/moderation`, `/admin/roles`, `/admin/audit-logs` | `/api/v1/admin/*` |
| Notifications | `/dashboard/notifications` | `/api/v1/notifications/*` |

Highlights: database-only new migrations (5, reversible); backend-only quiz grading with no
answer leakage before submission; permission-protected lesson content and private lesson
resources; sanitised community content with rate limits and moderation audit trail; contact
privacy controls; no automatic verification badges; no payments.

## Phase 03 at a glance

| Module | Routes | Backend |
|---|---|---|
| A/B. Case library & structured detail | `/cases`, `/cases/browse`, `/cases/specialties`, `/cases/[id]` | `GET /api/v1/cases*`, image streaming |
| C. Media gallery & privacy | gallery viewer in detail/preview/review | private `CLINICAL_MEDIA_DISK`, GD re-encode + thumbnails |
| D. Authoring | `/dashboard/cases`, `/dashboard/cases/new`, `/dashboard/cases/[id]/edit`, `/dashboard/cases/[id]/preview` | `/api/v1/cases/manage/*` |
| E. Review & moderation | `/dashboard/review`, `/dashboard/review/[id]`, `/admin/cases/moderation` | `/api/v1/cases/review/*`, `/api/v1/cases/moderation/*` |
| F/G. Discussion & bookmarks | case page discussion, `/dashboard/saved-cases` | `/api/v1/cases/{case}/comments`, reports, bookmarks |
| H/I. Dashboard & admin | `/admin/cases`, specialties, tags, media, analytics, settings | `/api/v1/cases/admin/*` |

Clinical highlights: no self-review/self-publish enforced on the backend; instructor review
scope limited to their specialty or assigned cases; private media served only through an
authorised endpoint with metadata stripping; allowlist HTML sanitisation on write and output;
rate limits and audit logging on all moderation and review actions; configurable student
authoring and required sections; real database-backed statistics only.

Phase 03 tables (2 new reversible migrations): `platform_settings`, `clinical_specialties`,
`clinical_categories`, `clinical_tags`, `clinical_case_tag`, `clinical_cases`,
`clinical_case_steps`, `clinical_case_images`, `clinical_case_reviews`,
`clinical_case_reviewers`, `clinical_case_bookmarks`, `clinical_case_comments`,
`clinical_case_reports`, `clinical_case_view_events`.

## Repository layout

```
dentora/
├── frontend/          Next.js app (public + dashboard + admin), proxy, i18n ku/ar/en, e2e tests
├── backend/           Laravel API (/api/v1), Dockerfile, migrations, seeders, PHPUnit tests
├── docs/              API, database, architecture, features, tests, limitations, setup, deployment, rollback
├── netlify.toml       Netlify config (base = frontend)
├── render.yaml        Render Blueprint (Laravel Docker web service)
└── README.md
```

## Quick start (local, macOS/Linux)

```bash
# 1. PostgreSQL: create user `dentora` + database `dentora` (and `dentora_test` for tests)

# 2. Backend
cd backend
composer install
cp .env.example .env               # set DB_PASSWORD; key:generate fills APP_KEY
php artisan key:generate
php artisan migrate --seed         # 17 migrations + roles/permissions/categories/specialties
php artisan dentora:setup-super-admin
php artisan serve                   # http://localhost:8000

# 3. Frontend (second terminal)
cd frontend
npm ci
cp .env.example .env.local          # NEXT_PUBLIC_SITE_URL + DENTORA_API_ORIGIN=http://localhost:8000
npm run dev                         # http://localhost:3000
```

Windows beginners: **[docs/WINDOWS_SETUP.md](docs/WINDOWS_SETUP.md)** (includes a Phase 02 first-run
walkthrough). Free hosting: **[docs/FREE_HOSTING.md](docs/FREE_HOSTING.md)**.

## Testing (verified results)

```bash
# Backend (PostgreSQL test DB `dentora_test` from phpunit.xml)
cd backend && php artisan test                      # 86 tests, 747 assertions

# Frontend
cd frontend
npm run typecheck                                   # 0 errors
npm run lint                                        # 0 errors/warnings
npm run build                                       # 37 routes

# Integration / browser E2E (servers running: next start + artisan serve)
npm run test:proxy                                  # 13/13 through the same-origin proxy
npm run test:e2e                                    # 19/19 Phase 01/01.1 flows
npm run test:e2e:p02                                # 16/16 Phase 02 flows (fresh DB for admin setup)
```

Full executed/failed/not-run breakdown: **[docs/TEST_RESULTS.md](docs/TEST_RESULTS.md)**.

## Documentation

- [docs/API.md](docs/API.md) — REST API reference (all endpoints, grading rules, permissions)
- [docs/DATABASE.md](docs/DATABASE.md) — schema, Phase 02 migrations, relationships, safe deletes
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system, services, policies, storage, frontend routes
- [docs/FEATURES.md](docs/FEATURES.md) — implemented features (Phase 01 → 02)
- [docs/PHASE_02_COMPLETION_REPORT.md](docs/PHASE_02_COMPLETION_REPORT.md) — 9-point completion report
- [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) — what actually passed / failed / was not run
- [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) — limitations and manual verification items
- [docs/WINDOWS_SETUP.md](docs/WINDOWS_SETUP.md) — beginner Windows local setup (Phase 02 included)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Render/Netlify/Neon deployment + Phase 02 migration steps
- [docs/ROLLBACK.md](docs/ROLLBACK.md) — rollback and migration rollback procedures
- [docs/CHANGES_PHASE_02.md](docs/CHANGES_PHASE_02.md) — files added/modified
- [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) · [docs/FREE_HOSTING.md](docs/FREE_HOSTING.md) ·
  [docs/SANCTUM_PROXY.md](docs/SANCTUM_PROXY.md) · [docs/SUPER_ADMIN.md](docs/SUPER_ADMIN.md)

## Known limitations (short list)

No payments/subscriptions, no Phase 03 modules, in-app notifications only, external video links
only (no uploads), 4 MB upload cap for proxy compatibility, lesson resources on private local disk
by default (ephemeral on Render free tier), Docker build and live deployment not executed in the
sandbox. See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).
