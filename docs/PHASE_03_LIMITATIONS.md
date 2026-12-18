# DENTORA — Phase 03 Limitations & Notes

## Scope decisions (intentional)
- Phase 03 is an educational case library, **not** a patient-record system: there are no
  patient registrations, medical histories, appointments, billing or identifiable patient
  fields. Urging authors to anonymise content and the consent declaration are aids, not a
  substitute for institutional/legal consent processes.
- Phase 04 modules were not started.
- No facial recognition, no automatic redaction, and no third-party image-processing
  service (explicitly out of scope).
- Clinical content translation is authored by people. Titles/summaries can be written in
  any of ku/ar/en; clinical section bodies are stored in the authored language and are not
  machine-translated. Interface chrome is fully translated in all three languages.
- References accept label/citation/URL only; no DOI lookup or validation service is
  called, and nothing is auto-generated (no fabricated references or DOIs).

## Technical limitations
- Rich-text editor is a lightweight built-in `contentEditable` editor (bold, italic,
  H2/H3, paragraph, lists, links, plain-text paste). It does not have a table tool or image
  embedding inside text (images are attached to the case/step separately). All HTML is
  sanitised by an allowlist on the backend.
- Clinical images are re-encoded with GD to JPEG/PNG/WebP; EXIF/metadata is stripped by the
  re-encode. Thumbnails are always JPEG (transparent PNG backgrounds become white).
- Animated GIF/SVG and other formats are rejected by design for safety.
- The `clinical_case_view_events` table grows with traffic; deduplication is per viewer
  per 6 hours. No pruning job is included (can be added with a schedule later).
- View counts are denormalised into `clinical_cases.views_count` inside the same
  transaction; popular ordering uses that counter (real data, no seeded numbers).
- Instructor reviewer scope uses the profile `specialisation` free-text field (case-
  insensitive substring match against specialty labels) or explicit assignment. There is
  no separate instructor-to-specialty mapping table.
- Reviewer assignment is add-only in the UI (no unassign button); administrators can rely
  on `cases.manage_all` to act on any case.
- Notifications are in-app database notifications only (no email notifications for case
  events), matching Phase 02's notification infrastructure.
- Search uses ILIKE/LIKE matching on indexed/plain columns; it is not a full-text search
  engine. Very large libraries may eventually want PostgreSQL `tsvector` indexes.
- Admin analytics time series cover the last 6 months; turnaround averages exclude cases
  without both timestamps.
- The admin media removal keeps the database row (marked `removed`) for audit purposes
  while deleting the files; it is not reversible.
- The public library pages are client-rendered (same pattern as Phase 02 Academy); no
  SSR/SEO metadata is generated per case beyond the app shell.

## Verification gaps (not executed here)
- No Docker build (no Docker daemon in the sandbox); Dockerfile/render.yaml changes are
  additive env vars only.
- No live deployment on Netlify / Render / Neon (no provider credentials).
- Real SMTP and a real S3-compatible bucket were not exercised end-to-end — the private
  local disk and `Storage` abstraction were used in tests (an S3 disk uses the same
  `Storage::disk(config('filesystems.clinical_disk'))` API).
- Physical mobile devices, Safari/iOS, screen-reader testing, and external accessibility
  or penetration testing were not performed. Automated checks cover 360/768/1280 px
  overflow, RTL/LTR rendering, keyboard-accessible dialogs/gallery and security tests for
  the main abuse cases listed in the test results.
- Browser E2E relies on local PHP/Next servers and Chrome; it is not wired into CI.
