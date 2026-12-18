# DENTORA — Phase 03 Windows Setup Guide

Everything from Phase 01/01.1/02 setup still applies; Phase 03 adds no new services. The
only extra PHP requirement is the `gd` extension (already needed by Phase 02 image
uploads) plus `fileinfo` and `exif`-free processing (GD re-encoding removes metadata).

## Prerequisites
1. **PostgreSQL 15+** — create databases `dentora` and `dentora_test` and user `dentora`
   with password `dentora_local_dev` (or edit `backend/.env`).
2. **PHP 8.3+** with extensions: `pdo_pgsql`, `pgsql`, `mbstring`, `openssl`, `fileinfo`,
   `gd`, `intl`, `zip`, `dom`, `xml`. In `php.ini` enable:
   ```ini
   extension=pdo_pgsql
   extension=pgsql
   extension=fileinfo
   extension=gd
   extension=intl
   extension=zip
   ```
3. **Composer 2** and **Node.js 20+** (npm included).
4. **Chrome** (for the optional E2E suites) at `C:\Program Files\Google\Chrome\Application\chrome.exe`.

## Backend (PowerShell)
```powershell
cd backend
composer install
Copy-Item .env.example .env
# Edit .env: DB_PASSWORD=dentora_local_dev, CLINICAL_MEDIA_DISK=local
php artisan key:generate
php artisan migrate:fresh --seed
# Note: migrate:fresh --seed creates the 14 clinical specialties, 4 categories, 12 tags
php artisan serve --host=127.0.0.1 --port=8000
```

## Frontend (second PowerShell window)
```powershell
cd frontend
npm ci
# .env.local: NEXT_PUBLIC_SITE_URL=http://localhost:3000, DENTORA_API_ORIGIN=http://localhost:8000
npm run dev
```
Open http://localhost:3000/cases — the Clinical Case Library landing page.

## First administrator and first case
1. Create a Super Admin: `php artisan dentora:setup-super-admin --name="Platform Owner" --email=admin@example.com`
   (set `$env:DENTORA_SETUP_PASSWORD="YourStrongPassword!"` in PowerShell before running,
   or enter the prompt).
2. Sign in at `/sign-up?type=dentist` (or instructor) and open **My submitted cases** →
   **Create clinical case** to use the 12-step wizard.
3. For review, sign in as an instructor whose profile specialisation matches the case
   specialty (e.g. "Endodontics") or as the administrator and assign a reviewer.
4. Publish from the review page as an administrator; browse `/cases`.

## Clinical media storage on Windows
Local development stores private clinical images on the `local` disk at
`backend/storage/app/private/clinical/...`. They are served only through
`/api/v1/cases/{case}/images/{image}/file|thumbnail`. On Render set
`CLINICAL_MEDIA_DISK=s3` (see the deployment guide) so files survive restarts.

## Running the tests
```powershell
# Backend (uses the dentora_test database configured in phpunit.xml)
cd backend
./vendor/bin/phpunit --no-coverage

# Frontend
cd frontend
npx tsc --noEmit
npx eslint
npm run build

# Browser E2E (backend on :8000 and `npm run start` on :3000 must be running)
$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
node e2e/run.mjs
node e2e/proxy-tests.mjs
node e2e/phase02.mjs
node e2e/phase03.mjs
```
Reset the database (`php artisan migrate:fresh --seed`) between suites that create the
first Super Admin, and clear `backend/storage/logs/laravel.log` before `run.mjs` so the
email-verification step reads a fresh link.

## Common issues
- **Upload rejected "not a valid image"** — `gd`/`fileinfo` extension missing; enable and
  restart the PHP server.
- **Upload rejected "larger than allowed size"** — limit is 8 MB (also check PHP
  `upload_max_filesize` and `post_max_size` ≥ 10M).
- **403 on review pages** — the signed-in instructor's profile specialisation must match
  the case specialty, or an administrator must assign the reviewer.
- **Case cannot be submitted** — required sections are configured per specialty or globally
  (admin → Clinical education → Publication settings); check consent, overview, diagnostics
  and learning points.
