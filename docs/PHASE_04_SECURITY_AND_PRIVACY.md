# Phase 04 — Security and Privacy

## Secrets
* Provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`) exist only in the server environment. They are never
  returned by any endpoint (covered by tests: `/ai/status`, `/admin/ai/settings`).
* Provider error bodies are logged without request content and are **never** shown to users; users receive a fixed,
  localized message for each error code.

## Authorization and isolation
* New permissions: `ai.use` (all roles) and `ai.manage` (Admin, Super Admin). Roles are re-seeded on every deploy.
* Conversations and study items are queried with the caller's `user_id`; other users get 404 (tested).
* Knowledge-base documents are readable through the admin API only. Students receive short excerpts of the passages
  used in *their* answer, never the full text. `staff` documents are used only for instructors/admins.

## Abuse and cost controls
* Per-minute throttle (`ai-chat`, `ai-study`, `ai-documents`), daily message and token limits per user, input length
  cap (4000 chars), conversation cap (200), output token cap, provider timeout. Admins can change limits or switch
  the whole assistant / knowledge base / study tools off without a deploy.
* Every call is logged in `ai_usage_logs` (tokens, latency, status, error code).

## Prompt injection
* Retrieved passages and user-pasted study material are wrapped in `<dentora_sources>` / `<user_material>` blocks and
  declared **untrusted data**; any tag that could close or forge those blocks is removed from the text first (tested).
* System rules (scope, no fabricated references, no diagnosis, no hidden-prompt disclosure) are stated before the data.
* No tools, no code execution and no network access are given to the model, so an injected instruction can at most
  change the wording of that user's own answer.
* This reduces the risk; it cannot be proven absolute. Treat model output as untrusted text (it is rendered as
  sanitized Markdown, raw HTML is dropped).

## Clinical safety and patient privacy
* The assistant is educational: no diagnosis, no patient-specific treatment or dosing, honest uncertainty, no
  invented references.
* A simple detector flags messages that look like they contain phone numbers or emails; the user sees a reminder and
  the model is told not to repeat them. This is a helper, not a guarantee.
* Do not upload patient records to the knowledge base. Document upload requires an explicit rights/no-patient-data
  confirmation, and each upload is audit-logged with the uploader.

## Copyright
Only approved material the platform owner has the right to use should be uploaded. The upload form records a
source/licence note. The assistant quotes short excerpts only.

## Known limits
* Conversations are stored in plain text in the database (like other platform content). Users can delete them.
* Full-text retrieval is keyword based; it can miss paraphrased questions or return loosely related passages.
