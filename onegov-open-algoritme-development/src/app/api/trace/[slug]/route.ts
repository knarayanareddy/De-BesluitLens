import { createHash } from "node:crypto";
import { buildPackage } from "@/lib/evidence/build";
import { buildTrace } from "@/lib/evidence/trace";

/**
 * Machine-readable motivering trace for one case (schema 0.2.0).
 *
 * The trace is derived from the same evidence package the app renders, so the
 * two cannot disagree. It is not an audit trail and not LDV-conformant; the
 * hash is a content identifier, not a signature.
 */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const pkg = buildPackage(slug);
  if (!pkg) {
    return Response.json({ error: "unknown case", slug }, { status: 404 });
  }
  const trace = buildTrace(pkg);
  const body = JSON.stringify(trace);
  const hash = createHash("sha256").update(body).digest("hex");
  const out = {
    ...trace,
    integrity: {
      algorithm: "sha256",
      contentHash: hash,
      note: "Content identifier of the trace JSON (without this integrity block). It is not proof that any step is true, not a signature, not a trusted timestamp and not an audit log.",
    },
    notice:
      "Derived from a fictional demonstration. No production algorithm was executed, no organisation's audit trail was read or written, and nothing here is LDV-conformant. The final step marks what is absent on purpose.",
  };
  const download = new URL(req.url).searchParams.get("download");
  return new Response(JSON.stringify(out, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=300",
      ...(download
        ? { "content-disposition": `attachment; filename="besluitlens-${pkg.slug}.trace.json"` }
        : {}),
    },
  });
}
