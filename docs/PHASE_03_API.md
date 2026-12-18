# DENTORA — Phase 03 API Documentation

Base: `/api/v1`. All responses use the existing envelope
`{ success, message, data, meta }`; errors are `{ success:false, message, errors, error:{code,details}, meta }`
with codes `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`,
`TOO_MANY_REQUESTS`. SPA stateful Sanctum (cookies + CSRF) is unchanged; mutations through
the frontend call `/sanctum/csrf-cookie` first. Paginated responses carry
`meta: { current_page, last_page, per_page, total }`.

## Public library (optional session, `throttle:api`)
| Method | Path | Notes |
|---|---|---|
| GET | `/cases` | Published cases. Query: `q, specialty, category, difficulty, language, tag, author (name/username/id), date_from, date_to, sort=latest\|popular\|oldest\|discussed, page, per_page≤50, status*` (*non-published status only returns the caller's own cases, or all for managers; guests get an empty result) |
| GET | `/cases/featured` | Published `is_featured` cases (`limit`) |
| GET | `/cases/popular` | Published cases ordered by real `views_count` (>0) |
| GET | `/cases/recent` | Latest published |
| GET | `/cases/specialties` | Active specialties with published counts and multilingual labels |
| GET | `/cases/categories` | Active categories with counts |
| GET | `/cases/tags` | Tags with counts |
| GET | `/cases/{case}` | Detail. Published cases are public; unpublished only for author/reviewers/managers (others 404) |
| POST | `/cases/{case}/view` | Records a view (deduplicated per viewer per 6h), returns `{viewsCount}`. `throttle:case-view` |
| GET | `/cases/{case}/images/{image}/file` | Streams the image (authorised by case visibility, active images only) |
| GET | `/cases/{case}/images/{image}/thumbnail` | Streams the JPEG thumbnail |

## Authenticated (`auth:sanctum` + `active`)
### Authoring (all `/cases/manage/*`)
| Method | Path | Notes |
|---|---|---|
| GET | `/cases/me/submissions` | Own cases; filters `status, specialty, q`, paginated |
| GET | `/cases/me/stats` | Counts by status, views, bookmarks |
| GET | `/cases/me/bookmarks` | Saved published cases; `specialty, q`, paginated |
| GET | `/cases/me/recently-viewed` | Recently viewed published cases (`limit≤20`) |
| POST | `/cases` or `/cases/manage` | Create draft. Requires author permission (`cases.author`, or student when enabled) |
| GET | `/cases/manage/{case}` | Full detail for editing (author or viewer with permission) |
| PATCH | `/cases/manage/{case}` | Update draft/revision_requested/rejected (or any case for `cases.manage_all`). Rich text sanitised; `is_featured` only honoured for managers |
| DELETE | `/cases/manage/{case}` | Delete own draft (managers any case) |
| POST | `/cases/manage/{case}/submit` | Submit/resubmit; validates required sections + consent |
| POST | `/cases/manage/{case}/archive` | Archive (author or manager) |
| POST | `/cases/manage/{case}/restore` | Restore archived → draft |
| POST | `/cases/manage/{case}/images` | Upload image (multipart `image`, optional `media_type, caption, description, stage, step_id, position`). `throttle:case-upload` |
| PATCH | `/cases/manage/{case}/images/{image}` | Update metadata / step / position |
| DELETE | `/cases/manage/{case}/images/{image}` | Delete image and files |
| POST | `/cases/manage/{case}/images/reorder` | `{ ids: number[] }` must contain all case images |
| POST | `/cases/manage/{case}/steps` | Create step `{ title, description?, position? }` |
| PATCH | `/cases/manage/{case}/steps/{step}` | Update step |
| DELETE | `/cases/manage/{case}/steps/{step}` | Delete step (images keep existing, `step_id` nulled) |
| POST | `/cases/manage/{case}/steps/reorder` | `{ step_ids: number[] }` |

### Bookmarks, comments, reports
| Method | Path | Notes |
|---|---|---|
| POST/DELETE | `/cases/{case}/bookmark` | Save/unsave a published case → `{bookmarked, bookmarksCount}` |
| GET | `/cases/{case}/comments` | Top-level comments (paginated) with nested replies; moderator sees hidden/removed too |
| POST | `/cases/{case}/comments` | `{ body, parent_id? }`; plain text, replies flatten to one level. `throttle:case-comment` (20/min) |
| PATCH | `/cases/comments/{comment}` | Edit own comment |
| DELETE | `/cases/comments/{comment}` | Delete own comment (moderator delete records a moderation action) |
| POST | `/cases/reports` | `{ target_type: case\|comment, target_id, reason, details? }`. `throttle:case-report` (10/min) |
| GET | `/cases/{case}/history` | Review history: full for reviewers/managers, non-internal only for the author |

### Reviewer workflow (`permission.any: cases.review, cases.manage_all, cases.publish`)
| Method | Path | Notes |
|---|---|---|
| GET | `/cases/review` | Queue scoped to the caller's authorisation. Filters `status=pending\|all\|<status>, specialty, assigned=me, q`, paginated |
| GET | `/cases/review/stats` | Counts + `reviewedByMe`, `averageTurnaroundHours`, `canPublish` |
| GET | `/cases/review/{case}` | Full case + `reviewHistory` + `assignedReviewers` + permissions |
| POST | `/cases/review/{case}/start` | submitted → under_review |
| POST | `/cases/review/{case}/request-revision` | `{ comment }` required → revision_requested |
| POST | `/cases/review/{case}/approve` | `{ comment? }` → approved |
| POST | `/cases/review/{case}/reject` | `{ reason }` required → rejected |
| POST | `/cases/review/{case}/publish` | Requires `cases.publish`, case approved, caller is not the author |
| POST | `/cases/review/{case}/unpublish` | published → approved (`cases.publish`) |
| POST | `/cases/review/{case}/note` | `{ comment }` internal note (visible to reviewers only) |
| POST | `/cases/review/{case}/assign` | `{ reviewer_id }` (`cases.manage_all`) |

### Clinical moderation (`permission.any: cases.moderate_comments, cases.manage_all`)
| Method | Path | Notes |
|---|---|---|
| GET | `/cases/moderation/reports` | `status` filter, paginated |
| PATCH | `/cases/moderation/reports/{report}` | `{ status: reviewed\|dismissed\|actioned, resolution_note? }` |
| POST | `/cases/moderation/comments/{comment}/{hide\|restore\|remove}` | Optional `{ reason, report_id }`; `remove` clears the body |
| GET | `/cases/moderation/actions` | Clinical moderation action log |

### Clinical administration (`permission.any: cases.manage_taxonomy, cases.manage_all`)
| Method | Path | Notes |
|---|---|---|
| GET | `/cases/admin/stats` | Analytics: totals, byStatus, bySpecialty, 6-month publication & submission series, average review/submission-to-publish hours, mostViewed, topContributors, moderation summary |
| GET | `/cases/admin/cases` | All cases; filters `status, specialty, author, featured, q`, paginated |
| POST | `/cases/admin/cases/{case}/feature` | `{ is_featured }` (published only) |
| GET | `/cases/admin/media` | All images; filters `status, case_id, media_type`, paginated |
| DELETE | `/cases/admin/media/{image}` | `{ reason? }` marks removed, deletes files, logs moderation action |
| GET | `/cases/admin/reviewers` | Eligible reviewers (roles with `cases.review` / `cases.manage_all`) |
| GET/POST | `/cases/admin/specialties` | List (incl. inactive) / create (`name_en` required; optional ku/ar names, descriptions, slug, position, is_active, required_sections) |
| PATCH/DELETE | `/cases/admin/specialties/{specialty}` | Update / delete (refused with 422 when cases reference it) |
| POST | `/cases/admin/specialties/reorder` | `{ ids }` must match all specialties |
| GET/POST | `/cases/admin/categories` | Same pattern |
| PATCH/DELETE | `/cases/admin/categories/{category}` | |
| POST | `/cases/admin/categories/reorder` | |
| GET/POST | `/cases/admin/tags` | List with case counts / create (duplicate name or slug rejected 422) |
| PATCH/DELETE | `/cases/admin/tags/{tag}` | Update / delete (detaches from cases) |
| GET/PATCH | `/cases/admin/settings` | `allow_student_authoring`, `default_required_sections` |

## Example: create + submit a case
```bash
POST /api/v1/cases/manage
{ "language": "en", "title_en": "Four-canal mandibular molar", "specialty_id": 2 }
→ 201 { data: { id: 12, status: "draft", permissions: { canEdit: true, canSubmit: true, ... } } }
PATCH /api/v1/cases/manage/12
{ "overview": "<p>...</p>", "diagnostics": { "final_diagnosis": "...", "differential": ["..."] },
  "learning_points": ["..."], "consent_confirmed": true }
POST /api/v1/cases/manage/12/submit
→ 200 { data: { status: "submitted" } }   (422 VALIDATION_ERROR with `errors.sections` if a required section is missing)
```

## Dashboard & admin overview integration
- `GET /api/v1/dashboard` now includes `panels.student.clinical`,
  `panels.professional.clinical`, `panels.instructor.clinical` (role-scoped real data).
- `GET /api/v1/admin/overview` now includes `clinical` (totals, byStatus, bySpecialty,
  submission trends, moderation summary).
- Existing endpoints are unchanged; no breaking changes.
