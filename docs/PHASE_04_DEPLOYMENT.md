# Phase 04 — Deployment (Render + Neon, as in earlier phases)

Nothing changes in the hosting layout. The backend container now also installs `poppler-utils` (PDF text
extraction), and `start.sh` already runs migrations and the idempotent role seeder on every deploy, so the new tables
and the `ai.use` / `ai.manage` permissions appear automatically.

## Steps
1. Push the new code to GitHub. Render redeploys the frontend (Dentora) and the backend (dentora-api).
2. Wait until both are **Live**; `https://<api>/api/v1/health` must show `"database":"ok"`.
3. In Render → **dentora-api → Environment**, add (values are secrets — never put them in Git):
   ```
   AI_ENABLED=true
   AI_PROVIDER=anthropic            # or openai
   ANTHROPIC_API_KEY=<your key>     # or OPENAI_API_KEY
   ```
   Optional: `AI_MODEL`, `AI_LIMIT_DAILY_MESSAGES`, `AI_LIMIT_DAILY_TOKENS`, `AI_LIMIT_PER_MINUTE`.
   Keep `CACHE_STORE=file` (required, see earlier notes). Save → Render redeploys.
4. Sign in as Super Admin → **AI settings** → **Test connection**. Set limits you are comfortable paying for.
5. **AI knowledge base** → add approved documents (text/markdown/PDF).

## Cost and free-tier notes
* Provider usage is billed by the provider; the daily per-user limits are your main cost control.
* Render free instances sleep; the first request after sleeping is slow. The proxy allows up to 150 s for AI calls.
* Keep the three `SANCTUM_STATEFUL_DOMAINS`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` values equal to the real frontend
  domain — a wrong value makes sessions fail ("session ended" messages).
