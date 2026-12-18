# Implemented features — Phase 01, 01.1 and Phase 02

## Phase 01 & 01.1 (preserved and re-verified)
- Brand identity, monochrome design system, original arch mark, Inter + Vazirmatn.
- Kurdish Sorani (default) / Arabic RTL and English LTR with persisted language preference.
- Landing page, authentication (email verification, password reset, Sanctum SPA sessions), CSRF,
  rate limiting, security headers, audit/auth events.
- Six-role RBAC (Super Admin, Admin, Moderator, Instructor, Student, Dentist), manual professional
  verification, admin foundation (overview, users, roles, audit).
- Free-hosting setup: Netlify proxy for `/api/*`, `/sanctum/csrf-cookie`, `/storage/*`; Dockerfile,
  `docker/start.sh`, `php.ini`, `render.yaml`, Neon env conventions, health endpoints, S3 avatars
  via `AVATAR_DISK`.

## A. Role dashboards (`/dashboard` → `GET /api/v1/dashboard`)
One payload built from the caller's role and permissions; every panel is enforced server-side.
- **Student**: welcome, profile completion, enrolled courses with progress bars, recent quiz
  results, recent community activity, notifications.
- **Dentist / Specialist**: professional profile summary, verification status and request action,
  available published courses, quiz history, community activity, notifications.
- **Instructor**: teaching statistics (courses, published/draft, lessons, students, enrollments,
  completed, quizzes), own courses and quizzes with links to management, notifications.
- **Administrator**: platform overview (users, active, pending verifications, open reports),
  role distribution, verification summary, academy stats, quiz stats, moderation overview,
  recent audit events, quick links to admin tools.
Verified by `DashboardTest` (role panels, suspended accounts, guest 401/403) and browser E2E.

## B. User profiles (`/dashboard/profile`, public `/u/{username}`)
- Photo (JPG/PNG/WEBP ≤2 MB, `AVATAR_DISK`/S3), full name, unique username, biography,
  professional title, account type display, specialisation, university, academic year /
  graduation year, country/city, public contact email/phone with independent privacy toggles.
- Profile completion indicator computed from stored fields (never a badge).
- Backend validation per account type (`UpdateProfileRequest`), username pattern/uniqueness,
  contact format, graduation range, privacy flags.
- Mass-assignment protection: `account_type`, roles, permissions, status, email and verification
  status are never accepted through the profile endpoint. Editing professional fields of a verified
  profile returns it to `pending` (manual review, no automatic badges).
- Public profile respects privacy: contact details only when enabled; account email never exposed.

## C. DENTORA Academy (`/academy*`, `/api/v1/academy/*`)
- Public landing page (hero, categories, featured courses), catalog with search/category/sort/
  pagination, course detail with thumbnail, instructor card, curriculum, announcements and
  enrollment/progress controls.
- Sections with ordered lessons; content types: text, image, video link (http/https validated),
  downloadable resource (PDF/Office/ZIP/TXT/image ≤4 MB). Lesson ordering and reordering via
  position.
- Enrollment (idempotent, no payments), student "My courses" dashboard, learn page with lesson
  viewer and progress tracking; auto-completes enrollment when all lessons are done; mark
  incomplete supported.
- Draft/published states: drafts never appear in catalog or public detail; publishing requires at
  least one lesson; instructor manages only own courses, Admin/Super Admin manage all.
- Content protection: lesson bodies/images/videos/resource names included only for enrolled
  students or the owning instructor/admin; resource files stream only after the same check.
- Course announcements notify every enrolled student; audit logging for content changes.

## D. Quizzes (`/quizzes*`, `/api/v1/quizzes/*`)
- Quiz create/edit with category, description, time limit, pass score, maximum attempts,
  availability window, shuffle flag, draft/published state.
- Questions: single-correct and multiple-correct MCQ, points, explanation, options with
  correctness; server validates correctness configuration on save and on publish.
- Attempts: start/resume, server-enforced availability and attempt limits, countdown timer,
  confirm-before-submit. Auto-grading on the backend only; client scores/percentages ignored.
- Results: score, max score, percentage, pass/fail, time spent/timed-out flag; full review with
  correct options, user's selection, per-question points and explanations **only after submission**.
- Attempt history, student stats (attempts, average, best, pass rate), per-quiz instructor/admin
  stats (submitted attempts, average, highest, lowest, pass rate).
- Security: correct answers/explanations never serialised before submission; unpublished quizzes
  404 for students; attempts owner-scoped (403 otherwise); double submit 409; rate limit 15/min.

## E. Community (`/community*`, `/api/v1/community/*`)
- Feed with search, categories, latest/most-liked sort, pagination.
- Text posts with optional image (author avatars, name, username, professional title, verified
  badge), edit/delete own posts, like/unlike (unique per user, idempotent counts), comments with
  edit/delete own, report post or comment with reasons and duplicate/self-report protection.
- Moderation dashboard (`/admin/moderation`): reports queue with filters, target preview, status
  transitions (reviewed/dismissed/actioned + note), hide/restore posts and comments, moderation
  action log, author notifications.
- Security: HTML/script sanitisation, length limits, upload restrictions (images ≤4 MB), rate
  limits (posts/comments/reports), ownership and moderator checks on the backend, hidden content
  invisible to regular users.

## F. Administration (`/admin*`)
- Users: search/filter (role, account type, status, verification state), role assignment with
  escalation guards, verification decisions, suspend/reactivate with confirmation dialogs and
  session revocation, pagination.
- Verification queue (`/admin/verifications`): pending/other states, approve/reject with note,
  notifications to the user.
- Academy and quiz management available to authorized instructors and Admin/Super Admin.
- Moderation dashboard and audit log viewer (action filter, pagination), overview with Phase 02
  statistics (roles, academy, quizzes, moderation).
- Super Admin protection preserved; first Super Admin only via `php artisan dentora:setup-super-admin`.

## Notifications (`/dashboard/notifications`)
- List (all/unread, pagination), live unread count in the shell header, mark one read, mark all
  read, timestamps, translated kind badges and deep links.
- Events: enrollment, course announcement, quiz result, verification decision, moderation action.

## Multilingual & UX
- All Phase 02 UI text in Kurdish, Arabic and English (typed parity); RTL/LTR mirroring, responsive
  360/768/1280 layouts, loading/empty/error/success states, accessible labels and dialogs,
  confirmation dialogs, matching monochrome design.
