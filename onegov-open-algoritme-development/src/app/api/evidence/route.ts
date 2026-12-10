import { buildPackage, curatedSlugs } from "@/lib/evidence/build";

export const dynamic = "force-static";

/** Index of the curated demo packages (both domains). */
export async function GET() {
  const items = curatedSlugs().map((slug) => {
    const p = buildPackage(slug);
    return {
      slug,
      scenarioId: p?.scenarioId,
      packageId: p?.packageId,
      domain: p?.domain,
      outcomes: p?.outcomes.map((o) => o.type),
      href: `/api/evidence/${slug}`,
    };
  });
  return Response.json({ schema: "besluitlens.evidence-package", schemaVersion: "1.0.0", packages: items });
}
