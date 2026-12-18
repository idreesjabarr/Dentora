# Windows installation and setup guide

Tested toolchain: Windows 10/11, PHP 8.3 (Thread Safe), Composer 2, PostgreSQL 16, Node.js 22 LTS, Git for Windows. Commands below use **PowerShell**.

## 1. Install prerequisites

### PHP 8.3
1. Download PHP 8.3 Thread Safe ZIP from https://windows.php.net/download/ and extract to `C:\php`.
2. Add `C:\php` to the system **PATH**.
3. Copy `C:\php\php.ini-production` to `C:\php\php.ini`.
4. Open `C:\php\php.ini`, uncomment (remove leading `;`) these lines:
   - `extension=curl`
   - `extension=fileinfo`
   - `extension=gd`
   - `extension=mbstring`
   - `extension=openssl`
   - `extension=pdo_pgsql`
   - `extension=pgsql`
   - `extension=zip`
   - `extension=intl`
   - `extension_sqlite3` / `pdo_sqlite` only if you use SQLite; PostgreSQL is the supported database.
5. Set:
   ```ini
   extension_dir = "C:\php\ext"
   date.timezone = "Asia/Baghdad"
   ```
6. Verify in a new PowerShell window: `php -v` and `php -m` (check `pgsql`, `pdo_pgsql`, `mbstring`, `openssl`, `gd`, `fileinfo`, `curl`, `zip`).

### Composer
- Download and run the Composer installer for Windows from https://getcomposer.org/download/ (select the PHP executable `C:\php\php.exe`). Verify `composer -V`.

### PostgreSQL 16
1. Install from https://www.postgresql.org/download/windows/ (include pgAdmin or use `psql`).
2. During setup choose a password for the `postgres` superuser.
3. Create the application role and databases (PowerShell):
   ```powershell
   & "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE USER dentora WITH PASSWORD 'change-me';"
   & "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE dentora OWNER dentora;"
   & "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE dentora_test OWNER dentora;"
   ```

### Node.js 22 LTS
- Install from https://nodejs.org/ (includes npm). Verify `node -v` (≥ 22) and `npm -v`.

### Git (optional but recommended)
- Install from https://git-scm.com/download/win.

## 2. Extract the project

Extract `DENTORA Phase 01 source.zip` to e.g. `C:\projects\dentora`. You should see `frontend\`, `backend\`, `docs\`, `README.md`.

## 3. Backend setup (Laravel API)

Open PowerShell:

```powershell
cd C:\projects\dentora\backend
composer install
Copy-Item .env.example .env
notepad .env
```

Edit `.env`:

```ini
APP_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000
CORS_ALLOWED_ORIGINS=http://localhost:3000
SANCTUM_STATEFUL_DOMAINS=localhost:3000,127.0.0.1:3000
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=dentora
DB_USERNAME=dentora
DB_PASSWORD=change-me
MAIL_MAILER=log
```

Then:

```powershell
php artisan key:generate
php artisan migrate --seed
php artisan storage:link
php artisan dentora:setup-super-admin
php artisan serve
```

- `migrate --seed` runs all 15 migrations (5 belong to Phase 02: profiles, Academy, quizzes, community, notifications) and inserts roles, permissions and the course/quiz/community categories only (no users).
- `dentora:setup-super-admin` prompts for full name, email and a strong password (minimum 12 characters, mixed case, number, symbol). This is the only way the first Super Admin is created — there are no default credentials. It refuses to run a second time.
- Keep this PowerShell window open; the API runs at `http://localhost:8000` (health: `http://localhost:8000/api/v1/health`).

## 4. Frontend setup (Next.js)

Open a **second** PowerShell window:

```powershell
cd C:\projects\dentora\frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

The generated `.env.local` contains `NEXT_PUBLIC_SITE_URL=http://localhost:3000` and `DENTORA_API_ORIGIN=http://localhost:8000`. The browser calls `/api/*` on `http://localhost:3000` and the Next.js server proxy forwards it to Laravel — the same same-origin architecture used on Netlify + Render. No `NEXT_PUBLIC_API_URL` is needed.

Open `http://localhost:3000` in Chrome/Edge. The default language is Kurdish Sorani (RTL); use the language switcher to change to العربية or English.

## 4b. Phase 02 first run (Academy, quizzes, community, notifications)

If you already ran Phase 01 locally, just pull the new code and run:

```powershell
cd C:\projects\dentora\backend
php artisan migrate --force
php artisan db:seed --force
```

`db:seed` is idempotent — it adds the Phase 02 permissions (`academy.courses.manage`,
`quizzes.manage`, `community.moderate`, `users.manage_status`, …) and re-syncs roles and the
trilingual categories. No new mandatory environment variables are required. Optional:
`RESOURCES_DISK=local` (default, private disk for downloadable lesson files) and `AVATAR_DISK`
(already controls avatars, course thumbnails, lesson images and community images; set `s3` to
persist files on object storage).

What to try locally:

1. Sign up as **Instructor** → sidebar shows **Teaching → Manage courses / Manage quizzes**.
   Create a course, add a section and a lesson, publish it. Create a quiz, add a question, publish.
2. Sign up as **Student** in another browser profile → **Academy** → open the course → Enroll →
   Continue learning → Mark as complete. Open **Quizzes** → Start attempt → Submit answers →
   see the graded result and explanations.
3. Open **Community** → create a post (optional image), like and comment. Sign in as the Super
   Admin → **Administration → Moderation** → review the report / hide / restore.
4. **Notifications** (bell icon) shows unread count and the notifications list.
5. **Profile** has username, bio, professional title, graduation year, contact fields with privacy
   checkboxes and a completion panel; the public profile opens at `/u/<username>` when a username
   is set.

Uploads are capped so they pass through the same-origin proxy (Netlify Functions body limit):
avatars ≤ 2 MB, images (thumbnails, lesson images, post images) ≤ 4 MB, downloadable lesson files
≤ 4 MB (PDF, Office, ZIP, TXT, images). Local PHP must allow those sizes — the bundled
`backend/docker/php.ini` is not used by `php artisan serve`; if uploads fail locally check
`upload_max_filesize`, `post_max_size` and `extension=gd` in your `php.ini` (at least 6M/8M is
recommended for local testing).

## 5. Optional verification commands

```powershell
# Backend
cd C:\projects\dentora\backend
php artisan test

# Frontend
cd C:\projects\dentora\frontend
npm run typecheck
npm run lint
npm run build
```

For the E2E suites Chrome must be installed; set `CHROME_PATH` if Chrome is not at the default location, keep both servers running (`npm run build` + `npm start` for the browser suites), and start from a freshly seeded backend:

```powershell
$env:CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
# reset local DB first if re-running: php artisan migrate:fresh --seed
npm run test:e2e        # Phase 01/01.1 browser flows (19 checks)
npm run test:proxy      # same-origin proxy + Sanctum integration (13 checks)
npm run test:e2e:p02    # Phase 02 browser flows (16 checks) — reset DB before this one too
```

The Phase 02 browser suite creates a temporary Super Admin (`admin@dentora.test`) using
`php artisan dentora:setup-super-admin`, so run it on a freshly reset database
(`php artisan migrate:fresh --seed`) or with no existing Super Admin.

## 6. Where emails appear locally

With `MAIL_MAILER=log`, verification and password-reset emails are written to `backend\storage\logs\laravel.log`. Search that file for `verify-email?` or `reset-password?` to open the link in a browser. For real delivery configure SMTP variables in `.env` (see `docs/ENVIRONMENT.md` and `docs/FREE_HOSTING.md` step 10).

To deploy the same project to free hosting (Netlify + Render + Neon) from Windows, follow `docs/FREE_HOSTING.md`.

## 7. PostgreSQL connection troubleshooting

| Symptom | Fix |
|---|---|
| `could not find driver` | Enable `extension=pdo_pgsql` and `extension=pgsql` in `php.ini`, restart PowerShell. |
| `password authentication failed` | Check `DB_USERNAME` / `DB_PASSWORD`; verify with `psql -U dentora -h 127.0.0.1 -d dentora`. |
| `connection refused` on 5432 | Open Windows Services and start `postgresql-x64-16`; confirm port in `postgresql.conf`. |
| Port 8000 already in use | `php artisan serve --port=8001` and set `DENTORA_API_ORIGIN=http://localhost:8001` in `frontend\.env.local`; if you also change the frontend port, add `localhost:<port>` to `SANCTUM_STATEFUL_DOMAINS` in `backend\.env` and restart both servers. |
| Login succeeds but `/me` returns 401 in browser | Confirm `SANCTUM_STATEFUL_DOMAINS` includes `localhost:3000`, `CORS_ALLOWED_ORIGINS` includes `http://localhost:3000`, and `frontend\.env.local` has `DENTORA_API_ORIGIN=http://localhost:8000`; access the frontend as `http://localhost:3000` (not `127.0.0.1`) so cookies match. |
| `419 CSRF token mismatch` | Cookies blocked or wrong origin; make sure you open `http://localhost:3000`, allow cookies, and that both servers run on the same hostname (`localhost`). |
| Vite/NPM scripts blocked by PowerShell execution policy | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` or use Command Prompt. |
