# DENTORA API (Laravel)

REST API for DENTORA Phase 01 + 01.1 — Laravel 13, Sanctum (SPA cookie sessions), PostgreSQL, RBAC.

- Entry point: `public/index.php`
- API prefix: `/api/v1`
- Health checks: `GET /api/v1/health` (API + database, minimal payload) and `GET /up`
- Container: `backend/Dockerfile` (PHP 8.3 + Apache) + `backend/docker/start.sh`; Render Blueprint in `../render.yaml`
- Full documentation: `../docs/` and `../README.md`

Quick start (local):

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan dentora:setup-super-admin
php artisan serve
```

Production (Render + Neon): see `../docs/FREE_HOSTING.md`, `../docs/ENVIRONMENT.md`, `../docs/SUPER_ADMIN.md`.
