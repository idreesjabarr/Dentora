# DENTORA — Phase 03 Test Results

All results below were produced by running the commands in this sandbox on 2026-12-18
against a real PostgreSQL database (`dn` local `dentora` + `dentora_test`) and real
Chrome through the same-origin Next.js proxy.

## Backend — PHPUnit (Laravel 13, PostgreSQL)
Command: `./vendor/bin/phpunit --no-coverage` (from `backend/`)

**Result: PASSED — 131/131 tests, 1208 assertions, 0 failures, 0 errors.**
- Pre-existing Phase 01/01.1/02 suites: 86/86 still passing (regression).
- New Phase 03 suites: 45 tests, 461 assertions:
  - `Feature/Clinical/CaseLibraryTest` — publication visibility, search (title, diagnosis,
    keyword, author, specialty), filters (specialty, category, difficulty, language, tag,
    status), pagination, featured/popular/recent with real data, detail visibility and
    structure, view tracking + deduplication, bookmarks list/filter/remove, recently viewed.
  - `CaseAuthoringTest` — student blocked unless enabled, dentist/instructor creation,
    draft save/resume, update sanitisation + mass-assignment protection, ownership (IDOR),
    edit lock after submission, revision reopen, submission validation (consent, required
    sections, specialty-specific requirements), submit/resubmit, steps CRUD + ordering,
    image upload/metadata/ordering/removal, archive/restore, my-submissions list & stats.
  - `CaseWorkflowTest` — instructor specialty scoping and assigned reviewers, admin
    assignment, full start → revision → resubmit → approve → publish flow with audit trail
    and notifications, rejection reason validation, self-review/self-publish blocked for
    instructors and super admins, publish permission/status checks, internal notes hidden
    from authors, queue filters and scoped stats, code archives, privacy declaration shown
    to reviewers.
  - `CaseMediaAndSecurityTest` — guest access to published images vs private drafts,
    cross-case image access blocked, disguised PHP payload / non-image / SVG / oversized
    upload rejection, re-encoding + random filenames + thumbnail bounds, admin media
    removal deletes files and blocks serving, students/dentists blocked from admin endpoints,
    comment rate limit (429 on 21st request), XSS sanitisation, privilege escalation attempts.
  - `CaseDiscussionTest` — comments/replies flattening/edit/delete ownership, cross-case
    reply rejection, drafts not commentable, reports and duplicate/own-content protection,
    moderation hide/restore/remove with action log and author notification, report handling.
  - `CaseAdminTest` — specialty CRUD/activation/ordering/safe delete, category/tag CRUD with
    duplicate prevention, tag delete detaches, settings toggle for student authoring,
    admin case filters/feature/analytics with real numbers, reviewers list, dashboard
    clinical panels and admin overview integration.

## Frontend
| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | PASS — 0 errors |
| ESLint | `npx eslint` | PASS — 0 errors (10 `<img>` performance warnings for auth-protected/API images) |
| Production build | `npm run build` | PASS — 56 routes (18 new Phase 03 pages) |

## Browser E2E (Playwright + headless Chrome through the Next.js proxy)
| Suite | Command | Result |
|---|---|---|
| Phase 03 new suite | `node e2e/phase03.mjs` | **11/11 passed** |
| Phase 01/01.1 legacy suite | `node e2e/run.mjs` | **19/19 passed** (regression) |
| Phase 02 suite | `node e2e/phase02.mjs` | **16/16 passed** (regression) |
| Proxy / Sanctum / CSRF | `node e2e/proxy-tests.mjs` | **13/13 passed** (regression) |

Phase 03 E2E covers (in the browser, against the real API):
- dentist registration and clinical navigation; creating a case through all 12 wizard
  steps (rich text, procedure step, real JPEG upload with step/caption/stage, references,
  consent, final preview, submission);
- role isolation (dentist cannot open admin clinical pages);
- instructor review queue → review page (privacy declaration, procedure step, internal
  note) → start review → approve → publish button absent;
- admin publish → analytics page with real data;
- public library landing/search/filters/detail, fullscreen gallery viewer (open, Escape
  close), procedure images, learning points, privacy notice;
- bookmark + saved cases page, profile username link and public profile, comment posting,
  student comment, reporting a comment, admin moderation (hide + actioned report), hidden
  comment disappearing from the public page;
- admin specialty create/deactivate/delete, tag create/delete, settings toggle, media
  removal with reason and confirmation that removed media is no longer served publicly;
- responsive layout at 360 / 768 / 1280 px width with horizontal-overflow assertions on
  public, authoring, review and admin pages;
- RTL/LTR switching across Arabic (RTL), Kurdish (RTL) and English (LTR) with translated
  text assertions on the library.

## Other checks
- Migration rollback: `php artisan migrate:rollback --step=2` rolled back both Phase 03
  migrations cleanly; `php artisan migrate` re-applied them.
- Code style: `./vendor/bin/pint --test` — PASS.
- Composer: `composer validate --no-check-publish` — valid; `composer audit` — no security
  vulnerabilities.
- Seed: `php artisan migrate:fresh --seed` creates 14 specialties, 4 categories, 12 tags.

## Not run / requires external resources
- Docker image build (no Docker daemon in the sandbox) — render.yaml/Dockerfile untouched.
- Live deployment on Netlify / Render / Neon (no provider credentials) — configs and env
  templates updated and documented.
- Real SMTP delivery, real S3-compatible bucket (upload/serving path is S3-compatible but
  only exercised on the private local disk in tests).
- Physical mobile devices, Safari/iOS, screen-reader and external accessibility audit,
  third-party penetration test.
