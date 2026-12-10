import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Optional external service. The application itself is healthy with or without
 * a database: when DATABASE_URL is absent the probe reports `configured: false`
 * instead of failing the endpoint (or the production build, which earlier
 * imported this module at load time).
 */
async function probeDatabase(): Promise<{ configured: boolean; reachable?: boolean; error?: string }> {
  if (!process.env.DATABASE_URL) {
    return { configured: false };
  }
  try {
    const { getDb } = await import("@/db");
    await getDb().execute(sql`select 1`);
    return { configured: true, reachable: true };
  } catch (e) {
    return { configured: true, reachable: false, error: e instanceof Error ? e.message : "unknown error" };
  }
}

export async function GET() {
  const database = await probeDatabase();
  return Response.json({ ok: true, service: "besluitlens", database });
}
