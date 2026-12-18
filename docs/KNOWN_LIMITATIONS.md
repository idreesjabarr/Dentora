# Known limitations and unresolved items (Phase 02)

## Scope boundaries (by design)
- **No Phase 03 modules**: no AI assistant, no 3D anatomy, no patient records, no payments or
  subscriptions, no appointment booking, no advanced clinic management, no private messaging.
- Academy and quizzes are free/open to authenticated members; there is no payment or subscription
  gate.
- Notifications are in-app database notifications only (no email/push delivery for Phase 02 events).
- Community supports text posts with one image, comments, likes and reports; no threads, mentions,
  hashtags, polls or direct messages.
- Quizzes support single-choice and multiple-choice (exact-match) questions only; no free-text,
  matching, image-upload or partial-credit questions.
- Courses do not support video upload/hosting (only validated external http/https links) or live
  sessions.

## Free-hosting / storage limitations
- On Render's free tier the local disk is ephemeral. Avatars, course thumbnails, lesson images and
  community post images should use `AVATAR_DISK=s3` (any S3-compatible bucket) for durability.
  Downloadable lesson resources default to the private local disk (`RESOURCES_DISK=local`) and will
  be lost on redeploy unless object storage is configured for them in a later phase; documented in
  `DEPLOYMENT.md`.
- Netlify functions have a request body limit (~6 MB), so uploads are capped at 2 MB for avatars
  and 4 MB for images/resources. Larger resources would require direct-to-storage uploads.
- Playwright E2E depends on sandbox Chrome; Windows beginners use the documented manual steps.
- No Docker image build or live Netlify/Render/Neon deployment was executable in the sandbox.

## Functional limits
- Username is optional; public profile pages exist once a username is chosen. No username-change
  history/cooldown.
- Course progress is lesson-completion based; there are no graded course assignments or
  certificates.
- Quiz time limit is enforced client-side for UX (countdown/auto-submit) and server-side when
  grading (attempt marked `timed_out` if submitted late) — an expired attempt is still accepted and
  graded rather than auto-expired at zero.
- Shuffle-questions is stored and editable but not yet applied to attempt ordering.
- A quiz in progress can be resumed after the time limit; the remaining timer shows 0 and
  submission marks it timed out.
- Community reports have a single open report per user per target; there is no appeal workflow or
  automated spam detection.
- Notification titles/bodies are stored in English with structured `kind`/`params` for UI
  translation; translated notification body text is not stored per locale.
- Profile completion is a checklist indicator only; incomplete profiles are not blocked from using
  the platform.
- Admin overview is read-only analytics; there is no CSV/PDF export.

## Security / deployment items before public launch
- SMTP provider and verified sender domain must be configured for real email delivery.
- External security review/penetration test and accessibility audit have not been performed.
- Terms of service, privacy policy and community guidelines pages should be reviewed for the target
  jurisdictions (Iraq / Kurdistan Region) before public community launch.
- Rate limits are application-level (Laravel cache); distributed rate limiting depends on the
  production cache store (database cache configured).
- Profanity/abuse filtering is basic sanitisation + manual moderation; no automated content
  classification in Phase 02.

## Not verified in this environment
- Live Netlify/Render/Neon deployment, real SMTP, real S3 bucket, Docker image build.
- Real mobile browsers/devices and Safari/Firefox rendering (Chromium headless was used).
- Native-speaker review of all Kurdish/Arabic strings and screen-reader testing.
