# Architecture

## 1. System overview

```
Browser ── HTTPS ──▶ ┌─────────────────────────────────────┐        ┌──────────────────────────────┐
                     │  Frontend — Next.js 16 (Netlify)     │        │  Backend — Laravel 13 API     │
                     │  App Router · TS · Tailwind · i18n   │        │  (Render Docker: PHP 8.3 +    │
                     │  pages + server route handlers       │        │   Apache)                     │
                     │  /api/* /sanctum/* /storage/* proxy ─┼─HTTPS─▶│  /api/v1 · Sanctum · RBAC     │
                     │  (fixed DENTORA_API_ORIGIN)          │◀───────│  Services · Policies · Queue  │
                     └─────────────────────────────────────┘  JSON  └───────────────┬──────────────┘
                                                                            │ PDO (TLS)
                                                                   ┌────────▼─────────┐
                                                                   │ Neon PostgreSQL 16│
                                                                   │ 38 app tables     │
                                                                   └───────────────────┘
```

- **Strict separation**: the frontend has no database access and no secrets; the backend exposes
  only versioned JSON under `/api/v1`.
- **Deployment separation**: Next.js on Netlify, Laravel as a Docker web service on Render,
  PostgreSQL on Neon. The browser only calls the Netlify origin; the Next.js server route handlers
  proxy `/api/*`, `/sanctum/csrf-cookie` and `/storage/*` to the fixed server-only
  `DENTORA_API_ORIGIN`, keeping Sanctum cookies first-party without a custom domain.
- **Phase 02 layers stay inside the existing pattern**: new migrations only, thin controllers →
  Form Requests → services → policies → Eloquent models → API Resources → consistent `ApiResponse`
  envelope.

## 2. Frontend architecture

- **App Router**:
  - `app/page.tsx` — preserved Phase 01 landing page.
  - `app/(auth)/*` — sign in, sign up, forgot/reset password, verify email.
  - `app/(app)/*` — authenticated Phase 02 module routes wrapped in `AuthGuard` + `DashboardShell`:
    `/academy/learn/[slug]`, `/academy/manage`, `/academy/manage/[id]`, `/academy/my`,
    `/quizzes`, `/quizzes/[slug]`, `/quizzes/attempts/[id]`, `/quizzes/history`,
    `/quizzes/manage`, `/quizzes/manage/[id]`, `/community`, `/community/[id]`.
  - `app/academy`, `app/academy/courses`, `app/academy/courses/[slug]` — public Academy landing,
    catalog and course detail (`PublicHeader`, optional session resolution).
  - `app/u/[username]` — public profile (privacy-aware).
  - `app/dashboard/*` — role dashboard, profile, notifications (Phase 01 routes preserved).
  - `app/admin/*` — admin overview, users, verifications, moderation, roles, audit logs.
- **i18n**: `src/i18n/en.ts` defines the dictionary shape; `ku.ts` (default) and `ar.ts` are typed
  against it so `tsc` fails if any Phase 02 key is missing in any language. Kurdish/Arabic render
  RTL, English LTR; Tailwind logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`,
  `text-start`) mirror layouts automatically.
- **Design system**: unchanged Phase 01 monochrome tokens (`#FFFFFF #FAFAFA #F2F3F4 #E5E7EB #E6E8EB
  #8A9099 #25282C #17191C`), Inter + Vazirmatn, hairlines, editorial grid. Phase 02 adds reusable
  `Card`, `StatTile`, `ProgressBar`, `EmptyState`, `ConfirmDialog`, `Pagination`, `PublicHeader`,
  `CourseCard`, `PostCard`/`CommentItem` components and inline SVG icons.
- **API client** (`lib/api.ts`): same fetch wrapper (same-origin paths, `credentials: "include"`,
  CSRF bootstrap and retry). Phase 02 adds typed groups `dashboardApi`, `notificationsApi`,
  `publicProfileApi`, `academyApi`, `academyManageApi`, `quizApi`, `quizManageApi`, `communityApi`,
  `moderationApi` and extends `profileApi`/`adminApi`.
- **Role-aware shell** (`DashboardShell`): navigation sections — Workspace (Overview, Academy,
  My courses, Quizzes, Quiz history, Community, Profile, Notifications), Teaching (Manage courses /
  Manage quizzes, shown from permissions), Administration (overview, users, verifications,
  moderation, roles, audit — per permission). Header bell shows live unread count. Mobile drawer,
  active state, RTL mirroring preserved.
- **UX states**: every data page renders loading spinner, error alert with retry, empty state,
  success alerts and disabled/busy controls. Destructive actions (course/quiz/section/lesson/post/
  comment deletion, account suspension) use accessible confirmation dialogs.
- **Auth state**: `AuthProvider` restores `/api/v1/me`; guards are UX-only — all authorization is
  enforced server-side.

## 3. Backend architecture (Phase 01 + Phase 02)

```
routes/api.php
  └─ throttle / optional.auth / auth:sanctum+active / permission / role middleware
      └─ Controller (thin: Form Request → Service → ApiResponse + API Resource)
          └─ Service (AcademyService, QuizService, CommunityService, DashboardService,
              NotificationService, ProfileService, AdminService, AuthService, AuditService)
              └─ Policies (CoursePolicy, QuizPolicy, PostPolicy, CommentPolicy)
                  └─ Eloquent Models ── PostgreSQL
```

### New services
- **AcademyService** — catalog (published only), slug generation, enrollment (transaction +
  notification + audit), progress/completion sync, section/lesson CRUD with content-type
  validation (`text`, `image`, `video`, `resource`), media/resource storage, announcements to all
  enrolled students, publish guard (≥1 lesson), instructor statistics, ownership checks.
- **QuizService** — published/draft visibility, availability window and attempt limits, resumable
  in-progress attempts, transactional backend grading (single/multiple exact-match), percentage and
  pass calculations, double-submit conflict, history/student stats, question/option upsert with
  single/multiple correctness validation, publish validation, per-quiz stats.
- **CommunityService** — feed filters/sort/pagination, HTML/script sanitisation, server-side
  length limits, transactional like/unlike counts, comment counts, ownership/moderation gates,
  report deduplication and self-report protection, hide/restore with moderation action + audit +
  author notification, moderation statistics.
- **DashboardService** — single `/dashboard` payload built from the caller's role and permissions:
  student panel (enrolled courses, progress, recent quiz results, community activity),
  professional panel (available content, quiz history, community activity), instructor panel
  (teaching stats, own courses/quizzes), administrator panel (platform overview + audit).
- **NotificationService** — sends `PlatformNotification` (database channel) with structured
  `kind`/`title`/`body`/`url`/`params`; lists, counts unread, marks one/all read with ownership.
- **ProfileService** (extended) — new profile fields, username normalisation, privacy flags,
  verification reset on professional field edits, persistent avatar via `AVATAR_DISK`/S3 path.
- **AdminService** (extended) — Phase 02 overview stats (roles, academy, quizzes, moderation),
  verification queue, account status changes with guards and session revocation, verification
  notifications.

### Authorization
- `config/rbac.php` defines 12 permissions across 6 roles; `permission:` middleware guards admin
  routes; service/policy checks enforce ownership and role rules (`CoursePolicy`, `QuizPolicy`,
  `PostPolicy`, `CommentPolicy`, auto-discovered in `AppServiceProvider`).
- `EnsureActive` middleware blocks suspended accounts on every authenticated route.
- Super Admin protection: only a Super Admin assigns `admin`/`super_admin` or modifies a Super
  Admin; the last active Super Admin cannot be demoted or suspended; nobody can change their own
  role/status; an Admin cannot suspend another Admin.

### Storage
- Public media (avatars, course thumbnails, lesson images, community post images) use
  `AVATAR_DISK` (`public` local disk served through the frontend `/storage/*` proxy, or any
  S3-compatible bucket).
- Downloadable lesson resources use the private `RESOURCES_DISK` (`local`, `storage/app/private`);
  they are never public and are streamed only after a server-side enrollment/manager check.

### Notifications
Laravel database notifications (`notifications` table, already wired through `Notifiable` on User).
Events: enrollment, course announcement, quiz result, verification decision, moderation
hide/restore. Each row stores `kind`, `title`, `body`, `url`, `params` so the UI can localise.

### Security controls added in Phase 02
- Form Request validation on every write endpoint; `account_type`/role/status/verification fields
  rejected by profile mass-assignment.
- Output sanitisation of user-generated text; upload MIME/size validation (images ≤4 MB,
  resources ≤4 MB, allow-listed types) and stripped client filenames.
- Rate limiters for posts, comments, reports, quiz attempts and uploads.
- Quiz integrity: correct answers/explanations never serialised before submission; grading only on
  the backend; client-supplied scores ignored; attempts owner-scoped; unpublished quizzes 404.
- Course/resource access: draft courses hidden from catalog; lesson bodies/files only for enrolled
  students or the owning instructor/admin.
- Audit log entries for enrollments, quizzes, course/lesson/section CRUD, publishing,
  announcements, moderation actions, reports, role/verification/status changes; separate
  `moderation_actions` table for moderation history.
- Confirmation dialogs on destructive admin actions.

## 4. Frontend routes added

Public: `/academy`, `/academy/courses`, `/academy/courses/[slug]`, `/u/[username]`.
Authenticated: `/academy/learn/[slug]`, `/academy/manage`, `/academy/manage/[id]`, `/academy/my`,
`/quizzes`, `/quizzes/[slug]`, `/quizzes/attempts/[id]`, `/quizzes/history`, `/quizzes/manage`,
`/quizzes/manage/[id]`, `/community`, `/community/[id]`.
Admin: `/admin/verifications`, `/admin/moderation` (plus enhanced `/admin`, `/admin/users`).
Total built routes: 37 application routes / 96 Laravel routes.
