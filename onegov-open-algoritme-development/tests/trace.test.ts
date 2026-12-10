import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { ZORG_SLUG } from "@/lib/evidence/domains/zorgtoeslag";
import { TRACE_SCHEMA_ID, TRACE_VERSION, buildTrace } from "@/lib/evidence/trace";
import { AUDIT_CONTRACT } from "@/lib/audit-contract";

/**
 * W5: the provenance trace.
 *
 * What is asserted: the chain has the promised shape and order, every step says
 * where it comes from, the break is present and marked absent, it works for both
 * domains, and no string in the artefact or the contract table claims more than
 * the artefact is — no "audit trail", no "proves", no LDV conformance.
 */

const ORDER = ["register_field", "rule", "data", "outcome", "template", "sentence", "break"] as const;

/** Claims that would make this more than a derived trace. Negations are allowed. */
const FORBIDDEN = [/bewijst dat/i, /proves that/i, /audit ?trail shows/i, /is ldv-conform/i, /ldv-conformant\b(?! )/i, /vertrouwde tijdstempel|trusted timestamp that/i, /ondertekend logboek dat|signed log that/i];
const NEGATION = /\b(niet|geen|nooit|not|no|never|none|without|is geen)\b/i;

const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);

describe("motivering trace", () => {
  it("has the promised schema, version and step order, for every curated case", () => {
    for (const slug of curatedSlugs()) {
      const trace = buildTrace(buildPackage(slug)!);
      expect(trace.schema).toBe(TRACE_SCHEMA_ID);
      expect(trace.schemaVersion).toBe(TRACE_VERSION);
      expect(trace.slug).toBe(slug);
      expect(trace.steps.map((s) => s.id)).toEqual([...ORDER]);
      expect(trace.steps.map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
  });

  it("labels every step with an origin, and the last step as absent", () => {
    const trace = buildTrace(buildPackage(curatedSlugs()[0])!);
    for (const step of trace.steps) {
      expect(["read_from_upstream_artefact", "derived_by_besluitlens", "absent"]).toContain(step.basis);
      expect(step.detail.nl.trim().length).toBeGreaterThan(20);
      expect(step.detail.en.trim().length).toBeGreaterThan(20);
      expect(step.title.nl.trim().length).toBeGreaterThan(0);
    }
    const last = trace.steps[6];
    expect(last.basis).toBe("absent");
    expect(last.refs.executionTrace).toBe("absent");
    expect(last.refs.auditTrailLink).toBe("absent");
    expect(last.refs.ldvConformant).toBe(false);
    // the first four are artefacts we read; the two in the middle are derived here
    expect(trace.steps.slice(0, 4).map((s) => s.basis)).toEqual([
      "read_from_upstream_artefact",
      "read_from_upstream_artefact",
      "read_from_upstream_artefact",
      "read_from_upstream_artefact",
    ]);
    expect(trace.steps[4].basis).toBe("derived_by_besluitlens");
    expect(trace.steps[5].basis).toBe("derived_by_besluitlens");
  });

  it("carries the sentence the resident reads, unedited", () => {
    for (const slug of curatedSlugs()) {
      const pkg = buildPackage(slug)!;
      const trace = buildTrace(pkg);
      const sentence = trace.steps.find((s) => s.id === "sentence")!;
      expect(sentence.detail).toEqual(pkg.reasonSentence);
      expect(sentence.refs.claimIds).toEqual(pkg.claims.map((c) => c.id));
    }
  });

  it("works for the Zorgtoeslag domain, where the rule step is honestly absent", () => {
    const trace = buildTrace(buildPackage(ZORG_SLUG)!);
    expect(trace.domain).toBe("zorgtoeslag");
    expect(trace.steps.map((s) => s.id)).toEqual([...ORDER]);
    const rule = trace.steps.find((s) => s.id === "rule")!;
    expect(rule.basis).toBe("absent");
    expect(rule.evidenceIds).toEqual([]);
    const outcome = trace.steps.find((s) => s.id === "outcome")!;
    expect(outcome.refs.basis).toBe("none");
    expect(outcome.detail.nl).toMatch(/geen berekende uitkomst/i);
  });

  it("never claims to be an audit trail, a proof or LDV-conformant", () => {
    const traces = [...curatedSlugs(), ZORG_SLUG].map((s) => buildTrace(buildPackage(s)!));
    for (const trace of traces) {
      const texts = [trace.note.nl, trace.note.en, ...trace.steps.flatMap((s) => [s.detail.nl, s.detail.en])];
      for (const text of texts) {
        for (const s of sentences(text)) {
          if (NEGATION.test(s)) continue;
          for (const f of FORBIDDEN) expect(s, `${trace.slug}: ${s}`).not.toMatch(f);
        }
      }
    }
    // and the note says what it is, in both languages
    const note = traces[0].note;
    expect(note.nl).toMatch(/geen audit trail/i);
    expect(note.nl).toMatch(/niet LDV-conform/i);
    expect(note.en).toMatch(/not an audit trail/i);
    expect(note.en).toMatch(/not LDV-conformant/i);
  });

  it("the outcome step references every outcome of a multi-outcome case, not only the first", () => {
    const pkg = buildPackage("meerdere-uitkomsten")!;
    expect(pkg.outcomes.length).toBeGreaterThan(1);
    const outcome = buildTrace(pkg).steps.find((s) => s.id === "outcome")!;
    expect(outcome.refs.outcomeIds).toEqual(pkg.outcomes.map((o) => o.id));
    expect(outcome.refs.outcomeId).toBe(pkg.outcomes[0].id);
    expect(outcome.detail.nl).toContain(`${pkg.outcomes.length} uitkomsten`);
    expect(outcome.detail.en).toContain(`${pkg.outcomes.length} outcomes`);
  });

  it("includes every rule of a multi-rule package in the rule step, keeping one step per chain", () => {
    const base = buildPackage(curatedSlugs()[0])!;
    expect(base.rules.length).toBe(1);
    const second = { ...base.rules[0], id: "rule-1", textNl: "Tweede regel", glossEn: "Second rule" };
    const pkg = { ...base, rules: [base.rules[0], second] };
    const trace = buildTrace(pkg);
    expect(trace.steps.map((s) => s.id)).toEqual([...ORDER]);
    const rule = trace.steps.find((s) => s.id === "rule")!;
    expect(rule.refs.ruleId).toBe(base.rules[0].id);
    expect(rule.refs.ruleIds).toEqual([base.rules[0].id, "rule-1"]);
    expect(rule.evidenceIds).toEqual([base.rules[0].sourceId]);
    expect(rule.detail.nl).toContain("Tweede regel");
    expect(rule.detail.en).toContain("Second rule");
    expect(rule.detail.nl).toMatch(/^De 2 regels/);
  });

  it("keeps the single-rule step text and ruleId unchanged", () => {
    const pkg = buildPackage(curatedSlugs()[0])!;
    const rule = buildTrace(pkg).steps.find((s) => s.id === "rule")!;
    expect(rule.refs.ruleIds).toEqual([pkg.rules[0].id]);
    expect(rule.detail.nl).toMatch(/^De regel is een gepubliceerd spec-label: «/);
  });

  it("is schema 0.2.0, with the basis renamed and the sentence step citing sources", () => {
    expect(TRACE_VERSION).toBe("0.2.0");
    const pkg = buildPackage(curatedSlugs()[0])!;
    const sentence = buildTrace(pkg).steps.find((s) => s.id === "sentence")!;
    // refs.claimIds is the full claim list; evidenceIds are the distinct sources those claims link to
    expect(sentence.refs.claimIds).toEqual(pkg.claims.map((c) => c.id));
    expect(sentence.evidenceIds.length).toBeGreaterThan(0);
    expect(new Set(sentence.evidenceIds).size).toBe(sentence.evidenceIds.length);
    expect(sentence.evidenceIds).not.toContain("src-execution");
    expect(sentence.evidenceIds).toContain("src-fixture");
  });

  it("is deterministic: the same package gives byte-identical JSON", () => {
    const a = JSON.stringify(buildTrace(buildPackage(curatedSlugs()[0])!));
    const b = JSON.stringify(buildTrace(buildPackage(curatedSlugs()[0])!));
    expect(a).toBe(b);
  });
});

describe("audit contract table", () => {
  it("lists the six things a real trace needs, with where each would live", () => {
    expect(AUDIT_CONTRACT.map((r) => r.id)).toEqual(["rule", "data", "timestamp", "organisation", "official", "trace_id"]);
    for (const row of AUDIT_CONTRACT) {
      expect(row.item.nl.trim().length).toBeGreaterThan(3);
      expect(row.where.nl.trim().length).toBeGreaterThan(10);
      expect(row.here.nl.trim().length).toBeGreaterThan(20);
      expect(["derived", "absent"]).toContain(row.present);
    }
    // the three things this demo genuinely does not have stay absent
    expect(AUDIT_CONTRACT.filter((r) => r.present === "absent").map((r) => r.id)).toEqual(["timestamp", "official", "trace_id"]);
  });
});
