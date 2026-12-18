# Test results — Phase 02 (Core Platform)

All numbers below come from commands actually executed in the build environment on
2026-12-18 unless marked otherwise. Nothing in the "passed" sections is taken from documentation.

## Summary

| Suite | Result |
|---|---|
| Frontend TypeScript (`npm run typecheck`) | Passed — 0 errors |
| Frontend ESLint (`npm run lint`) | Passed — 0 errors, 0 warnings |
| Frontend production build (`npm run build`) | Passed — 37 routes compiled |
| Backend PHPUnit (`php artisan test`) | Passed — **86 tests, 747 assertions** (40 Phase 01/01.1 + 46 new Phase 02) |
| Same-origin proxy + Sanctum integration (`node e2e/proxy-tests.mjs`) | Passed — **13/13** |
| Phase 01/01.1 browser E2E (`node e2e/run.mjs`) | Passed — **19/19** |
| Phase 02 browser E2E (`node e2e/phase02.mjs`) | Passed — **16/16** |
| Composer validate / audit | Passed — valid, no advisories |
| Pint (`vendor/bin/pint --test`) | Passed after formatting |
| Migrations fresh + seed (PostgreSQL) | Passed — 15 migrations |
| Phase 02 migration rollback (`migrate:rollback --step=5`) + re-migrate | Passed — reversible |
| Config/route cache (`config:cache`, `route:cache`, `optimize:clear`) | Passed — 96 routes |
| Laravel PHP syntax (`php -l` on all app/routes/database/tests files) | Passed |

## Passed — details

### Backend PHPUnit — 86 tests, 747 assertions (PostgreSQL `dentora_test`)

Phase 01 / 01.1 regressions (40 tests, 222 assertions — unchanged and green): registration, login,
logout, password reset, email verification, health, deployment config (proxy/avatar disk/S3),
profile validation/avatar/verification, admin access/roles/verification/super-admin setup.

Phase 02 new tests (46 tests, 525 assertions):

| File | Coverage |
|---|---|
| `tests/Feature/DashboardTest.php` | Guest 401/403, student/dentist/instructor/admin dashboard panels, suspended account blocked |
| `tests/Feature/ProfileOwnershipTest.php` | Extended fields, username validation/uniqueness, mass-assignment rejection, public profile contact privacy, completion indicator, verification reset after edit |
| `tests/Feature/Academy/AcademyAccessTest.php` | Draft hidden from catalog/guest, student cannot create/manage, instructor ownership, admin manage-all, publish validation, enrollment + progress + completion, lesson content locked for non-enrolled, resource download permission (403/200), announcements notify enrolled only, content-type validation and upload restrictions, lesson ordering, cascade delete |
| `tests/Feature/Quiz/QuizTest.php` | No answers/explanations before submission (detail + attempt), backend grading of single/multiple, client score ignored, partial multiple not credited, review after submit, double submit 409, unpublished blocked, ownership of quizzes and attempts, publish validation, history/stats, max attempts + availability window, attempt rate limit 429 |
| `tests/Feature/Community/CommunityTest.php` | Create/edit/delete own post/comment, 403 for others, sanitisation and length limits, like/unlike counts, feed filters/categories/sort/pagination, reports + duplicate/self-report protection, moderation hide/restore actions + audit + author notification, non-moderator blocked, moderator delete vs edit, image upload restrictions |
| `tests/Feature/NotificationTest.php` | List/unread/mark-one/mark-all, ownership isolation (404 for another user's notification), verification and quiz-result/enrollment notification events |
| `tests/Feature/Admin/AdminPrivilegeTest.php` | Suspend/reactivate with audit, suspended user blocked, no self status change, admin cannot touch admin/super admin or elevate self, super admin protections, regular/moderator forbidden from management endpoints, verification queue, overview Phase 02 stats, audit log filter/pagination |

### Browser E2E through the proxy — Phase 02 (`frontend/e2e/phase02.mjs`, 16/16)

Runs against real Next.js production build + Laravel + PostgreSQL through the `/api/*` proxy:
1. Instructor registration, role-aware dashboard panels and teaching navigation.
2. Instructor creates course → section → text lesson → publishes (UI forms).
3. Instructor creates quiz → adds single-choice question → publishes.
4. Student registration, student dashboard panels, learning nav, no admin/management links.
5. Student catalog browse → enroll → learn page → mark lesson complete → 100% progress.
6. Student starts quiz attempt → no answer leakage before submit → selects answer → submits via
   confirmation dialog → Passed / 100% review.
7. Student creates community post → likes → opens detail → comments.
8. Reporter account reports the post.
9. Admin login, overview panels (academy, quizzes, moderation, roles, users), verification page.
10. Admin moderation: hide → restore reported post, moderation action log shows `post_hidden` /
    `post_restored`.
11. Admin suspends and reactivates a user via confirmation dialogs.
12. Student notifications list (enrollment + quiz result), mark all read, unread filter empty.
13. Profile username/contact/privacy save → public profile page shows allowed contact.
14. Responsive: `/dashboard`, `/academy/courses`, `/quizzes`, `/community`,
    `/dashboard/notifications` at 360 / 768 / 1280 with no horizontal overflow.
15. RTL/LTR: Arabic RTL on academy, Kurdish RTL + Kurdish labels on community, English LTR on
    quizzes.
16. Public Academy landing/catalog accessible when signed out.

### Legacy E2E through the proxy (`frontend/e2e/run.mjs`, 19/19)

All Phase 01/01.1 flows re-verified against the Phase 02 codebase: Kurdish default RTL landing,
language switching/persistence, responsive landing, sign-up validation/creation, email
verification via mail log, profile edit/avatar, protected routes, sign-in errors, password reset,
dashboard responsive/mobile nav, admin guard, super-admin setup command, admin overview/users/
roles/audit, admin responsive, dentist verification flow, admin mobile drawer.
(One timing assertion in the notifications step was updated to wait for the now-asynchronous
notifications API instead of reading immediately after navigation.)

### Proxy + Sanctum integration (`frontend/e2e/proxy-tests.mjs`, 13/13)

Health endpoints, CSRF cookies without Domain, CSRF rejection 419 envelope, registration/login/
refresh/logout through the proxy, JSON PATCH with query string, authz 403/401, unknown route
envelope, wrong credentials 422.

### Database migrations (PostgreSQL)

- `php artisan migrate:fresh --seed` → 15 migrations applied, categories/roles/permissions seeded.
- `php artisan migrate:rollback --step=5` → all five Phase 02 migrations rolled back cleanly
  (verified `courses`, `quizzes`, `posts`, `notifications` dropped and profile columns removed);
  `php artisan migrate` re-applied them without error.
- Migrations also applied to the PostgreSQL test database used by PHPUnit.

### Code quality

- `composer validate --strict` valid; `composer audit` no advisories.
- `vendor/bin/pint` applied and `--test` clean.
- `npx tsc --noEmit` 0 errors; `npx eslint` 0 errors/warnings; `next build` 37 routes.

## Failed and resolved during Phase 02

| Issue | Resolution |
|---|---|
| `UserResource` passed the resource instead of the model to `ProfileCompletion` | Fixed; profile completion now computes from the Eloquent user/model. |
| New `active` middleware treated factory users with unset in-memory `status` as suspended | Added model defaults (`status=active`, `account_type=student`) matching DB defaults. |
| Quiz answer-count assertion in tests initially expected 14/15 instead of 15 attempts | Corrected test expectation. |
| Community hidden-post test checked guest 404 while community routes require auth (401) | Corrected test to assert 401 for guests and 404 for other authenticated users. |
| Notification test expected an enrollment notification from a quiz attempt | Corrected to assert `quiz_result`, then added an explicit enrollment flow assertion. |
| Browser E2E selector/timing issues (notifications async render, admin overview wait, stale Next server after rebuild, case-insensitive CSS uppercase text) | Test harness fixed; product code ordering of lesson-completion message vs course reload also improved. |
| Audit assertion for moderation action count expected 4 vs 5 actual actions | Corrected test expectation (hide, report actioned, restore, comment hide, comment restore). |

## Not run in this environment

| Item | Reason |
|---|---|
| Docker image build (`backend/Dockerfile`) | No Docker engine in the sandbox. |
| Live deployment to Netlify / Render / Neon | No provider accounts or credentials available here. |
| Real SMTP delivery | Local mailer is `log`; verification/reset emails were verified via the log. |
| Real S3 upload | No bucket/credentials; disk behaviour was verified with `Storage::fake` and local `public` disk. |
| Real browser on Windows/macOS/Safari | Browser E2E ran on sandbox Chrome (headless Linux). |
| Screen-reader / external WCAG audit | Not performed; manual keyboard/ARIA checks only. |
| Load/performance testing | Not performed; rate limits and indexed queries reviewed in code. |

## Requires external credentials or manual verification

- First production deploy on Netlify + Render + Neon (follow `docs/DEPLOYMENT.md` / `FREE_HOSTING.md`),
  including pending Phase 02 migrations (`php artisan migrate --force` on Render shell or the
  deploy command) and re-seeding categories if the database was not previously seeded with Phase 02
  categories (`php artisan db:seed --force` is idempotent).
- S3/R2 media bucket behaviour in production (`AVATAR_DISK=s3`) and lesson resource persistence on
  ephemeral disks (see limitations).
- SMTP provider for real verification/reset emails.
- Real user acceptance of Kurdish/Arabic copy by a native dental educator.
- External security review/penetration test (not performed, no certification claimed).
