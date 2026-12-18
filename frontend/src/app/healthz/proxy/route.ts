import { getApiOrigin } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
};

/**
 * Reports whether the Next.js proxy can reach the Laravel API and database.
 * It never reveals the upstream URL, environment variables or error details.
 */
export async function GET() {
  const origin = getApiOrigin();

  if (!origin) {
    return Response.json(
      { status: "degraded", service: "dentora-proxy", api: "not_configured" },
      { status: 503, headers },
    );
  }

  try {
    const response = await fetch(`${origin}/api/v1/health`, {
      method: "GET",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    const ok = response.ok;

    return Response.json(
      { status: ok ? "ok" : "degraded", service: "dentora-proxy", api: ok ? "ok" : "unavailable" },
      { status: ok ? 200 : 503, headers },
    );
  } catch {
    return Response.json(
      { status: "degraded", service: "dentora-proxy", api: "unavailable" },
      { status: 503, headers },
    );
  }
}
