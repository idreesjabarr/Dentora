# DENTORA — Phase 03 Architecture

## Layers (unchanged stack)
- **Frontend**: Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4, same-origin
  proxy (`/api/*`, `/sanctum/csrf-cookie`, `/storage/*`). New shared components live in
  `frontend/src/components/cases/`: `CaseCard` (+ status/difficulty badges), `CaseBody`,
  `CaseGallery`, `CaseDiscussion` (with `ReportPanel`), `RichText`, `RichTextEditor`,
  `CaseWizard`. Public pages live under `src/app/cases/`, authenticated pages under
  `src/app/dashboard/{cases,review,saved-cases}`, admin pages under `src/app/admin/cases/`.
- **API client**: `casesApi`, `caseAuthoringApi`, `caseReviewApi`, `caseModerationApi`,
  `caseAdminApi` in `src/lib/api.ts`; types in `src/lib/types.ts`; all new UI strings in
  `src/i18n/{ku,ar,en}.ts` under the `cases` namespace (parity enforced by TypeScript).
- **Backend**: Laravel 13 controllers in `app/Http/Controllers/Api/V1/Clinical/`, thin and
  delegating to service classes; Form Requests in `app/Http/Requests/Clinical/`; API
  Resources in `app/Http/Resources/ClinicalCase*Resource.php`; policies
  `ClinicalCasePolicy` and `ClinicalCaseCommentPolicy`; middleware `permission.any`
  (`EnsureAnyPermission`) for OR-style route guards.

## Services
| Service | Responsibility |
|---|---|
| `ClinicalCaseService` | Library queries/filters, featured/popular/recent, view tracking & dedup, authoring (draft/update/delete), media pipeline (GD re-encode + thumbnails + private disk), procedure steps, comments, reports, bookmarks, taxonomy reads |
| `ClinicalCaseWorkflowService` | Submission validation (configurable required sections), review transitions, publish/unpublish, archive/restore, reviewer assignment, review queue scoping, history, stats, clinical moderation (reports/comments), review notifications |
| `ClinicalCaseAdminService` | Analytics (real SQL aggregates), admin case list, featuring, media list/removal, specialty/category/tag CRUD & ordering, platform settings |
| `HtmlSanitizer` (support) | DOM allowlist sanitiser applied on write and again on output; plain-text stripper for titles, comments, reports |

## Case lifecycle
```
draft ──submit──▶ submitted ──start──▶ under_review ──approve──▶ approved ──publish──▶ published
  ▲                  │                       │  │                    │                    │
  │                  │                       │  └─reject──▶ rejected │                    └─archive──▶ archived
  │                  │                       └─request revision──▶ revision_requested      (author/admin)
  │                  └──────────(author resubmit)──────────▲         │
  └───────────────restore (author/admin)────────────────────────────── archived
```
- Author-editable only in `draft`, `revision_requested`, `rejected`.
- `submitted`/`under_review → revision_requested | rejected` require comment/reason.
- `approved → published` and `published → approved` (unpublish) require `cases.publish` and
  are refused on the reviewer's own case.
- Every transition appends a `clinical_case_reviews` row and an `audit_logs` entry.

## Permission matrix
| Capability | student | dentist/specialist | instructor | moderator | admin | super_admin |
|---|---|---|---|---|---|---|
| Browse/read published cases | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Bookmark / comment / report | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Author cases (`cases.author`) | setting* | ✓ | ✓ | – | ✓ | ✓ |
| Review cases (`cases.review`) | – | – | own specialty or assigned | – | ✓ | ✓ |
| Publish (`cases.publish`) | – | – | – | – | ✓ | ✓ |
| Manage all cases/media/reviewers (`cases.manage_all`) | – | – | – | – | ✓ | ✓ |
| Moderate comments/reports (`cases.moderate_comments`) | – | – | – | ✓ | ✓ | ✓ |
| Taxonomy & settings (`cases.manage_taxonomy`) | – | – | – | – | ✓ | ✓ |

\* Student authoring is disabled by default and controlled by the admin setting
(`allow_student_authoring`, also readable from `CASE_STUDENT_AUTHORING`).

## Reviewer scoping
`ClinicalCasePolicy::isAuthorizedReviewer` allows: administrators (`cases.manage_all` /
`cases.publish`), explicitly assigned reviewers (`clinical_case_reviewers`), and instructors
whose profile `specialisation` matches the case specialty label (ku/ar/en or slug,
case-insensitive substring match). Authors are never allowed to review their own case.

## Media storage design
1. Multipart upload (max 8 MB, 40 images per case) validated by Laravel rules.
2. Re-validation in the service: real MIME via `finfo`, `getimagesize`, dimension cap.
3. GD decodes the image, re-encodes JPEG/PNG/WebP (byte-level metadata stripped), builds a
   ≤900 px JPEG thumbnail.
4. Files stored at `clinical/{caseId}/{uuid}.{ext}` and `..._thumb.jpg` on
   `config('filesystems.clinical_disk')` (`CLINICAL_MEDIA_DISK`, default private `local`,
   `s3` in production).
5. Bytes are never exposed through `/storage/*`; `/api/v1/cases/{case}/images/{image}/file`
   and `/thumbnail` authorise with the case view policy, refuse removed images, and stream
   with `Cache-Control: private` and `nosniff`. `SecurityHeaders` preserves image content
   types for streamed binary responses.

## Frontend architecture notes
- `CaseBody` is shared by the public detail page, the wizard preview and the reviewer page
  so content is rendered identically everywhere.
- `CaseWizard` keeps all 12 steps in a single state machine, auto-saves before each step
  change, updates the URL with `history.replaceState` after the first save (so the address
  becomes the edit URL without losing the current step), and reloads steps/images from the
  server after mutations.
- `RichTextEditor` is a dependency-free `contentEditable` editor (bold, italic, H2/H3,
  paragraph, lists, links, plain-text paste). HTML is sanitised server-side; stored HTML is
  re-sanitised when resources are serialised.
- Loading, empty, error and success states exist on every page; skeletons on the library
  landing; dialogs are keyboard/ESC accessible; all pages pass 360/768/1280 overflow checks
  in ku/ar/en.
- Theory of "how to add a clinical section": extend the JSON fields in
  `ClinicalCase` + `UpdateCaseRequest`, sanitise in `ClinicalCaseService::updateCase`, render
  in `CaseBody`, add wizard field and dictionary keys in all three locales.

## Not changed
Authentication, Sanctum proxy, RBAC roles/permissions storage, users/profiles, Phase 02
academy/quiz/community/admin modules and their endpoints, deployment files (only additive
env vars were added).
