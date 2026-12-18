# DENTORA — Phase 03 Deployment & Migration Guide

Phase 03 keeps the Phase 01.1 free-hosting architecture: Netlify (Next.js frontend),
Render Docker (Laravel API) and Neon PostgreSQL, with the same-origin proxy
(`/api/*`, `/sanctum/csrf-cookie`, `/storage/*`).

## New environment variables
| Variable | Where | Value |
|---|---|---|
| `CLINICAL_MEDIA_DISK` | Render API | `s3` in production (private clinical images on an S3-compatible bucket); `local` only for local/dev or ephemeral demos |
| `CASE_STUDENT_AUTHORING` | Render API | `false` (default). Can also be changed at runtime in Admin → Clinical education → Publication settings |
| `APP_VERSION` | Render API | `1.0.0-phase03` (optional) |

Reuse the existing S3-compatible credentials already configured for `AVATAR_DISK=s3`
(`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_BUCKET`,
`AWS_ENDPOINT`, `AWS_URL`, `AWS_USE_PATH_STYLE_ENDPOINT`). The clinical disk is private:
do not make the bucket public; files are streamed through the authorised API route.
Netlify needs no new variables (same-origin proxy unchanged).

## Deployment steps
1. **Backup** the Neon database (branch/snapshot) before migrating.
2. **Deploy backend** with the new source. On Render the start script runs
   `php artisan migrate --force`; otherwise run it once after deploy:
   ```bash
   php artisan migrate --force
   php artisan db:seed --force     # idempotent — adds the 14 specialties, 4 categories, 12 tags
   php artisan config:cache && php artisan route:cache && php artisan view:cache
   ```
   Two new migrations run: `create_platform_settings_table` and
   `create_clinical_education_tables`. No existing table is altered or dropped.
3. **Verify** `GET https://<api>/api/v1/health` and `GET .../api/v1/cases/specialties`
   (should list 14 specialties).
4. **Deploy frontend** on Netlify (same build command). New routes are static/SSR App Router
   pages — no redirect rules needed beyond the existing proxy.
5. **Smoke test** in production:
   - `/cases` landing loads featured/recent/popular and specialties;
   - `/cases/browse` search + filters + pagination work;
   - as a dentist: create a draft, upload an image, submit;
   - as instructor: review queue shows the case (specialty match or assignment), approve;
   - as admin: publish, open `/cases/{id}` as guest, confirm image loads and fullscreen
     viewer works;
   - bookmark, comment, report, moderation hide; `/admin/cases/analytics` shows real data.
6. **Storage check**: confirm `CLINICAL_MEDIA_DISK=s3` by uploading an image and checking
   the bucket (private, `clinical/{caseId}/...`) and by re-serving after a Render restart.

## Rollback
- Application rollback: redeploy the previous Render + Netlify release (Phase 02). The new
  tables are additive, so the old code runs unchanged against the migrated database.
- Database rollback (only if you also need to remove the Phase 03 tables):
  ```bash
  php artisan migrate:rollback --step=2
  ```
  This drops the 14 clinical/education tables and `platform_settings` (verified reversible)
  and leaves all Phase 01/02 data intact. Clinical images in object storage are not deleted
  by the rollback; remove the `clinical/` prefix manually if required.

## Operational notes
- Render's free instance has an ephemeral disk — keep `CLINICAL_MEDIA_DISK=s3` so clinical
  images and thumbnails persist and are served from the bucket.
- Reviewers need a `specialisation` in their profile (or an explicit assignment) to see
  cases in their queue; administrators can assign reviewers from the review page.
- Redis/queue is not used; notifications are database notifications (in-app) like Phase 02.
- No new scheduled jobs or cron entries are required.
