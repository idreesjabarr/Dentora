# Rollback instructions

Phase 01.1 adds **no database migrations** (the 10 Phase 01 migrations are unchanged), so rolling back code is low-risk. Follow the part that matches what went wrong.

## Before you deploy anything: make rollback possible

1. Keep the original `DENTORA_PHASE_01_1_FREE_HOSTING_READY.zip` and a known-good copy of every earlier ZIP.
2. Tag releases in Git (`git tag v1.0.1 && git push --tags`) or at least keep a branch/commit you know worked.
3. Take a database dump before schema/data changes:
   ```bash
   pg_dump "postgresql://USER:PASSWORD@HOST/neondb?sslmode=require" --no-owner --no-privileges -Fc -f dentora-backup.dump
   ```
   (Neon's free plan has a short history/restore window — a manual dump is your reliable backup.)
4. Note the current values of the Render and Netlify environment variables (screenshot or password manager) before editing them.

## 1. Netlify frontend — instant rollback

**Fastest (no rebuild):** Netlify → your site → **Deploys**. Find the last deploy that worked, click its **⋯** menu → **Publish deploy** (or **Rollback to this deploy**). The previous build is restored in seconds.

**Permanent (code):**
1. In GitHub Desktop, revert the bad commit (`Repository → History → right-click commit → Revert changes in commit`) and push.
2. Or restore the previous ZIP contents into the repository and push a new commit.
3. Netlify redeploys automatically. If the change was only an environment variable, fix it under **Site configuration → Environment variables** and trigger **Deploys → Trigger deploy → Deploy site** (public `NEXT_PUBLIC_*` values need a rebuild).

**Environment variable rollback:** edit the variable back to the previous value and redeploy. `DENTORA_API_ORIGIN` changes take effect on the next deploy of the site.

## 2. Render backend — deploy rollback

1. Render → **dentora-api** → **Deploys**. Open the **⋯** menu on the last good deploy and choose **Rollback to this deploy** (or **Deploy → Manual Deploy → Deploy a specific commit** if rollback is not offered).
2. If the problem is only an environment variable: **Environment** → restore the old value and **Save changes** (Render redeploys automatically, rebuilding Laravel's cached config).
3. If you prefer a Git record: revert the bad commit in GitHub Desktop and push; Render's auto-deploy builds the reverted commit.
4. Because the container runs migrations at startup, a code rollback that removes a migration will **not** undo the database change automatically — see section 4.
5. Render Shell session after rollback: verify `https://YOUR-API.onrender.com/api/v1/health` returns `status: ok`, `database: ok`.

## 3. Neon database — restore or branch

- **Neon Console → Backups / History**: the free plan keeps a limited restore window (hours). Use point-in-time restore only when the data change is destructive and understood.
- **Safer approach:** before risky changes, create a Neon **branch** (copy-on-write clone) of the main branch. If the change goes wrong, switch the connection strings back to the old branch (or copy data back from it).
- **Restore a manual dump:**
  ```bash
  pg_restore --clean --if-exists --no-owner --no-privileges \
    -d "postgresql://USER:PASSWORD@HOST/neondb?sslmode=require" \
    dentora-backup.dump
  ```
  Stop Render traffic first if possible (suspend the service or accept brief errors).
- **Reset for an MVP test database:** create a fresh Neon database/branch, run `php artisan migrate --force && php artisan db:seed --force` from Render Shell (or the container boot does it automatically), then recreate the Super Admin with `dentora:setup-super-admin`.

## 4. Application migration rollback

Phase 02 adds **five** migrations after the Phase 01/01.1 ten:
`add_phase02_fields_to_user_profiles_table`, `create_academy_tables`, `create_quiz_tables`,
`create_community_tables`, `create_notifications_table`. No Phase 01 table or column was modified
destructively, so the schema can be reverted independently.

**To roll back only Phase 02 while keeping Phase 01 data:**

1. Take a fresh backup/Neon branch first if possible.
2. Preferred: roll back the Render deploy to the Phase 01.1 release and restore the matching
   database branch/backup.
3. If reverting migrations in place (all five Phase 02 migrations were applied in one batch):
   ```bash
   php artisan migrate:rollback --step=5 --force
   php artisan migrate:status
   ```
   This drops the Phase 02 tables (`courses*`, `quizzes*`, `community_*`/`posts`/`comments`/
   `post_likes`/`content_reports`/`moderation_actions`, `notifications`) and the Phase 02 profile
   columns, and **deletes all Phase 02 data** (courses, enrollments, attempts, posts, comments,
   reports, notifications, usernames/bios/contact info). Phase 01 users, roles, profiles' original
   columns, audit logs and auth tables remain intact.
4. Also redeploy the matching frontend (Netlify rollback) that does not call the removed endpoints.
5. Re-seeding after a rollback is not required; if you roll forward again, run
   `php artisan migrate --force && php artisan db:seed --force`.
6. Verify `/api/v1/health`, sign-in, dashboard and admin overview afterwards.

**If you only need to disable a feature without dropping data:** unpublish quizzes/courses and
hide content via Admin → Moderation, and redeploy the previous frontend — the database schema is
backward-compatible because all Phase 02 additions are new tables/columns.

## 5. Secret rotation (treat as a rollback of a possible leak)

- **APP_KEY** (Render): generate a new key with `php artisan key:generate --show`, update `APP_KEY`, save. All existing sessions are invalidated and encrypted cookies must be reissued (users sign in again). The password hashes are not affected.
- **Neon password**: reset in Neon Console, update `DB_PASSWORD` on Render, save/redeploy. Remember to update any local admin-only `.env` immediately and delete it.
- **SMTP / S3 credentials**: revoke at the provider, create new ones, update Render env, save.
- **Git history containing a secret:** rotate the secret (assuming it is compromised), then remove it from history with `git filter-repo` or by recreating the repo; never just delete the file in a new commit.

## 6. Emergency "back to a working state" checklist

- [ ] Open `https://YOUR-SITE.netlify.app/healthz` and `/healthz/proxy`
- [ ] Open `https://YOUR-API.onrender.com/api/v1/health`
- [ ] Sign in, refresh, sign out, sign in again
- [ ] Create a test account (or use an existing one) and check avatar/profile
- [ ] Confirm `/admin` works for the Super Admin
- [ ] Check Render logs for unexpected errors (`LOG_CHANNEL=stderr` sends them to the log stream)
- [ ] If the database is wrong: restore the Neon branch/dump and run the container redeploy
- [ ] If all else fails, deploy the previous ZIP to a fresh Render/Netlify/Neon project (all configuration is in the repository: `render.yaml`, `netlify.toml`, `backend/Dockerfile`, env examples in `docs/ENVIRONMENT.md`)
