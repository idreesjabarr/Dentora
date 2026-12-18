import type { NextRequest } from "next/server";
import { proxyRequest } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function handle(request: NextRequest): Promise<Response> {
  return proxyRequest(request);
}

export function GET(request: NextRequest) {
  return handle(request);
}

export function POST(request: NextRequest) {
  return handle(request);
}

export function PUT(request: NextRequest) {
  return handle(request);
}

export function PATCH(request: NextRequest) {
  return handle(request);
}

export function DELETE(request: NextRequest) {
  return handle(request);
}

export function HEAD(request: NextRequest) {
  return handle(request);
}

export function OPTIONS(request: NextRequest) {
  return handle(request);
}
