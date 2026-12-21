import { isIP } from "node:net";
import type { NextRequest } from "next/server";

/**
 * Same-origin proxy from the Next.js deployment (Netlify) to the Laravel API
 * (Render). The browser only ever talks to the frontend origin, so Sanctum's
 * SPA session cookies stay first-party.
 *
 * The upstream origin is fixed by the server-only DENTORA_API_ORIGIN variable
 * and is never accepted from the request, query string or client-side config.
 */

const UPSTREAM_TIMEOUT_MS = 20_000;
// AI answers (including streamed ones) take longer than ordinary API calls.
const AI_UPSTREAM_TIMEOUT_MS = 150_000;
const MAX_BODY_BYTES = 6 * 1024 * 1024;

const ALLOWED_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

// Request headers that are safe and required to reach Laravel / Sanctum.
// Everything else (host, connection, content-length, x-forwarded-*, forwarded,
// accept-encoding, ...) is re-built by the proxy or never forwarded.
const FORWARD_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "authorization",
  "content-type",
  "cookie",
  "origin",
  "referer",
  "user-agent",
  "x-xsrf-token",
  "x-requested-with",
  "if-none-match",
  "if-modified-since",
  "range",
];

// Upstream response headers that are safe to return to the browser.
// Set-Cookie is handled separately so multiple headers stay independent.
const FORWARD_RESPONSE_HEADERS = [
  "content-type",
  "content-disposition",
  "etag",
  "last-modified",
  "location",
  "www-authenticate",
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
  "retry-after",
  "vary",
  "content-range",
  "accept-ranges",
];

type Envelope = {
  success: false;
  message: string;
  error: { code: string; details: Record<string, string[]> };
  meta: Record<string, unknown>;
};

export function errorResponse(status: number, message: string, code: string): Response {
  const body: Envelope = {
    success: false,
    message,
    error: { code, details: {} },
    meta: {},
  };

  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Returns the fixed upstream origin, or null when DENTORA_API_ORIGIN is
 * missing / malformed / not HTTPS (plain HTTP is only allowed for local dev).
 */
export function getApiOrigin(): string | null {
  const raw = process.env.DENTORA_API_ORIGIN?.trim();

  if (!raw) return null;

  try {
    const url = new URL(raw);

    if (url.username || url.password) return null;
    if (url.pathname !== "/" && url.pathname !== "") return null;
    if (url.search || url.hash) return null;

    const isLocal =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname === "::1";

    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) return null;

    return url.origin;
  } catch {
    return null;
  }
}

function isAllowedPath(pathname: string): boolean {
  return (
    pathname === "/sanctum/csrf-cookie" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/storage/")
  );
}

/**
 * Rejects traversal, encoded separators, backslashes and NUL bytes before the
 * path is joined to the fixed upstream origin.
 */
function sanitizePath(pathname: string): string | null {
  if (!pathname.startsWith("/")) return null;
  if (pathname.includes("\\") || pathname.includes("\0")) return null;
  if (pathname.includes("//")) return null;

  for (const segment of pathname.split("/")) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return null;
    }
    if (decoded === "." || decoded === "..") return null;
    if (decoded.includes("/") || decoded.includes("\\")) return null;
  }

  const normalized = new URL(pathname, "http://proxy.invalid").pathname;
  if (normalized !== pathname) return null;

  return pathname;
}

/**
 * Removes the Domain attribute from an upstream Set-Cookie so the cookie is
 * stored for the Netlify origin (the only origin the browser sees). The rest
 * of the value, including encoded characters, is forwarded untouched.
 */
export function rewriteSetCookie(cookie: string): string {
  return cookie
    .split(";")
    .filter((part) => !/^\s*domain\s*=/i.test(part))
    .join(";");
}

function clientIp(request: NextRequest): string | null {
  // Netlify's edge sets this header and strips any client-supplied value.
  const netlifyIp = request.headers.get("x-nf-client-connection-ip")?.trim();
  if (netlifyIp && isIP(netlifyIp) !== 0) return netlifyIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const ips = forwarded
      .split(",")
      .map((value) => value.trim())
      .filter((value) => isIP(value) !== 0);
    if (ips.length > 0) return ips[ips.length - 1];
  }

  return null;
}

export async function proxyRequest(
  request: NextRequest,
  options: { noStore?: boolean } = {},
): Promise<Response> {
  const method = request.method.toUpperCase();

  if (!(ALLOWED_METHODS as readonly string[]).includes(method)) {
    return errorResponse(405, "Method not allowed.", "METHOD_NOT_ALLOWED");
  }

  const origin = getApiOrigin();
  if (!origin) {
    return errorResponse(503, "Service temporarily unavailable.", "SERVICE_UNAVAILABLE");
  }

  const url = new URL(request.url);
  const pathname = sanitizePath(url.pathname);

  if (!pathname || !isAllowedPath(pathname)) {
    return errorResponse(404, "The requested resource was not found.", "NOT_FOUND");
  }

  const target = new URL(origin + pathname + url.search);

  const upstreamHeaders = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) upstreamHeaders.set(name, value);
  }

  upstreamHeaders.set("accept-encoding", "identity");
  const ip = clientIp(request);
  if (ip) upstreamHeaders.set("x-forwarded-for", ip);

  let body: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) {
      return errorResponse(413, "Request body is too large.", "PAYLOAD_TOO_LARGE");
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers: upstreamHeaders,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(pathname.startsWith("/api/v1/ai/") ? AI_UPSTREAM_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return errorResponse(502, "Service temporarily unavailable.", "UPSTREAM_UNAVAILABLE");
  }

  const responseHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) responseHeaders.set(name, value);
  }

  // Multiple Set-Cookie headers must be forwarded independently. Fetch merges
  // them in get() but exposes each one through getSetCookie().
  const setCookies =
    typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
  for (const cookie of setCookies) {
    responseHeaders.append("set-cookie", rewriteSetCookie(cookie));
  }

  const noStore =
    options.noStore === true || pathname.startsWith("/api/") || pathname.startsWith("/sanctum/");

  if (noStore) {
    responseHeaders.set("cache-control", "no-store, private");
    responseHeaders.delete("etag");
    responseHeaders.delete("last-modified");
  } else if (!responseHeaders.has("cache-control")) {
    responseHeaders.set("cache-control", "public, max-age=300");
  }

  responseHeaders.set("x-content-type-options", "nosniff");

  // Server-sent events (AI streaming) must not be cached, transformed or buffered by proxies.
  if ((upstream.headers.get("content-type") ?? "").startsWith("text/event-stream")) {
    responseHeaders.set("cache-control", "no-cache, no-transform");
    responseHeaders.set("x-accel-buffering", "no");
  }

  const status = upstream.status;
  const nullBody = status === 204 || status === 205 || status === 304 || method === "HEAD";

  return new Response(nullBody ? null : upstream.body, {
    status,
    headers: responseHeaders,
  });
}
