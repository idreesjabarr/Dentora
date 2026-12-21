import type { Dictionary } from "@/i18n";
import { ApiError } from "./api";

export function describeApiError(error: unknown, t: Dictionary): string {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK") return t.auth.errors.network;
    if (error.status === 401) return t.auth.errors.unauthenticated;
    if (error.status === 403) return t.auth.errors.forbidden;
    if (error.status === 404) return t.auth.errors.notFound;
    if (error.status === 429) return t.auth.errors.rateLimited;
    if (error.code === "CSRF_TOKEN_MISMATCH" || error.status === 419) return t.auth.errors.csrf;
    if (error.code === "VALIDATION_ERROR") return t.auth.errors.validation;
    if (error.status >= 500) return t.auth.errors.generic;
    return error.message || t.auth.errors.generic;
  }
  return t.auth.errors.generic;
}

const AI_ERROR_KEYS = [
  "AI_NOT_CONFIGURED",
  "AI_DISABLED",
  "AI_DAILY_LIMIT",
  "AI_UNAVAILABLE",
  "AI_UPSTREAM_BUSY",
  "AI_AUTH_ERROR",
  "AI_PROVIDER_ERROR",
  "AI_EMPTY_RESPONSE",
  "AI_BAD_OUTPUT",
  "AI_MESSAGE_TOO_LONG",
  "AI_EMPTY_MESSAGE",
  "AI_STUDY_DISABLED",
  "AI_CONVERSATION_LIMIT",
  "AI_NOTHING_TO_RETRY",
  "DOC_DUPLICATE",
  "DOC_EMPTY",
  "DOC_TOO_LARGE",
  "DOC_UNSUPPORTED",
  "DOC_PDF_UNAVAILABLE",
  "DOC_UNREADABLE",
] as const;

/** Localized message for AI-specific API errors, falling back to the generic descriptions. */
export function describeAiError(error: unknown, t: Dictionary): string {
  if (error instanceof ApiError) {
    const key = AI_ERROR_KEYS.find((candidate) => candidate === error.code);
    if (key) return t.ai.errors[key];
    if (error.status === 429) return t.ai.errors.rateLimited;
  }
  return describeApiError(error, t);
}
