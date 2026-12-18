export const dynamic = "force-dynamic";
export const revalidate = 0;

export function GET() {
  return Response.json(
    { status: "ok", service: "dentora-web" },
    { status: 200, headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" } },
  );
}

export function HEAD() {
  return new Response(null, {
    status: 200,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" },
  });
}
