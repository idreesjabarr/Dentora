# DENTORA — Phase 03 Security & Privacy

## Authorization (backend enforced)
- Policies: `ClinicalCasePolicy` (view, update, delete, submit, archive, manageMedia,
  review, publish, assignReviewer, moderateComments, manageTaxonomy) and
  `ClinicalCaseCommentPolicy` (update/delete/moderate). Every controller mutation goes
  through a policy or `Gate::forUser(...)->authorize(...)`; route middleware
  (`permission.any:...`) is a second layer, never the only check.
- Reviewer scoping: instructors may only review cases whose specialty matches their
  profile specialisation or where they are explicitly assigned. Administrators
  (`cases.manage_all` / `cases.publish`) have broader access.
- No self-review / self-publish: `review()` and `publish()` return false when the case
  author is the caller, even for super admins.
- Authorship: only `cases.author` (or students when the admin setting is enabled) can
  create cases; ownership is checked on update/delete/media/steps/archive.
- IDOR: nested resources (steps, images, comments, reports) are validated against their
  parent case/comment; foreign IDs return 404/422/403. Comments cannot be edited/deleted by
  others; replies must reference a comment in the same case.
- Privilege escalation: authoring updates ignore `status`/`is_featured` (is_featured only
  for managers); transition endpoints validate the current status; publish requires
  `cases.publish` and an approved case.

## Input validation & output safety
- Form Requests validate every payload (lengths, enum values, array sizes, existing FKs);
  service layer re-validates business rules (required sections, media limits, ownership).
- Rich text is sanitised on write **and** re-sanitised in API Resources using
  `App\Support\HtmlSanitizer`: DOM allowlist (`p, br, strong, b, em, i, u, s, h2–h4, ul,
  ol, li, blockquote, a, code, pre, hr, span, sub, sup`), all attributes stripped except
  `href/target/rel` on anchors, URLs restricted to `http(s)://`, `mailto:` and `/`
  (javascript:, data: and obfuscated schemes rejected), scripts/styles/iframes/objects/
  SVG/forms removed with content, event handlers and inline styles removed.
- Plain-text fields (titles, captions, comments, report details, descriptions) are stripped
  of tags and control characters; React escapes them on render.
- Mass-assignment protection: explicit fillable lists; counters not author-writable.
- SQL: Eloquent/parameter binding; LIKE search escapes `%` and `_`.
- Validation errors return 422 with field details; unexpected errors do not leak traces in
  production (`APP_DEBUG=false`).

## File upload & private media
- Extension-independent MIME detection (`finfo`) + `mimes` rule + `getimagesize`; only
  JPEG/PNG/WebP; max 8 MB; 40 images per case; dimension cap 8000 px.
- Every accepted image is decoded and re-encoded with GD (strips EXIF/XMP/IPTC and any
  appended payload), stored under a random UUID name on the private clinical disk; a JPEG
  thumbnail (≤900 px) is generated. Original filenames and paths are never exposed.
- Clinical files are never placed on the public disk or `/storage` route. They are streamed
  through `/api/v1/cases/{case}/images/{image}/file|thumbnail`, which checks case visibility
  and refuses removed images; headers include `Cache-Control: private`, `nosniff`, and
  `Content-Disposition: inline` with a UUID filename.
- `SecurityHeaders` preserves image content types for streamed binary responses while
  keeping JSON content type on all other API responses.
- Admin media removal deletes both original and thumbnail files, marks the record removed
  with `removed_by`/`removed_at`, clears caption/description, and records a moderation
  action + audit log.

## CSRF, sessions, rate limits
- Auth remains Sanctum stateful SPA via the same-origin proxy; all state-changing requests
  need the CSRF token (frontend `ensureCsrf()`/`X-XSRF-TOKEN`), verified by the existing
  proxy/E2E suites.
- Rate limiters added: `case-upload` 30/min, `case-submit` 20/min, `case-comment` 20/min,
  `case-report` 10/min, `case-view` 60/min (all keyed by user or IP), on top of the global
  `api` limiter (90/min) and existing auth/community limiters. Verified by test (429 after
  20 comments in a minute).

## Patient privacy
- The platform is educational only: no patient records, no patient registration, no
  identifiable patient data fields. Case authoring warns authors (chief complaint and
  history hints), and a mandatory consent declaration (stored with timestamp and enforced
  before submission and publication) confirms the right to share and the absence of
  identifiers. Comments and history explicitly instruct anonymisation.
- Administrators can remove any clinical media or comment (hide/restore/remove) and see
  reported content in the clinical moderation dashboard.
- No automatic facial recognition or external image-processing service is used; all image
  processing happens locally with GD.
- Note: a consent checkbox does not replace institutional or legal consent — this is
  stated in the UI and in the limitations document.

## Auditing
- Every lifecycle transition, publication, review note, reviewer assignment, comment
  deletion, moderation action, media removal, taxonomy change and settings change writes an
  `audit_logs` row (existing `AuditService`) and/or a `clinical_case_reviews` row and/or a
  `moderation_actions` row.
- Review internal notes are filtered from author-facing history responses.

## Verified in automated tests
- 45 Phase 03 PHPUnit tests cover unauthorized access, ownership, IDOR attempts,
  unauthorized publication/privilege escalation, self-review/self-publish, malicious HTML /
  XSS payloads, invalid/oversized MIME uploads, private media access (guest/other user),
  media removal file deletion, comment moderation, rate limiting, pagination and filters.
  See `PHASE_03_TEST_RESULTS.md`.
