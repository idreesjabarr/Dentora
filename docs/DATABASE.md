# Database schema and migrations

PostgreSQL. Migrations are additive: Phase 02 adds five new migrations and never alters or
drops Phase 01 tables. All foreign keys, unique constraints, indexes and timestamps are declared
in the migrations and all `down()` methods are reversible.

## Migrations (15, run in order)

| # | Migration | Purpose |
|---|---|---|
| 1 | `0001_01_01_000000_create_users_table` | users, password_reset_tokens, sessions |
| 2 | `0001_01_01_000001_create_cache_table` | cache, cache_locks |
| 3 | `0001_01_01_000002_create_jobs_table` | jobs, job_batches, failed_jobs |
| 4 | `2026_12_18_120000_create_rbac_tables` | roles, permissions, permission_role, role_user |
| 5 | `2026_12_18_120100_create_user_profiles_table` | user_profiles |
| 6 | `2026_12_18_120200_create_user_language_preferences_table` | user_language_preferences |
| 7 | `2026_12_18_120300_create_account_verification_states_table` | account_verification_states |
| 8 | `2026_12_18_120400_create_auth_events_table` | auth_events |
| 9 | `2026_12_18_120500_create_audit_logs_table` | audit_logs |
| 10 | `2026_12_18_124052_create_personal_access_tokens_table` | Sanctum tokens |
| 11 | `2026_12_18_130000_add_phase02_fields_to_user_profiles_table` | Profile management fields (Phase 02) |
| 12 | `2026_12_18_130100_create_academy_tables` | Academy (Phase 02) |
| 13 | `2026_12_18_130200_create_quiz_tables` | Quizzes (Phase 02) |
| 14 | `2026_12_18_130300_create_community_tables` | Community + moderation (Phase 02) |
| 15 | `2026_12_18_130400_create_notifications_table` | Laravel database notifications |

## Phase 01 tables (unchanged)

`users` (id, name, email unique, email_verified_at, password, account_type, status, last_login_at, timestamps) ·
`user_profiles` (1–1 with users) · `user_language_preferences` (1–1) · `account_verification_states` (1–1) ·
`roles` / `permissions` / `permission_role` / `role_user` (6 roles, 12 permissions after Phase 02) ·
`auth_events` · `audit_logs` · framework tables (`cache`, `cache_locks`, `jobs`, `job_batches`,
`failed_jobs`, `sessions`, `password_reset_tokens`, `personal_access_tokens`).

### `user_profiles` — Phase 02 additions

| Column | Type | Notes |
|---|---|---|
| `username` | varchar(40) nullable, **unique** | Lowercase handle used by `/u/{username}` public profile |
| `professional_title` | varchar(120) nullable | e.g. Lecturer, General dentist |
| `bio` | text nullable | About text |
| `graduation_year` | smallint nullable, indexed | Graduation information |
| `contact_email` | varchar(120) nullable | Public contact email (shown only if `show_contact_email`) |
| `contact_phone` | varchar(30) nullable | Public contact phone (shown only if `show_contact_phone`) |
| `show_contact_email` | boolean default false | Privacy control |
| `show_contact_phone` | boolean default false | Privacy control |
| `specialisation` | varchar(120), indexed (existing) | Dental specialty |

Verification status is manual (`unverified → pending → verified/rejected`); there is no automatic badge.

## Phase 02 tables

### Academy

- **`course_categories`** — id, `slug` unique, `name_ku/ar/en`, `position` (indexed), timestamps. Seeded: 6 categories.
- **`courses`** — id, `category_id` → course_categories (nullOnDelete), `instructor_id` → users (nullOnDelete),
  title, `slug` unique, summary, description, thumbnail_path, level (`beginner|intermediate|advanced`),
  `status` (`draft|published`, indexed), `published_at`, timestamps.
  Indexes: `(status, published_at)`, `(category_id, status)`, `(instructor_id, status)`.
- **`course_sections`** — id, `course_id` → courses (cascade), title, description, position, timestamps.
  Index `(course_id, position)`.
- **`course_lessons`** — id, `course_id` → courses (cascade), `section_id` → course_sections (cascade),
  title, `content_type` (`text|image|video|resource`), body, image_path, video_url, resource_path,
  resource_name, duration_minutes, position, timestamps. Indexes `(course_id, position)`, `(section_id, position)`.
- **`course_enrollments`** — id, `course_id` → courses (cascade), `user_id` → users (cascade),
  status (`active|completed`), enrolled_at, completed_at, timestamps.
  **Unique `(course_id, user_id)`**, index `(user_id, status)`.
- **`lesson_progress`** — id, `lesson_id` → course_lessons (cascade), `course_id` → courses (cascade),
  `user_id` → users (cascade), completed_at, timestamps. **Unique `(user_id, lesson_id)`**,
  index `(user_id, course_id)`.
- **`course_announcements`** — id, `course_id` → courses (cascade), `author_id` → users (nullOnDelete),
  title, body, timestamps. Index `(course_id, created_at)`.

### Quizzes

- **`quiz_categories`** — id, `slug` unique, `name_ku/ar/en`, `position`, timestamps. Seeded: 5 categories.
- **`quizzes`** — id, `category_id` → quiz_categories (nullOnDelete), `creator_id` → users (nullOnDelete),
  title, `slug` unique, description, `time_limit_minutes` nullable, `pass_score` (0–100, default 60),
  `max_attempts` nullable, `shuffle_questions` boolean, `status` (`draft|published`, indexed),
  `available_from`, `available_until`, `published_at`, timestamps.
  Indexes `(status, category_id)`, `(creator_id, status)`.
- **`quiz_questions`** — id, `quiz_id` → quizzes (cascade), question, `type` (`single|multiple`),
  explanation, points (default 1), position, timestamps. Index `(quiz_id, position)`.
- **`quiz_options`** — id, `question_id` → quiz_questions (cascade), option_text, `is_correct` boolean,
  position, timestamps. Index `(question_id, position)`.
- **`quiz_attempts`** — id, `quiz_id` → quizzes (cascade), `user_id` → users (cascade),
  started_at, submitted_at nullable, `status` (`in_progress|submitted`, indexed), score, max_score,
  percentage decimal(5,2), passed boolean, timed_out boolean, time_spent_seconds, timestamps.
  Indexes `(quiz_id, user_id)`, `(user_id, status, submitted_at)`.
- **`quiz_answers`** — id, `attempt_id` → quiz_attempts (cascade), `question_id` → quiz_questions (cascade),
  `selected_options` json, is_correct boolean, points_awarded, answered_at, timestamps.
  **Unique `(attempt_id, question_id)`**.

### Community & moderation

- **`community_categories`** — id, `slug` unique, `name_ku/ar/en`, `position`, timestamps. Seeded: 5 categories.
- **`posts`** — id, `user_id` → users (cascade), `category_id` → community_categories (nullOnDelete),
  body text, image_path, `status` (`published|hidden`, indexed), edited_at,
  likes_count, comments_count, timestamps.
  Indexes `(status, created_at)`, `(user_id, created_at)`, `(category_id, status)`.
- **`comments`** — id, `post_id` → posts (cascade), `user_id` → users (cascade), body,
  `status` (`published|hidden`, indexed), edited_at, timestamps.
  Indexes `(post_id, created_at)`, `(user_id, created_at)`.
- **`post_likes`** — id, `post_id` → posts (cascade), `user_id` → users (cascade), timestamps.
  **Unique `(post_id, user_id)`**.
- **`content_reports`** — id, `reporter_id` → users (nullOnDelete), `post_id` → posts (cascade, nullable),
  `comment_id` → comments (cascade, nullable), `reason` (`spam|abuse|inappropriate|misinformation|other`),
  details, `status` (`open|reviewed|dismissed|actioned`, indexed), `reviewed_by` → users (nullOnDelete),
  reviewed_at, resolution_note, timestamps. Indexes `(status, created_at)`, `post_id`, `comment_id`.
- **`moderation_actions`** — id, `moderator_id` → users (nullOnDelete), action, target_type, target_id,
  `target_user_id` → users (nullOnDelete), `report_id` → content_reports (nullOnDelete), reason,
  metadata json, created_at. Indexes `(target_type, target_id)`, `created_at`.

### Notifications

- **`notifications`** — Laravel database notifications: `id` uuid primary, `type`,
  `notifiable_type` + `notifiable_id` (morphs), `data` text (JSON: kind, title, body, url, params),
  `read_at` nullable, timestamps. Index `(notifiable_type, notifiable_id, read_at)`.

## Relationships

- User 1–1 UserProfile, UserLanguagePreference, AccountVerificationState; User N–N Role.
- User 1–N Course (instructor), CourseEnrollment, LessonProgress, Quiz (creator), QuizAttempt,
  Post, Comment, PostLike; User hasMany notifications.
- Course N–1 CourseCategory, N–1 User (instructor); 1–N CourseSection, CourseLesson,
  CourseEnrollment, CourseAnnouncement.
- CourseSection 1–N CourseLesson; CourseLesson 1–N LessonProgress.
- Quiz N–1 QuizCategory, N–1 User (creator); 1–N QuizQuestion, QuizAttempt.
- QuizQuestion 1–N QuizOption; QuizAttempt 1–N QuizAnswer; QuizAttempt N–1 Quiz, N–1 User.
- Post N–1 User (author), N–1 CommunityCategory; 1–N Comment, PostLike; 1–N ContentReport.
- Comment N–1 Post, N–1 User (author); 1–N ContentReport.
- ContentReport N–1 reporter/reviewer (users), optional post/comment.
- ModerationAction N–1 moderator (user), targetUser (user), report.

## Safe-delete behaviour

- Deleting a user cascades their enrollments, progress, attempts, answers, posts, comments, likes
  and notifications; authored audit entries and reports are preserved with `nullOnDelete`.
- Deleting a course cascades sections, lessons, enrollments, progress, announcements and its
  uploaded files; deleting a quiz cascades questions, options, attempts and answers.
- Deleting a post cascades comments, likes and reports; deleting a comment cascades its reports.
- Deleting a category sets the related `category_id` to null (`nullOnDelete`) — content is preserved.

## Useful commands

```bash
php artisan migrate                          # apply pending migrations (Phase 02 adds 5)
php artisan migrate --force                  # production (Render)
php artisan migrate:rollback --step=5        # roll back the five Phase 02 migrations
php artisan migrate:fresh --seed             # local reset + roles/permissions/categories
php artisan db:seed --class=DatabaseSeeder   # idempotent permissions, roles, categories
```

`DatabaseSeeder` is idempotent (`updateOrCreate` / `sync`) and seeds all 12 permissions,
6 roles, 6 course categories, 5 quiz categories and 5 community categories in ku/ar/en.
