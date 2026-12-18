# Change log — Phase 02 (Core Platform)

## Backend — new files
- Migrations: `2026_12_18_130000_add_phase02_fields_to_user_profiles_table.php`,
  `130100_create_academy_tables.php`, `130200_create_quiz_tables.php`,
  `130300_create_community_tables.php`, `130400_create_notifications_table.php`.
- Models: `CourseCategory`, `Course`, `CourseSection`, `CourseLesson`, `CourseEnrollment`,
  `LessonProgress`, `CourseAnnouncement`, `QuizCategory`, `Quiz`, `QuizQuestion`, `QuizOption`,
  `QuizAttempt`, `QuizAnswer`, `CommunityCategory`, `Post`, `Comment`, `PostLike`, `ContentReport`,
  `ModerationAction`.
- Policies: `CoursePolicy`, `QuizPolicy`, `PostPolicy`, `CommentPolicy`.
- Services: `AcademyService`, `QuizService`, `CommunityService`, `DashboardService`,
  `NotificationService`.
- Notifications: `PlatformNotification` (database channel, structured kind/title/body/url/params).
- Support: `ProfileCompletion`.
- Middleware: `EnsureActive`, `OptionalSanctumAuth`.
- Controllers: `DashboardController`, `NotificationController`, `PublicProfileController`,
  `Academy/AcademyController`, `Academy/AcademyManageController`, `Quiz/QuizController`,
  `Quiz/QuizManageController`, `Community/PostController`, `Community/CommentController`,
  `Community/ReportController`, `Community/ModerationController`.
- Form Requests: Academy (8), Quiz (4), Community (7), Admin `UpdateUserStatusRequest`, extended
  `UpdateProfileRequest`.
- API Resources: `CourseResource`, `CourseDetailResource`, `QuizResource`, `QuizDetailResource`,
  `AttemptResource`, `PostResource`, `CommentResource`, `NotificationResource`,
  `ContentReportResource`, `ModerationActionResource`, `PublicProfileResource`,
  `EnrollmentResource`; extended `UserResource`.
- Tests: `DashboardTest`, `ProfileOwnershipTest`, `Academy/AcademyAccessTest`, `Quiz/QuizTest`,
  `Community/CommunityTest`, `NotificationTest`, `Admin/AdminPrivilegeTest`.

## Backend — modified files
- `config/rbac.php` — new permissions (`users.manage_status`, `academy.courses.manage`,
  `academy.courses.manage_all`, `quizzes.manage`, `quizzes.manage_all`, `community.moderate`) and
  role mappings (admin, moderator, instructor).
- `config/filesystems.php` — `media_disk` (follows `AVATAR_DISK`), `resources_disk`
  (`RESOURCES_DISK`, default local/private).
- `config/app.php` — default `APP_VERSION` 1.0.0-phase02.
- `app/Providers/AppServiceProvider.php` — policy registrations and new rate limiters
  (`community-post`, `community-comment`, `community-report`, `quiz-attempt`, `uploads`).
- `bootstrap/app.php` — middleware aliases `active`, `optional.auth`.
- `app/Models/User.php` — relationships + model defaults (`status=active`, `account_type=student`).
- `app/Models/UserProfile.php` — new fillable fields/casts.
- `app/Services/ProfileService.php` — extended profile fields, username normalisation, privacy.
- `app/Services/AdminService.php` — Phase 02 overview stats, verification queue, account status
  changes with guards/session revocation, verification notifications.
- `app/Http/Controllers/Api/V1/Admin/UsersController.php` — status + verifications endpoints.
- `app/Http/Controllers/Api/V1/HealthController.php` — Phase 02 default version fallback.
- `app/Http/Requests/Profile/UpdateProfileRequest.php` — new rules.
- `database/seeders/DatabaseSeeder.php` — course/quiz/community categories seeded.
- `routes/api.php` — all Phase 02 routes under `/api/v1`.
- `tests/TestCase.php` — `makeAppUser()` / `asGuest()` helpers.

## Frontend — new files
- Pages: `app/academy/page.tsx`, `app/academy/courses/page.tsx`,
  `app/academy/courses/[slug]/page.tsx`, `app/(app)/layout.tsx`,
  `app/(app)/academy/my/page.tsx`, `app/(app)/academy/learn/[slug]/page.tsx`,
  `app/(app)/academy/manage/page.tsx`, `app/(app)/academy/manage/[id]/page.tsx`,
  `app/(app)/quizzes/page.tsx`, `app/(app)/quizzes/[slug]/page.tsx`,
  `app/(app)/quizzes/attempts/[id]/page.tsx`, `app/(app)/quizzes/history/page.tsx`,
  `app/(app)/quizzes/manage/page.tsx`, `app/(app)/quizzes/manage/[id]/page.tsx`,
  `app/(app)/community/page.tsx`, `app/(app)/community/[id]/page.tsx`,
  `app/u/[username]/page.tsx`, `app/admin/verifications/page.tsx`,
  `app/admin/moderation/page.tsx`.
- Components: `ui/Card.tsx`, `ui/StatTile.tsx`, `ui/ProgressBar.tsx`, `ui/EmptyState.tsx`,
  `ui/ConfirmDialog.tsx`, `ui/Pagination.tsx`, `layout/PublicHeader.tsx`,
  `academy/CourseCard.tsx`, `community/PostCard.tsx` (with `CommentItem`/`AuthorLine`),
  new icons in `dashboard/icons.tsx`.
- E2E: `e2e/phase02.mjs`.

## Frontend — modified files
- `lib/types.ts` — all Phase 02 types, extended `UserProfile`/`User`/`AdminOverview`.
- `lib/api.ts` — Phase 02 API groups and extended `adminApi`.
- `i18n/en.ts`, `i18n/ku.ts`, `i18n/ar.ts` — full Phase 02 translations (same key shape).
- `components/dashboard/DashboardShell.tsx` — role-aware navigation (Learning / Teaching /
  Administration), live unread notification badge, titles for new routes.
- `app/dashboard/page.tsx` — role dashboards driven by `/api/v1/dashboard`.
- `app/dashboard/profile/page.tsx` — extended profile fields, privacy controls, completion panel,
  public profile link.
- `app/dashboard/notifications/page.tsx` — functional notifications UI.
- `app/admin/page.tsx` — Phase 02 admin overview panels.
- `app/admin/users/page.tsx` — suspend/reactivate with confirmation dialogs.
- `e2e/run.mjs` — one timing assertion updated for the asynchronous notifications page.

## Documentation
- Updated: `docs/API.md`, `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/FEATURES.md`,
  `docs/TEST_RESULTS.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/ENVIRONMENT.md`,
  `docs/WINDOWS_SETUP.md`, `docs/DEPLOYMENT.md`, `docs/ROLLBACK.md`, `docs/PHASE_02.md`,
  `README.md`, `backend/.env.example`, `backend/.env.production.example`.
- Added: `docs/PHASE_02_COMPLETION_REPORT.md`, `docs/CHANGES_PHASE_02.md`.

## Unchanged (verified preserved)
- `netlify.toml`, `render.yaml`, `backend/Dockerfile`, `backend/docker/start.sh`,
  `backend/docker/php.ini`, `backend/.dockerignore`, proxy route handlers and `lib/proxy.ts`,
  `app/page.tsx` landing, auth pages, admin roles/audit pages, Phase 01 migrations.
