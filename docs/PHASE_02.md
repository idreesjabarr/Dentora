# Phase 02 — Core Platform (implemented)

Phase 02 is implemented on top of Phase 01.1 and verified in code and tests. Phase 03 modules
(AI dental assistant, 3D anatomy, clinical cases/patient records, payments/subscriptions, booking,
private messaging) are intentionally **not** started.

## Delivered modules
- **A. Role dashboards** — Student, Dentist/Specialist, Instructor, Administrator panels served by
  `GET /api/v1/dashboard` with server-side permission checks.
- **B. Full profiles** — username, bio, professional title, graduation year, contact info with
  privacy toggles, completion indicator, public profile `/u/{username}`, verification status;
  `AVATAR_DISK` persistence; no automatic badges.
- **C. DENTORA Academy** — public landing/catalog/course pages, sections + ordered lessons
  (text/image/video/resource), enrollment, progress, drafts, instructor/admin management,
  announcements, permission-protected content and downloads, no payments.
- **D. Quizzes** — single/multiple MCQ, explanations, time limits, pass score, availability,
  attempts, backend grading, review after submission, history and statistics.
- **E. Community** — feed with categories/search/sort/pagination, post images, comments,
  likes, reports, moderation dashboard (hide/restore/action log), sanitisation and rate limits.
- **F. Advanced administration** — users status/search/filter, role assignment guards,
  verification queue, course/lesson/quiz management, moderation, overview analytics, audit viewer,
  confirmation dialogs.
- **Notifications** — database notifications for enrollment, announcements, quiz results,
  verification changes and moderation actions; list/read/mark-all with live unread count.

## Documentation
- [FEATURES.md](FEATURES.md) — what is implemented
- [API.md](API.md) — every endpoint, rules and examples
- [DATABASE.md](DATABASE.md) — Phase 02 migrations/tables/relations
- [ARCHITECTURE.md](ARCHITECTURE.md) — services, policies, frontend routes, storage
- [TEST_RESULTS.md](TEST_RESULTS.md) — actually executed results (86 PHPUnit tests, 13 proxy,
  19 legacy E2E, 16 Phase 02 E2E, typecheck/lint/build, migration rollback)
- [PHASE_02_COMPLETION_REPORT.md](PHASE_02_COMPLETION_REPORT.md) — 9-point completion report
- [CHANGES_PHASE_02.md](CHANGES_PHASE_02.md) — files added/modified
- [WINDOWS_SETUP.md](WINDOWS_SETUP.md) / [DEPLOYMENT.md](DEPLOYMENT.md) / [ROLLBACK.md](ROLLBACK.md)

## Verification summary
- Backend PHPUnit: 86 passed, 747 assertions (40 preserved + 46 new).
- Frontend: typecheck clean, eslint clean, production build (37 routes).
- Integration through the same-origin proxy: 13/13; browser E2E: 19/19 (Phase 01/01.1) + 16/16
  (Phase 02), including responsive 360/768/1280 and ku/ar RTL + en LTR checks.
- PostgreSQL migrations fresh + rollback of the five Phase 02 migrations + re-migrate.
- Not run: Docker build, live Netlify/Render/Neon deploy, real SMTP, real S3 (see TEST_RESULTS.md).
