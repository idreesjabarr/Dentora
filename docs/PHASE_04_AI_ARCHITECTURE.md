# DENTORA Phase 04 — AI Dental Learning Assistant: Architecture

Phase 04 adds an **educational** AI assistant on top of the existing Laravel 13 + Next.js 16 platform. It does
not replace any earlier module and does not make clinical decisions.

## Components

| Layer | Responsibility |
|---|---|
| `config/ai.php` | Provider choice, limits, knowledge-base sizes. Secrets come only from environment variables. |
| `App\Services\Ai\AiManager` | Picks the provider. Falls back to a `NullProvider` (clear "not configured" error) when no key is set. |
| Providers | `AnthropicProvider`, `OpenAiCompatibleProvider` (any OpenAI-format endpoint), `FakeProvider` (tests / offline demo, disabled in production), `NullProvider`. Each supports `complete()` and `stream()`. |
| `PromptBuilder` | Builds system prompts: scope & safety rules, language rules, audience, and untrusted-source wrapping. |
| `AiChatService` | One chat turn: validation → daily limits → retrieval → provider call → persistence → usage log. Supports complete and streamed answers, retry and stop. |
| `AiStudyService` | Summary, quiz, flashcards, study plan, concept explanation, translation. Model output must be JSON and is normalized and validated before saving. |
| `KnowledgeBase` + `DocumentService` | Approved documents are chunked and searched with PostgreSQL full-text search (`simple` dictionary, Kurdish/Arabic-aware normalization). |
| `AiUsageService` | Records every call (tokens, latency, status, error code) and enforces per-user daily limits. |
| Frontend | `/assistant` (chat), `/assistant/study` (tools), `/admin/ai` (settings & usage), `/admin/ai/documents` (knowledge base). Streaming uses `fetch` + SSE through the existing same-origin proxy. |

## Data model (migration `2026_12_19_100000_create_ai_assistant_tables`)

`ai_conversations`, `ai_messages` (sources stored as public excerpts only), `ai_usage_logs`, `ai_documents`,
`ai_document_chunks` (generated `tsvector` column + GIN index), `ai_study_items` (JSON payload incl. progress).
No existing table is changed.

## Request flow (chat)

1. `POST /api/v1/ai/conversations/{id}/stream` (or `/messages`).
2. `permission:ai.use` and `throttle:ai-chat` middleware.
3. `startTurn`: AI enabled? provider configured? daily limit ok? text valid? → user message stored.
4. Retrieval: top matching chunks from *ready* documents the user may see (`all`, or `staff` for instructors/admins).
5. System prompt + last 16 messages → provider.
6. Answer stored with source excerpts; usage logged; SSE events `meta`, `delta…`, `done` (or `error`).
7. If the browser disconnects, the partial answer is stored with status `stopped`.

## Why these choices

* **Provider-agnostic** — the owner has not fixed a provider; switching is an environment variable.
* **PostgreSQL full-text search instead of embeddings** — no extra service, works on Neon, enough for a first
  knowledge base. The `KnowledgeBase` class is the single place to swap in vector search later.
* **Documents stored as extracted text in the database** — Render's free disk is not persistent.
* **No streaming-only design** — a non-streaming endpoint exists, so a proxy that buffers still works.

## Extension points

Add a provider: implement `AiProvider`, register in `AiManager`. Add a study tool: add a case to
`AiStudyService::spec()` / `normalize()` and the validation rules in `StudyController`.
