/**
 * Schema compatibility contract for PR #13 (independent reviews, P2).
 *
 * EXACTLY what is demonstrated here — and what is not:
 *
 * - PROVEN for one representative Gezag export: `voogdij-derde` built at the
 *   PR #12 merge commit (329734a), captured for real in
 *   `tests/fixtures/pre-pr-gezag-329734a.json` (git worktree, then-current
 *   `buildPackage`, no re-authoring), is STRUCTURALLY identical to today's
 *   build of the same package EXCEPT for two additive top-level fields
 *   (`domain`, and the generated `reasonSentence` added in W3) — same keys at every level, same ids/kinds/urls/order, same array
 *   lengths. Reviewed user-facing wording (the nl/en pairs) is compared as a
 *   placeholder, not as text: copy is edited independently of the schema
 *   (W2 changed one source note), and a reader never depends on a sentence.
 *   All of this ASSUMES the reader tolerates unknown fields (normal JSON
 *   readers do; a strict exact-keys reader rejects any post-PR export, even
 *   Gezag).
 *
 * - NOT proven: that every Gezag export is unchanged, that unknown-key
 *   tolerance holds for every consumer, or that the Zorgtoeslag package
 *   matches the original 1.0.0 contract. Zorgtoeslag deliberately omits
 *   Gezag-specific fields (starter, perspective, simulation.municipality)
 *   and introduces values older readers may not recognise (`domain`,
 *   algorithmRole.mode "registered_not_executed", source/claim kind
 *   "public_guidance"). No real external consumer is established either
 *   way — no breakage is claimed without evidence.
 *
 * The second describe block runs a representative PRE-PR strict reader
 * against each export to show precisely who accepts and who rejects what,
 * which is what the compatibility strategy is based on. `schemaVersion` stays
 * `1.0.0`: no new major by assumption.
 *
 * If this test fails, either the Gezag structure drifted (investigate before
 * bumping anything) or the fixture must be regenerated with justification.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPackage } from "@/lib/evidence/build";
import { ZORG_SLUG } from "@/lib/evidence/domains/zorgtoeslag";

/**
 * Structural projection: a resolved `L()` pair (exactly { nl, en } strings) is
 * replaced by a placeholder, everything else is kept verbatim. Copy changes do
 * not affect the comparison; key names, ids, kinds, urls, versions, ordering
 * and array lengths do.
 */
function structure(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(structure);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 2 && keys.every((k) => k === "nl" || k === "en") && keys.every((k) => typeof obj[k] === "string")) {
      return "<text>";
    }
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = structure(obj[k]);
    return out;
  }
  return value;
}

function countTextPairs(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((n, v) => n + countTextPairs(v), 0);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 2 && keys.every((k) => k === "nl" || k === "en") && keys.every((k) => typeof obj[k] === "string")) {
      return 1;
    }
    return keys.reduce((n, k) => n + countTextPairs(obj[k]), 0);
  }
  return 0;
}

const fixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/pre-pr-gezag-329734a.json"), "utf8"),
) as Record<string, unknown>;

/**
 * The one intended URL change since the capture: the rule link now anchors the
 * `Regel:` heading (L91) instead of the scenario line (L99). The captured pre-PR
 * export is frozen and keeps L99; comparisons use this expectation instead.
 */
const expectedFixture = (): Record<string, unknown> => {
  const sources = (fixture.sources as { id: string; url?: string }[]).map((src) =>
    src.id === "src-rule" && src.url?.endsWith("#L99") ? { ...src, url: src.url.replace(/#L99$/, "#L91") } : src,
  );
  return { ...fixture, sources };
};

describe("pre-PR Gezag export compatibility (fixture from 329734a)", () => {
  it("fixture is genuinely pre-PR: no domain field, schemaVersion 1.0.0", () => {
    expect(fixture.domain).toBeUndefined();
    expect(fixture.schemaVersion).toBe("1.0.0");
    expect(fixture.slug).toBe("voogdij-derde");
    // representative pre-PR consumer reads: these keys must exist
    for (const key of ["slug", "schemaVersion", "claims", "sources", "facts", "decision", "algorithmRole"]) {
      expect(Object.keys(fixture), key).toContain(key);
    }
  });

  it("current Gezag export is structurally identical to the pre-PR export, apart from the two additive fields", () => {
    const cur = buildPackage("voogdij-derde") as unknown as Record<string, unknown>;
    // Additive fields only: `domain` (PR #13) and `reasonSentence` (W3, a
    // generated sentence derived from the package itself). Both are optional
    // for readers; nothing existing changed name or shape.
    expect(Object.keys(cur).filter((k) => !(k in fixture))).toEqual(["domain", "reasonSentence"]);
    expect(Object.keys(fixture).filter((k) => !(k in cur))).toEqual([]);
    const { domain: _domain, reasonSentence: _reason, ...stripped } = cur;
    expect(structure(stripped)).toEqual(structure(expectedFixture()));
    // and the placeholder really did hide only nl/en wording — not ids or kinds
    expect(countTextPairs(stripped)).toBeGreaterThan(50);
  });

  it("keeps schemaVersion 1.0.0 — no new major version by assumption", () => {
    const cur = buildPackage("voogdij-derde")!;
    expect(cur.schemaVersion).toBe("1.0.0");
    expect(cur.schemaVersion).toBe(fixture.schemaVersion);
  });

  it("a pre-PR-style Gezag reader (unknown-key tolerant) still finds every field it used in the new Gezag export", () => {
    // Forward direction, scoped to Gezag and to readers that ignore unknown
    // keys: a consumer written against the pre-PR shape reads a NEW Gezag
    // export and sees every field it knew — nothing was renamed or removed.
    // (Strict exact-keys readers reject the new `domain` key; see the
    // representative pre-PR reader below.)
    const cur = buildPackage("voogdij-derde") as unknown as Record<string, unknown>;
    const expected = expectedFixture();
    for (const key of Object.keys(fixture)) {
      expect(Object.keys(cur), key).toContain(key);
      // structure, not wording: the note under src-execution was rewritten in
      // W2 (reviewed copy), and no reader depends on the sentence. Ids, kinds,
      // locations, urls and versions must still match exactly.
      expect(structure(cur[key]), key).toEqual(structure(expected[key]));
    }
    const idsOf = (o: unknown) => (o as { id: string; kind?: string }[]).map((x) => [x.id, x.kind]);
    expect(idsOf(cur.sources)).toEqual(idsOf((fixture as { sources: unknown }).sources));
    expect(idsOf(cur.claims)).toEqual(idsOf((fixture as { claims: unknown }).claims));
  });

  it("the only new required-for-routing field is documented as additive", () => {
    const cur = buildPackage("voogdij-derde")!;
    // `domain` is how the app routes packages now; old exports lack it, and no
    // in-product code path re-imports old export files. External readers of
    // old files should treat a missing `domain` as a pre-PR-13 export;
    // readers of new files should gate domain-specific expectations on it.
    expect(cur.domain).toBe("gezag");
    expect("domain" in fixture).toBe(false);
  });
});

/* ========================================================================== *
 * Representative PRE-PR reader (re-review P2): a faithful transcription of
 * the contract a consumer written against the 329734a TypeScript types would
 * rely on — required fields, strict top-level keys, and the pre-PR enums.
 *
 * Purpose: SHOW what such a strict reader does with each export and why.
 * It does not model any specific real consumer; none is established, and no
 * real-world breakage is claimed from its verdicts.
 * ========================================================================== */

const PRE_PR_TOP_KEYS = [
  "schema", "schemaVersion", "packageId", "slug", "scenarioId", "curated",
  "simulation", "starter", "algorithmRole", "perspective", "decision",
  "headline", "summary", "outcomes", "facts", "rules", "sources", "claims",
  "tensions", "unknowns", "limitations", "events", "fixtureTags", "review",
  "capabilities",
] as const;

const PRE_PR_SOURCE_KINDS = new Set([
  "starter_fixture", "public_rule_spec", "public_register_metadata",
  "public_legal_text", "fictional_decision", "synthetic_event",
  "local_execution", "unavailable", "future",
]);

const PRE_PR_CLAIM_TYPES = new Set([
  "outcome", "algorithm_role", "rule", "facts", "consequence", "register",
  "boundary", "uncertainty", "tension",
]);

function prePrStrictReader(raw: unknown): string[] {
  const pkg = raw as Record<string, unknown>;
  const violations: string[] = [];
  for (const key of PRE_PR_TOP_KEYS) {
    if (!(key in pkg)) violations.push(`missing required field: ${key}`);
  }
  for (const key of Object.keys(pkg)) {
    if (!(PRE_PR_TOP_KEYS as readonly string[]).includes(key)) {
      violations.push(`unknown top-level field: ${key}`);
    }
  }
  const role = pkg.algorithmRole as { mode?: string } | undefined;
  if (role && role.mode !== "expected_fixture_output") {
    violations.push(`algorithmRole.mode outside pre-PR enum: ${role.mode}`);
  }
  const sim = pkg.simulation as Record<string, unknown> | undefined;
  if (sim && !("municipality" in sim)) {
    violations.push("missing required field: simulation.municipality");
  }
  for (const src of (pkg.sources ?? []) as Array<{ id: string; kind: string }>) {
    if (!PRE_PR_SOURCE_KINDS.has(src.kind)) {
      violations.push(`source ${src.id}: kind outside pre-PR enum: ${src.kind}`);
    }
  }
  for (const claim of (pkg.claims ?? []) as Array<{ id: string; type: string }>) {
    if (!PRE_PR_CLAIM_TYPES.has(claim.type)) {
      violations.push(`claim ${claim.id}: type outside pre-PR enum: ${claim.type}`);
    }
  }
  return violations;
}

describe("representative pre-PR reader against each export (accept/reject + why)", () => {
  it("accepts the pre-PR Gezag fixture — the reader is faithful to its own era", () => {
    expect(prePrStrictReader(fixture)).toEqual([]);
  });

  it("rejects even today's Gezag export only for the new `domain` key when strict", () => {
    const cur = buildPackage("voogdij-derde")!;
    // Same content as the fixture; a strict exact-keys reader stops at the
    // additive key. Unknown-key-tolerant readers accept it (proven above).
    expect(prePrStrictReader(cur)).toEqual([
      "unknown top-level field: domain",
      "unknown top-level field: reasonSentence",
    ]);
  });

  it("rejects the Zorgtoeslag export, listing each domain-specific difference", () => {
    const zorg = buildPackage(ZORG_SLUG) as unknown as Record<string, unknown>;
    const v = prePrStrictReader(zorg);
    // Gezag-specific required fields are intentionally absent …
    expect(v).toContain("missing required field: starter");
    expect(v).toContain("missing required field: perspective");
    expect(v).toContain("missing required field: simulation.municipality");
    // … and values a pre-PR reader cannot recognise:
    expect(v).toContain("unknown top-level field: domain");
    expect(v).toContain("unknown top-level field: reasonSentence");
    expect(v).toContain("algorithmRole.mode outside pre-PR enum: registered_not_executed");
    expect(v).toContain("source src-timing: kind outside pre-PR enum: public_guidance");
    expect(v).toContain("claim zt.general.timing: type outside pre-PR enum: public_guidance");
    // Nothing else: every violation is one of the documented, domain-scoped
    // differences — shared structure is not
    // corrupted, it is deliberately Gezag-shaped where noted.
    for (const violation of v) {
      const ok =
        violation.startsWith("missing required field:") ||
        violation === "unknown top-level field: domain" ||
        violation === "unknown top-level field: reasonSentence" ||
        violation.startsWith("algorithmRole.mode outside pre-PR enum:") ||
        violation.includes("kind outside pre-PR enum: public_guidance") ||
        violation.includes("type outside pre-PR enum: public_guidance");
      expect(ok, violation).toBe(true);
    }
  });
});
