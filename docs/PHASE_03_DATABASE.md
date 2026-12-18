# DENTORA — Phase 03 Database Schema

Two reversible migrations were added (no changes to existing tables):

- `2026_12_18_140000_create_platform_settings_table.php`
- `2026_12_18_140100_create_clinical_education_tables.php`

## platform_settings
| Column | Type | Notes |
|---|---|---|
| key | varchar(120) PK | `cases.allow_student_authoring`, `cases.default_required_sections` |
| value | json nullable | |
| timestamps | | |

## clinical_specialties
`id`, `slug` unique, `name_ku/ar/en` (en required in validation), `description_ku/ar/en`,
`required_sections` json nullable (per-specialty publication requirements),
`position`, `is_active`, timestamps. Index `(is_active, position)`.
Seeded with the 14 specialties from the specification, trilingual.

## clinical_categories
`id`, `slug` unique, `name_ku/ar/en`, `description_ku/ar/en`, `position`, `is_active`,
timestamps. Index `(is_active, position)`. Seeded: Case Report, Clinical Review, Technique,
Educational Overview.

## clinical_tags + clinical_case_tag
`clinical_tags`: `id`, `slug` unique, `name_ku/ar/en`, timestamps.
`clinical_case_tag`: `clinical_case_id`, `clinical_tag_id`, timestamps, composite primary
key, both FKs `cascadeOnDelete`. Seeded with 12 educational tags.

## clinical_cases
Core: `id`, `author_id` FK users cascade, `specialty_id` FK `nullOnDelete`,
`category_id` FK `nullOnDelete`, `status` (draft/submitted/under_review/revision_requested/
approved/published/rejected/archived), `language` (ku/ar/en), `title_ku/ar/en`,
`summary_ku/ar/en`, `diagnosis`, `keywords`, `difficulty`,
rich text: `overview`, `chief_complaint`, `history`, `discussion`,
JSON: `examination`, `diagnostics`, `treatment_planning`, `outcome`, `learning_points`,
`references`,
`consent_confirmed`, `consent_confirmed_at`, `is_featured`,
counters `views_count`, `bookmarks_count`, `comments_count`,
timestamps `submitted_at`, `approved_at`, `published_at`, `archived_at`, `created_at`,
`updated_at`.
Indexes: `status`, `(status, published_at)`, `(specialty_id, status)`,
`(category_id, status)`, `(author_id, status)`, `(difficulty, status)`,
`(language, status)`, `(is_featured, status)`, `views_count`.

## clinical_case_steps
`id`, `clinical_case_id` FK cascade, `title`, `description`, `position`, timestamps.
Index `(clinical_case_id, position)`.

## clinical_case_images
`id`, `clinical_case_id` FK cascade, `step_id` FK clinical_case_steps `nullOnDelete`,
`path`, `thumbnail_path`, `media_type`, `caption`, `description`, `stage`, `position`,
`width`, `height`, `size_bytes`, `mime`, `status` (active/removed), `removed_by` FK users
`nullOnDelete`, `removed_at`, timestamps.
Indexes `(clinical_case_id, position)`, `(clinical_case_id, status)`, `step_id`.
Stored paths are UUID names on the private clinical disk; originals are never exposed.

## clinical_case_reviews (audit trail)
`id`, `clinical_case_id` FK cascade, `reviewer_id` FK users `nullOnDelete`, `action`
(indexed: submitted, resubmitted, review_started, revision_requested, approved, rejected,
published, unpublished, archived, restored_to_draft, internal_note, reviewer_assigned),
`from_status`, `to_status`, `comment`, `is_internal`, `created_at`.
Index `(clinical_case_id, created_at)`.

## clinical_case_reviewers (assignments)
`id`, `clinical_case_id`, `reviewer_id`, `assigned_by`, timestamps,
unique `(clinical_case_id, reviewer_id)`, index `reviewer_id`.

## clinical_case_bookmarks
`id`, `clinical_case_id` FK cascade, `user_id` FK cascade, timestamps,
unique `(clinical_case_id, user_id)`, index `(user_id, created_at)`.

## clinical_case_comments
`id`, `clinical_case_id` FK cascade, `user_id` FK cascade, `parent_id` FK self
`cascadeOnDelete` (one-level replies), `body` (plain sanitised text), `status`
(published/hidden/removed), `edited_at`, timestamps.
Indexes `(clinical_case_id, created_at)`, `(clinical_case_id, status)`,
`(user_id, created_at)`, `parent_id`.

## clinical_case_reports
`id`, `reporter_id` FK users `nullOnDelete`, `clinical_case_id` FK cases cascade nullable,
`comment_id` FK comments cascade nullable, `reason`, `details`, `status`
(open/reviewed/dismissed/actioned), `reviewed_by`, `reviewed_at`, `resolution_note`,
timestamps. Indexes `status`, `(status, created_at)`, case and comment ids.
(Clinical report ids are stored in `moderation_actions.metadata.case_report_id` because the
existing `moderation_actions.report_id` foreign key targets `content_reports`.)

## clinical_case_view_events
`id`, `clinical_case_id` FK cascade, `user_id` FK users `nullOnDelete`, `viewer_hash`
varchar(80, user id or HMAC of IP for guests), `created_at`.
Indexes `(clinical_case_id, created_at)`, `(user_id, created_at)`,
`(clinical_case_id, viewer_hash, created_at)`. Views are counted once per viewer per 6-hour
window; `clinical_cases.views_count` is incremented in the same transaction.

## Integrity & deletion rules
- Unique constraints: slugs, tag names (application-level duplicate check), bookmark
  `(case, user)`, reviewer `(case, reviewer)`.
- FKs never null-out required relations; deleting a case cascades steps/images/reviews/
  comments/bookmarks/tag links and view events (the service also deletes stored files).
- Deleting a specialty/category that is still referenced is refused (deactivate instead).
- Deleting a tag detaches it from cases inside a transaction.
- All state changes that span tables run inside `DB::transaction`.
- Indexes cover every common filter (status, specialty, category, author, difficulty,
  language, featured, views, dates) to keep list queries efficient.

## Seed data (idempotent `DatabaseSeeder::seedClinical`)
14 specialties, 4 categories, 12 tags — each with Kurdish, Arabic and English labels.
