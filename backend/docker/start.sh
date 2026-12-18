#!/bin/bash
# DENTORA API container entrypoint.
# - Configures Apache for the platform-assigned PORT (Render sets PORT, default 10000)
# - Builds Laravel runtime caches from the platform environment variables
# - Runs exactly one migration process (file-locked, retried for Neon cold start)
# - Starts Apache in the foreground

set -euo pipefail

PORT="${PORT:-10000}"
APP_DIR="/var/www/html"

cd "${APP_DIR}"

if [ -z "${APP_KEY:-}" ]; then
  echo "[dentora] ERROR: APP_KEY is not set. Generate one with 'php artisan key:generate --show' and add it to the Render environment." >&2
  exit 1
fi

# Writable Laravel directories (Render's filesystem is ephemeral; recreated per boot).
mkdir -p \
  storage/app/public \
  storage/app/private \
  storage/framework/cache/data \
  storage/framework/sessions \
  storage/framework/views \
  storage/logs \
  bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache

# Apache listens on the port assigned by the platform, with Laravel's public/ docroot.
cat > /etc/apache2/ports.conf <<EOF
Listen ${PORT}
EOF

cat > /etc/apache2/sites-available/000-default.conf <<EOF
<VirtualHost *:${PORT}>
    ServerName localhost
    DocumentRoot ${APP_DIR}/public

    <Directory ${APP_DIR}/public>
        Options +FollowSymLinks -Indexes
        AllowOverride All
        Require all granted
    </Directory>

    # send Apache logs to the container log stream (Render collects stdout/stderr)
    ErrorLog /proc/self/fd/2
    CustomLog /proc/self/fd/1 combined
</VirtualHost>
EOF

rm -f /etc/apache2/sites-enabled/*.conf
ln -sf /etc/apache2/sites-available/000-default.conf /etc/apache2/sites-enabled/000-default.conf

echo "[dentora] preparing Laravel runtime caches"
php artisan package:discover --ansi >/dev/null
php artisan storage:link --force >/dev/null 2>&1 || php artisan storage:link >/dev/null 2>&1 || true
php artisan config:cache
php artisan route:cache
php artisan view:cache

# Single migration process: --isolated uses a file lock so two boots cannot
# migrate concurrently. Retries a few times because Neon may wake from suspend.
echo "[dentora] running database migrations"
attempt=1
until php artisan migrate --force --isolated=file; do
  if [ "${attempt}" -ge 5 ]; then
    echo "[dentora] ERROR: migrations failed after ${attempt} attempts." >&2
    exit 1
  fi
  echo "[dentora] migration attempt ${attempt} failed; retrying in 5s..." >&2
  attempt=$((attempt + 1))
  sleep 5
done

# RBAC roles/permissions are required before registration or the Super Admin
# command can work. The seeder is idempotent (updateOrCreate) and creates no users.
echo "[dentora] seeding RBAC roles and permissions"
php artisan db:seed --force

chown -R www-data:www-data storage bootstrap/cache

echo "[dentora] starting Apache on port ${PORT}"
exec apache2-foreground
