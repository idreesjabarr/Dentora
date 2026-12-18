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
