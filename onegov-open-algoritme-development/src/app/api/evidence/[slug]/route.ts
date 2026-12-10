import { createHash } from "node:crypto";
import { buildPackage } from "@/lib/evidence/build";


/** Machine-readable export of one evidence package (schema 1.0.0). No personal data; fixture-backed. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const pkg = buildPackage(slug);
  if (!pkg) {
    return Response.json({ error: "unknown case", slug }, { status: 404 });
  }
  const body = JSON.stringify(pkg);
  const hash = createHash("sha256").update(body).digest("hex");
  const out = {
    ...pkg,
    integrity: {
      algorithm: "sha256",
      contentHash: hash,
      note: "Content identifier of the package JSON (without this integrity block). It is not proof that any claim is true, not a signature and not a trusted timestamp.",
    },
    notice:
      pkg.domain === "zorgtoeslag"
        ? "Fictional example. The notice, the person and the amounts are made up for this demonstration; within the example it represents an advance decision (voorschotbeschikking) — an advance is a decision, just not the later definitive calculation of the whole year, and no real decision was ever issued. No real Dienst Toeslagen case was accessed, the production algorithm was not executed, and no entitlement or amount was calculated. The eleven field-presence checks were run on a stored snapshot of this registration (LARS 39548375, retrieved 10 December 2026, sha256 in the repository); they report field presence only — not the quality, correctness or sufficiency of what a field says. Register and public sources are general information, not a case trace. Not legal advice."
        : "Demonstration with fictional data. The outcomes are expected outcomes from public RvIG test cases, not results of executing the algorithm. No real decision exists. Not legal advice.",
  };
  const download = new URL(req.url).searchParams.get("download");
  return new Response(JSON.stringify(out, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=300",
      ...(download ? { "content-disposition": `attachment; filename="besluitlens-${pkg.slug}.evidence.json"` } : {}),
    },
  });
}
