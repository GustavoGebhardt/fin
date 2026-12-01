/** Liveness/readiness probe for the container: 200 when the database answers. */
import { databaseReachable } from "@/server/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await databaseReachable();
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
