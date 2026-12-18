# REST API reference (v1)

All endpoints live under `/api/v1` and return the same JSON envelope.

## Response envelope

Success:

```json
{ "success": true, "message": "...", "data": {}, "meta": {} }
```

Error:

```json
{
  "success": false,
  "message": "...",
  "errors": { "field": ["message"] },
  "error": { "code": "VALIDATION_ERROR", "details": {} },
  "meta": {}
}
```

Error codes: `VALIDATION_ERROR` (422), `UNAUTHENTICATED` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `ACCOUNT_SUSPENDED` (403), `CONFLICT` / HTTP 409 for a double-submitted quiz attempt,
`TOO_MANY_REQUESTS` (429), `CSRF_TOKEN_MISMATCH` (419), `PAYLOAD_TOO_LARGE` (413, proxy).

Paginated lists return `meta = { current_page, last_page, per_page, total }`.

Authentication uses Laravel Sanctum first-party SPA cookie sessions (CSRF via
`GET /sanctum/csrf-cookie` + `X-XSRF-TOKEN`). From the browser everything goes through the
Next.js same-origin proxy (`/api/*`, `/sanctum/csrf-cookie`, `/storage/*`).

## Rate limits

| Limiter | Limit |
|---|---|
| `api` | 90/min per user or IP |
| `login` | 5/min per email + IP |
| `register` | 10/min per IP |
| `password-reset` | 3/min per email + IP |
| email verification resend | 3/min |
| signed email verification link | 6/min |
| `community-post` | 10/min per user |
| `community-comment` | 30/min per user |
| `community-report` | 10/min per user |
| `quiz-attempt` | 15/min per user |
| `uploads` | 30/min per user |

## Permissions and roles

Six roles: `super_admin`, `admin`, `moderator`, `instructor`, `student`, `dentist`.
`super_admin` implicitly holds every permission. Permissions are defined in
`backend/config/rbac.php` and seeded by `DatabaseSeeder`.

| Permission | super_admin | admin | moderator | instructor | student | dentist |
|---|---|---|---|---|---|---|
| `admin.dashboard.view` | ✓ | ✓ | ✓ |  |  |  |
| `users.view` | ✓ | ✓ | ✓ |  |  |  |
| `users.manage_roles` | ✓ | ✓ |  |  |  |  |
| `users.verify_professional` | ✓ | ✓ |  |  |  |  |
| `users.manage_status` | ✓ | ✓ |  |  |  |  |
| `roles.view` | ✓ | ✓ |  |  |  |  |
| `audit_logs.view` | ✓ | ✓ |  |  |  |  |
| `community.moderate` | ✓ | ✓ | ✓ |  |  |  |
| `academy.courses.manage_all` | ✓ | ✓ |  |  |  |  |
| `quizzes.manage_all` | ✓ | ✓ |  |  |  |  |
| `academy.courses.manage` | ✓ |  |  | ✓ |  |  |
| `quizzes.manage` | ✓ |  |  | ✓ |  |  |

Ownership rules (in addition to permissions): an instructor manages only courses/quizzes
they created; an author edits/deletes their own posts/comments (moderators may delete/hide
anyone's); every quiz attempt is scoped to its owner; admin privileges cannot change
their own status or grant themselves administrative roles.

## Endpoints

### Public / optional session

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Health payload (service, version, database, timestamp; no secrets) |
| GET | `/academy/categories` | Course categories (`name` in current locale) |
| GET | `/academy/courses` | Published course catalog (`q`, `category`, `sort=latest\|title`, `page`, `per_page`) |
| GET | `/academy/courses/{slug}` | Published course detail. Lesson content is included only when the caller is enrolled, the instructor, or an administrator |
| GET | `/profiles/{username}` | Public profile (respects contact privacy; never exposes account email) |

### Authentication

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | Creates account, assigns role from `account_type`, sends verification email |
| POST | `/auth/login` | SPA session login; suspended accounts are refused |
| POST | `/auth/forgot-password` | Sends reset link; always generic response |
| POST | `/auth/reset-password` | Completes reset |
| GET | `/auth/email/verify/{id}/{hash}` | Signed, expiring link |
| GET | `/me` | Current user + profile + permissions + `profileCompletion` |
| POST | `/auth/logout` | Ends session |
| POST | `/auth/email/resend` | Resend verification email |

### Authenticated learner (`auth:sanctum` + active account)

| Method | Path | Description |
|---|---|---|
| GET | `/dashboard` | Role-aware dashboard payload (`panels.student`, `.professional`, `.instructor`, `.admin` only when applicable) |
| PATCH | `/profile` | Update own profile (see Profile fields below) |
| POST | `/profile/avatar` | Upload avatar (JPG/PNG/WEBP, max 2 MB) |
| POST | `/profile/request-verification` | Request manual professional verification |
| PATCH | `/preferences/language` | Persist `ku` / `ar` / `en` |
| GET | `/notifications` | List own notifications (`filter=unread`, pagination) |
| GET | `/notifications/unread-count` | Unread count |
| POST | `/notifications/{id}/read` | Mark one own notification read |
| POST | `/notifications/read-all` | Mark all own notifications read |

#### Academy — learning

| Method | Path | Description |
|---|---|---|
| GET | `/academy/my/courses` | Enrolled courses with progress |
| POST | `/academy/courses/{slug}/enroll` | Enroll in a published course (idempotent; notifies; no payment) |
| GET | `/academy/lessons/{lesson}` | Lesson content (enrolled or course manager only) |
| POST | `/academy/lessons/{lesson}/complete` | Mark lesson complete; updates course progress/completion |
| DELETE | `/academy/lessons/{lesson}/complete` | Mark lesson incomplete |
| GET | `/academy/lessons/{lesson}/resource` | Download lesson resource (streamed after permission check) |

#### Academy — management (`academy.courses.manage`, owner-scoped; `manage_all` for Admin/Super Admin)

| Method | Path | Description |
|---|---|---|
| GET | `/academy/manage/stats` | Course/lesson/student/quiz statistics |
| GET | `/academy/manage/courses` | Own (or all for `manage_all`) courses incl. drafts (`status`, `q`, pagination) |
| POST | `/academy/manage/courses` | Create course (draft) |
| GET | `/academy/manage/courses/{course}` | Course editor payload |
| PATCH | `/academy/manage/courses/{course}` | Update course metadata |
| DELETE | `/academy/manage/courses/{course}` | Delete course and its content |
| POST | `/academy/manage/courses/{course}/publish` | Publish (requires at least one lesson) |
| POST | `/academy/manage/courses/{course}/unpublish` | Move back to draft |
| POST | `/academy/manage/courses/{course}/thumbnail` | Upload thumbnail (JPG/PNG/WEBP, max 4 MB) |
| POST | `/academy/manage/courses/{course}/announcements` | Announce to enrolled students (notifies each) |
| POST | `/academy/manage/courses/{course}/sections` | Create section |
| PATCH / DELETE | `/academy/manage/sections/{section}` | Update / delete section |
| POST | `/academy/manage/sections/{section}/lessons` | Create lesson (`text`/`image`/`video`/`resource`; multipart) |
| PATCH / DELETE | `/academy/manage/lessons/{lesson}` | Update / delete lesson |
| POST | `/academy/manage/lessons/{lesson}/image` | Upload lesson image (max 4 MB) |
| POST | `/academy/manage/lessons/{lesson}/resource` | Upload downloadable file (PDF/Office/ZIP/TXT/image, max 4 MB) |

#### Quizzes — student

| Method | Path | Description |
|---|---|---|
| GET | `/quizzes/categories` | Quiz categories |
| GET | `/quizzes` | Published quizzes (`q`, `category`, pagination) |
| GET | `/quizzes/{slug}` | Published quiz with questions and options **without** correct answers or explanations. Drafts return 404 to non-managers |
| POST | `/quizzes/{slug}/attempts` | Start (or resume) an attempt; enforces published state, availability window and attempt limit |
| GET | `/quizzes/attempts/{attempt}` | Own attempt: in-progress questions without answers; submitted attempt with full review |
| POST | `/quizzes/attempts/{attempt}/submit` | Submit answers; **backend-only grading**; ignores any client-supplied score; returns review |
| GET | `/quizzes/my/attempts` | Attempt history (submitted) |
| GET | `/quizzes/my/stats` | Attempt count, average, best, pass rate |

Submit body:

```json
{
  "answers": [
    { "question_id": 1, "option_ids": [3] },
    { "question_id": 2, "option_ids": [6, 8] }
  ]
}
```

#### Quizzes — management (`quizzes.manage`, owner-scoped; `quizzes.manage_all` for Admin/Super Admin)

| Method | Path | Description |
|---|---|---|
| GET | `/quizzes/manage/quizzes` | Own (or all) quizzes incl. drafts |
| POST | `/quizzes/manage/quizzes` | Create quiz (draft) |
| GET / PATCH / DELETE | `/quizzes/manage/quizzes/{quiz}` | Read / update / delete quiz |
| POST | `/quizzes/manage/quizzes/{quiz}/publish` | Publish (validates questions/options/correct answers) |
| POST | `/quizzes/manage/quizzes/{quiz}/unpublish` | Move to draft |
| POST | `/quizzes/manage/quizzes/{quiz}/questions` | Add question with options (`single` = exactly one correct, `multiple` = at least one correct) |
| PATCH / DELETE | `/quizzes/manage/questions/{question}` | Update (options upserted/deleted safely) / delete question |
| GET | `/quizzes/manage/quizzes/{quiz}/stats` | Attempt stats (average, highest, lowest, pass rate) |

#### Community

| Method | Path | Description |
|---|---|---|
| GET | `/community/categories` | Community categories |
| GET | `/community/posts` | Feed (`q`, `category`, `sort=latest\|popular`, pagination). Moderators may pass `include_hidden=1` or `status` |
| POST | `/community/posts` | Create post (multipart optional `image` JPG/PNG/WEBP max 4 MB). Sanitised |
| GET | `/community/posts/{post}` | Post detail (hidden posts: owner/moderators only) |
| PATCH | `/community/posts/{post}` | Edit own post |
| DELETE | `/community/posts/{post}` | Delete own post (or moderator) |
| POST / DELETE | `/community/posts/{post}/image` | Upload / remove own post image |
| POST / DELETE | `/community/posts/{post}/like` | Like / unlike (idempotent counts) |
| GET | `/community/posts/{post}/comments` | Comments (hidden excluded for non-moderators) |
| POST | `/community/posts/{post}/comments` | Add comment |
| PATCH / DELETE | `/community/comments/{comment}` | Edit own / delete own or as moderator |
| POST | `/community/reports` | Report post/comment (`reportable_type`, `reportable_id`, `reason`, `details`) |

#### Administration (permission middleware / policy enforced)

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/admin/overview` | `admin.dashboard.view` | Users, account types, roles, verification, academy, quiz, moderation stats + recent audit |
| GET | `/admin/users` | `users.view` | Search/filter users (`q`, `role`, `account_type`, `status`, `verification_status`, pagination) |
| PATCH | `/admin/users/{user}/role` | `users.manage_roles` | Assign role with escalation guards |
| PATCH | `/admin/users/{user}/verification` | `users.verify_professional` | Approve/reject professional verification (notifies user) |
| PATCH | `/admin/users/{user}/status` | `users.manage_status` | Suspend/reactivate account (guards: self, admins, last active Super Admin; revokes sessions) |
| GET | `/admin/verifications` | `users.verify_professional` | Verification queue (`status` default `pending`, pagination) |
| GET | `/admin/roles` | `roles.view` | Roles and permissions |
| GET | `/admin/audit-logs` | `audit_logs.view` | Audit log (`action` prefix, `user_id`, pagination) |
| GET | `/admin/moderation/reports` | `community.moderate` | Reports queue (`status`, pagination) |
| PATCH | `/admin/moderation/reports/{report}` | `community.moderate` | Mark `reviewed` / `dismissed` / `actioned` with note |
| POST | `/admin/moderation/posts/{post}/hide` · `/restore` | `community.moderate` | Hide/restore post; records action, audit and notifies author |
| POST | `/admin/moderation/comments/{comment}/hide` · `/restore` | `community.moderate` | Hide/restore comment |
| GET | `/admin/moderation/actions` | `community.moderate` | Moderation action log |

### Profile fields

`PATCH /api/v1/profile` accepts: `full_name`, `username` (3–30, lowercase letters/numbers/`.`/`_`/`-`, unique),
`bio` (≤500), `professional_title` (≤120), `university`, `academic_year` (students),
`graduation_year` (1950–next year), `specialisation`, `qualifications`, `country`, `city`,
`contact_email`, `contact_phone`, `show_contact_email`, `show_contact_phone`.
`account_type`, `roles`, `permissions`, `status`, `email`, `verification_status` are **not**
accepted from this endpoint (mass-assignment protected). Editing professional fields of a verified
profile returns it to `pending` review.

### Quiz grading rules

- `single`: correct only when exactly one option is selected and it is the single correct option.
- `multiple`: correct only when the selected set exactly equals all correct options (partial selection scores 0).
- Points per question are defined on the question; percentage = `round(score / max_score * 100, 2)`;
  pass = `percentage >= pass_score`.
- Time limit is enforced server-side: an attempt submitted after its limit is marked `timed_out` (still graded).
- A submitted attempt cannot be submitted again (`409`).

## Example requests

```bash
# CSRF cookie + login (cookie jar)
curl -c jar.txt http://localhost:3000/sanctum/csrf-cookie
curl -b jar.txt -c jar.txt -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -H "X-XSRF-TOKEN: $(grep XSRF-TOKEN jar.txt | awk '{print $7}' | python3 -c 'import sys,urllib.parse;print(urllib.parse.unquote(sys.stdin.read().strip()))')" \
  -d '{"email":"student@example.com","password":"Dentora!2026Secure"}'

# Health check (no environment/secret details)
curl http://localhost:8000/api/v1/health
# {"success":true,"message":null,"data":{"status":"ok","service":"dentora-api","version":"1.0.0-phase02","database":"ok","timestamp":"..."},"meta":{}}
```
