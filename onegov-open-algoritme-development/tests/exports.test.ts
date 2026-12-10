import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { ZORG_SLUG } from "@/lib/evidence/domains/zorgtoeslag";
import { ENVELOPE_SCHEMA, LDV_SCHEMA, buildEnvelope, buildLdvLines } from "@/lib/evidence/exports";

/**
 * W11 exports. Both are derived from the package, both say what they are not,
 * and neither may quietly turn into a claim: no conformity, no execution, no
 * real person.
 */

const ALL = [...curatedSlugs(), ZORG_SLUG];

describe("explanation envelope", () => {
  it("carries the six blocks a decision-maker would need", () => {
    for (const slug of ALL) {
      const pkg = buildPackage(slug)!;
      const env = buildEnvelope(pkg);
      expect(env.schema).toBe(ENVELOPE_SCHEMA);
      expect(env.caseRef.slug).toBe(slug);
      expect(env.caseRef.packageId).toBe(pkg.packageId);
      expect(env.algorithm.executed).toBe(false);
      expect(env.data.length).toBe(pkg.facts.length);
      expect(env.notEstablished.length).toBe(pkg.unknowns.length);
      expect(env.organisation.name.nl).toMatch(/Toeslagen|RvIG/);
      // the objection route is marked as not established, in both languages
      expect(env.objectionRoute.establishedHere).toBe(false);
      expect(env.objectionRoute.text.nl).toMatch(/niet vastgesteld/);
      expect(env.objectionRoute.text.en).toMatch(/not established/);
    }
  });

  it("keeps the rule and its provenance, or says there is none", () => {
    const gezag = buildEnvelope(buildPackage(curatedSlugs()[0])!);
    expect(gezag.rule?.textNl.length).toBeGreaterThan(20);
    expect(gezag.rule?.sourceUrl).toMatch(/brp-api-gezag/);
    expect(gezag.rule?.version).toMatch(/RvIG/);
    const zorg = buildEnvelope(buildPackage(ZORG_SLUG)!);
    expect(zorg.rule).toBeNull();
    expect(zorg.organisation.lars).toBe("39548375");
  });

  it("takes the LARS number from the register snapshot of each domain", () => {
    const gezagSlugs = curatedSlugs().filter((s) => s !== ZORG_SLUG);
    expect(gezagSlugs.length).toBeGreaterThan(0);
    for (const slug of gezagSlugs) {
      const pkg = buildPackage(slug)!;
      expect(pkg.domain).toBe("gezag");
      expect(buildEnvelope(pkg).organisation.lars).toBe("61781447");
    }
    const zorg = buildPackage(ZORG_SLUG)!;
    expect(zorg.domain).toBe("zorgtoeslag");
    expect(buildEnvelope(zorg).organisation.lars).toBe("39548375");
  });

  it("never verifies a fact and never assigns a causal role", () => {
    for (const d of buildEnvelope(buildPackage(curatedSlugs()[0])!).data) {
      expect(d.verified).toBe(false);
      expect(d.causalRole).toBe("not_established");
      expect(d.source.length).toBeGreaterThan(2);
    }
  });
});

describe("LDV-shaped export", () => {
  it("labels itself as shaped, not conformant, with the verified standard", () => {
    const out = buildLdvLines(buildPackage(curatedSlugs()[0])!);
    expect(out.schema).toBe(LDV_SCHEMA);
    expect(out.standard).toMatchObject({ publisher: "Logius", version: "1.0.0", conformant: false });
    expect(out.standard.url).toBe("https://gitdocumentatie.logius.nl/publicatie/logboek/dataverwerkingen/1.0.0/");
    expect(out.label.nl).toMatch(/niet LDV-conform/i);
    expect(out.label.en).toMatch(/not LDV-conformant/i);
  });

  it("emits one synthetic line per simulated event, reproducible", () => {
    const pkg = buildPackage(curatedSlugs()[0])!;
    const a = buildLdvLines(pkg);
    const b = buildLdvLines(pkg);
    expect(a.lines.length).toBe(pkg.events.length);
    expect(a.lines).toEqual(b.lines); // no clock, no randomness
    for (const line of a.lines) {
      expect(line.simulated).toBe(true);
      expect(line.data_subject).toBe("synthetic");
      expect(line.trace_id).toContain(pkg.packageId);
      expect(line.note.nl).toMatch(/Geen echte verwerking/);
    }
  });

  it("never claims a real processing or a real person", () => {
    for (const slug of ALL) {
      const out = buildLdvLines(buildPackage(slug)!);
      const text = JSON.stringify(out);
      expect(text).not.toMatch(/"data_subject":\s*"(?!synthetic)/);
      expect(text).not.toMatch(/verwerking vastgelegd|logged successfully|conformant":\s*true/i);
    }
  });
});
