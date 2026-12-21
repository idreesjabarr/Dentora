# Phase 04 — Windows setup (beginner guide)

Follow `docs/PHASE_03_*`/earlier Windows guides first (PHP 8.3, Composer, Node 22, PostgreSQL). Then:

1. Open the project folder in a terminal.
2. Backend:
   ```
   cd backend
   composer install
   copy .env.example .env
   php artisan key:generate
   ```
   Edit `.env` and set the PostgreSQL values (`DB_*`). For a local demo **without any paid AI service** set:
   ```
   AI_PROVIDER=fake
   ```
   (The `fake` provider returns a placeholder answer so you can see the screens. It is ignored in production.)
   To use a real model instead: `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY=...` (or `AI_PROVIDER=openai`
   with `OPENAI_API_KEY=...`).
3. Create tables and roles:
   ```
   php artisan migrate
   php artisan db:seed
   php artisan serve
   ```
4. Frontend (new terminal):
   ```
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:3000, create an account, and open **AI Assistant** in the side menu.
6. To manage the assistant, make a Super Admin as in earlier phases (`php artisan dentora:setup-super-admin`), then
   open **AI settings** and **AI knowledge base** in the admin menu.

Tests: `cd backend && php vendor/bin/phpunit` (needs a local PostgreSQL as in `phpunit.xml`).
PDF upload needs the `pdftotext` program (poppler); `.txt` and `.md` always work.
