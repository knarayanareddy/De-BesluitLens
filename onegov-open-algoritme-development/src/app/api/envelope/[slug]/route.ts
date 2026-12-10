import { buildPackage } from "@/lib/evidence/build";
import { buildEnvelope } from "@/lib/evidence/exports";

/**
 * The explanation envelope (W11): one JSON with case reference, organisation,
 * algorithm and LARS number, rule provenance, data with their source, what is not
 * established, and the objection route. Derived from the evidence package; it
 * asserts nothing the package does not.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const pkg = buildPackage(slug);
  if (!pkg) return Response.json({ error: "unknown case", slug }, { status: 404 });
  return new Response(JSON.stringify(buildEnvelope(pkg), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
