# Phase 04 API (all under `/api/v1`, JSON envelope as in earlier phases)

Errors use `{ "success": false, "message": "...", "error": { "code": "AI_..." } }`.
Authentication: Sanctum session cookie + CSRF header (same as the rest of the API).

## User endpoints — permission `ai.use` (every role)

| Method & path | Purpose |
|---|---|
| `GET /ai/status` | `enabled`, `configured`, `available`, limits and the caller's quota. Never exposes keys. |
| `GET /ai/conversations` | List the caller's conversations (latest 100). |
| `POST /ai/conversations` | Create (`title?`, `language?`). |
| `GET /ai/conversations/{id}` | Conversation with messages. 404 for other users' conversations. |
| `PATCH /ai/conversations/{id}` | Rename (`title`). |
| `DELETE /ai/conversations/{id}` | Delete. |
| `DELETE /ai/conversations` | Delete all (`confirm: true` required). |
| `POST /ai/conversations/{id}/messages` | `text` (≤ 4000 chars), `language?` → complete answer. |
| `POST /ai/conversations/{id}/regenerate` | Answer the latest question again. |
| `POST /ai/conversations/{id}/stream` | SSE. `text` optional (omit = regenerate). Events: `meta`, `delta` (`{t}`), `done`, `error`. |
| `GET /ai/study?type=` | Saved study items. |
| `POST /ai/study/generate/{type}` | `type` ∈ summary, quiz, flashcards, plan, explain, translate. |
| `GET/PATCH/DELETE /ai/study/items/{id}` | Read, save progress (`progress.known/done/last_score`), delete. |

## Admin endpoints — permission `ai.manage` (Admin, Super Admin)

| Method & path | Purpose |
|---|---|
| `GET/PATCH /admin/ai/settings` | `enabled`, `knowledge_enabled`, `study_enabled`, `daily_messages`, `daily_tokens`, `per_minute`, `model`. |
| `POST /admin/ai/test` | One tiny provider call to verify the key. |
| `GET /admin/ai/usage?days=` | Totals, daily series, error codes, top users. |
| `GET/POST /admin/ai/documents` | List / add (`title`, `rights_confirmed`, and `file` *or* `text`; optional `description`, `language`, `visibility` all\|staff, `license_note`). |
| `GET/PATCH/DELETE /admin/ai/documents/{id}` | Detail, enable/disable/rename, delete (chunks cascade). |

## Error codes

`AI_NOT_CONFIGURED` 503 · `AI_DISABLED` 503 · `AI_DAILY_LIMIT` 429 · `AI_UNAVAILABLE` 503 · `AI_UPSTREAM_BUSY` 503 ·
`AI_AUTH_ERROR` 502 · `AI_PROVIDER_ERROR` 502 · `AI_EMPTY_RESPONSE` 502 · `AI_BAD_OUTPUT` 502 ·
`AI_MESSAGE_TOO_LONG`/`AI_EMPTY_MESSAGE`/`AI_NOTHING_TO_RETRY`/`AI_CONVERSATION_LIMIT` 422 · `AI_STUDY_DISABLED` 503 ·
`DOC_DUPLICATE` 409 · `DOC_EMPTY`/`DOC_TOO_LARGE`/`DOC_UNSUPPORTED`/`DOC_PDF_UNAVAILABLE`/`DOC_UNREADABLE` 422.
Throttling returns the standard 429 envelope.
