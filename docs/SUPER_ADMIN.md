# Super Admin setup guide

DENTORA never creates a default administrator. No email, password or hash is seeded, hardcoded or stored in the frontend. The only way to create the first **Super Admin** is the Artisan command:

```bash
php artisan dentora:setup-super-admin
```

The command:

1. Refuses to run if any user already has the `super_admin` role (`A Super Admin already exists…`).
2. Reads the name and email from `--name` / `--email` or prompts for them.
3. Reads the password from the hidden prompt (asked twice) or from the `DENTORA_SETUP_PASSWORD` environment variable for non-interactive use.
4. Validates: name required, unique email, password at least 12 characters with mixed case, a number and a symbol.
5. Requires the RBAC roles to exist. The Render container runs the idempotent RBAC seeder (`php artisan db:seed --force`, roles/permissions only — no users) at every boot, so roles are present after the first deploy. If the roles table is ever empty, run `php artisan db:seed --force` once in the Shell.
6. In one database transaction creates the user, attaches the `super_admin` role, creates the profile, language preference and verified email state, and writes an audit log entry (`admin.super_admin_created`).

## Method A — Render Shell (interactive)

1. Open Render → **dentora-api** → **Shell**.
2. Run:

   ```bash
   php artisan dentora:setup-super-admin --name="Full Name" --email="you@example.com"
   ```

3. Type the password at both hidden prompts.
4. Expected output: `Super Admin created: you@example.com`.
5. Sign in at your Netlify site and open `/admin`.

> If the command says `RBAC roles are missing. Run: php artisan db:seed`, run `php artisan db:seed --force` in the shell (idempotent: it only creates roles/permissions, no users), then run the setup command again. On a normal Render deploy this is already handled at container start.

## Method B — Render Shell, non-interactive

```bash
DENTORA_SETUP_PASSWORD='Your-Strong-Passw0rd!' php artisan dentora:setup-super-admin --name="Full Name" --email="you@example.com"
```

`DENTORA_SETUP_PASSWORD` is only for that single command invocation. Never add it to the Render Environment page or commit it. On a shared machine, be aware that shell history may retain the line (prefix with a space or clear history afterwards).

## Method C — no interactive shell available on your plan

The command only needs to reach the **same PostgreSQL database**; it does not need to run inside Render. Do this from your Windows PC (PHP 8.3 + Composer installed — see [WINDOWS_SETUP.md](WINDOWS_SETUP.md)):

1. In `backend/`, run `composer install`.
2. Copy `.env.example` to `.env` and set:
   - `APP_ENV=local`, `APP_DEBUG=false`
   - `APP_KEY` — generate locally with `php artisan key:generate` (only used for local boot; it does not have to match Render)
   - `DB_CONNECTION=pgsql`, `DB_HOST` (Neon direct host, no `-pooler`), `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE=require` from Neon.
3. Run:

   ```powershell
   php artisan db:seed --force
   php artisan dentora:setup-super-admin --name="Full Name" --email="you@example.com"
   ```

4. Delete `.env` (or remove the Neon password) when done. The user is stored in Neon and works on the live site immediately; no redeploy is required.

This is safe against the deployed Postgres because Neon accepts TLS connections from anywhere with the credentialed user; nothing is written to Render's ephemeral disk.

## Verify the Super Admin

1. Sign in on the live Netlify URL with the email and password.
2. Open `/admin` → the overview, users, roles (6 roles) and audit log pages should load.
3. Confirm the audit log contains `admin.super_admin_created`.
4. `.env` / environment must **not** contain `DENTORA_SETUP_PASSWORD`; confirm it is absent from Render's Environment page.

## Adding more administrators later

- Manage roles from `/admin/users` (Super Admin can assign Admin/Moderator/etc.; only a Super Admin can grant `super_admin`/`admin`; a Super Admin cannot demote themselves and the last Super Admin cannot be removed).
- The setup command is intentionally single-use; it is not a general user-creation tool.

## Security rules

- Do not hardcode the Super Admin email, password or hash in seeders, migrations, source code or frontend code.
- Use a unique password (password manager); minimum 12 characters per the command's policy.
- If a Super Admin account is compromised: sign in as another Super Admin (or use `php artisan tinker` with the database credentials) to change the role/password; rotate database and SMTP credentials; review `/admin/audit-logs`.
- Never paste real credentials into the ZIP, README, Git history or chat.
