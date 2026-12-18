import type { NextRequest } from "next/server";
import { proxyRequest } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export function GET(request: NextRequest) {
  return proxyRequest(request, { noStore: true });
}

export function HEAD(request: NextRequest) {
  return proxyRequest(request, { noStore: true });
}

export function OPTIONS(request: NextRequest) {
  return proxyRequest(request, { noStore: true });
}
