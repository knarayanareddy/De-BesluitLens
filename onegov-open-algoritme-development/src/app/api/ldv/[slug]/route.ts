import { buildPackage } from "@/lib/evidence/build";
import { buildLdvLines } from "@/lib/evidence/exports";

/**
 * LDV-shaped log lines for the simulated timeline (W11).
 *
 * LDV-SHAPED, NOT LDV-CONFORMANT: the shape of a Logboek Dataverwerkingen line
 * (Logius, 1.0.0), invented for a demonstration. Nothing was logged, signed or
 * submitted, and there is no processing of personal data behind these lines.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const pkg = buildPackage(slug);
  if (!pkg) return Response.json({ error: "unknown case", slug }, { status: 404 });
  return new Response(JSON.stringify(buildLdvLines(pkg), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
