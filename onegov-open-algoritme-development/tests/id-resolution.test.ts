import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs, listLibrary } from "@/lib/evidence/build";
import { ZORG_SLUG } from "@/lib/evidence/domains/zorgtoeslag";
import { buildTrace } from "@/lib/evidence/trace";
import type { EvidencePackage } from "@/lib/evidence/types";
import { CARDS, applicable, resolveEvidence } from "@/lib/companion/answers";

/**
 * Every id a package refers to must resolve inside that same package.
 * A dangling id is a silent break: the resident sees a link or a trace step
 * that points at nothing. This test walks every curated package and every
 * library entry, so a new case cannot ship with an unresolved reference.
 */

const SLUGS = [...new Set([...curatedSlugs(), ZORG_SLUG, ...listLibrary().map((e) => e.slug)])];
const PACKAGES: { slug: string; pkg: EvidencePackage }[] = SLUGS.map((slug) => {
  const pkg = buildPackage(slug);
  if (!pkg) throw new Error(`no package for slug ${slug}`);
  return { slug, pkg };
});

const ids = <T extends { id: string }>(items: T[]) => new Set(items.map((i) => i.id));

describe("id resolution within each evidence package", () => {
  it("covers every curated slug and every library entry", () => {
    expect(PACKAGES.length).toBeGreaterThan(0);
    for (const slug of [...curatedSlugs(), ZORG_SLUG]) expect(SLUGS).toContain(slug);
    for (const e of listLibrary()) expect(SLUGS).toContain(e.slug);
  });

  it.each(PACKAGES.map((p) => [p.slug, p.pkg] as const))("%s: facts and rules cite existing sources", (_slug, pkg) => {
    const sources = ids(pkg.sources);
    for (const f of pkg.facts) expect(sources.has(f.sourceId), `fact ${f.id} → ${f.sourceId}`).toBe(true);
    for (const r of pkg.rules) expect(sources.has(r.sourceId), `rule ${r.id} → ${r.sourceId}`).toBe(true);
  });

  it.each(PACKAGES.map((p) => [p.slug, p.pkg] as const))("%s: claim links point at existing facts, rules, sources or claims", (_slug, pkg) => {
    const targets = new Set([...ids(pkg.sources), ...ids(pkg.facts), ...ids(pkg.rules), ...ids(pkg.claims)]);
    for (const c of pkg.claims) {
      for (const l of c.links) expect(targets.has(l.to), `claim ${c.id} ${l.type} → ${l.to}`).toBe(true);
    }
  });

  it.each(PACKAGES.map((p) => [p.slug, p.pkg] as const))("%s: tensions reference existing claims or facts", (_slug, pkg) => {
    const targets = new Set([...ids(pkg.claims), ...ids(pkg.facts)]);
    for (const t of pkg.tensions) {
      for (const b of t.between) expect(targets.has(b), `tension ${t.id} → ${b}`).toBe(true);
    }
  });

  it.each(PACKAGES.map((p) => [p.slug, p.pkg] as const))("%s: trace references resolve", (_slug, pkg) => {
    const trace = buildTrace(pkg);
    const sources = ids(pkg.sources);
    const claims = ids(pkg.claims);
    const facts = ids(pkg.facts);
    const rules = ids(pkg.rules);
    const outcomes = ids(pkg.outcomes);
    // every step's evidenceIds are source ids, never claim ids
    for (const step of trace.steps) {
      for (const id of step.evidenceIds) expect(sources.has(id), `trace ${step.id} evidenceId ${id}`).toBe(true);
    }
    const sentence = trace.steps.find((s) => s.id === "sentence")!;
    for (const id of sentence.refs.claimIds as string[]) expect(claims.has(id), `trace claimId ${id}`).toBe(true);
    const data = trace.steps.find((s) => s.id === "data")!;
    for (const id of data.refs.factIds as string[]) expect(facts.has(id), `trace factId ${id}`).toBe(true);
    const rule = trace.steps.find((s) => s.id === "rule")!;
    if (rule.refs.ruleId) expect(rules.has(rule.refs.ruleId as string), `trace ruleId`).toBe(true);
    for (const id of rule.refs.ruleIds as string[]) expect(rules.has(id), `trace ruleIds ${id}`).toBe(true);
    const outcome = trace.steps.find((s) => s.id === "outcome")!;
    if (outcome.refs.outcomeId) expect(outcomes.has(outcome.refs.outcomeId as string), `trace outcomeId`).toBe(true);
    for (const id of outcome.refs.outcomeIds as string[]) expect(outcomes.has(id), `trace outcomeIds ${id}`).toBe(true);
  });

  it.each(PACKAGES.map((p) => [p.slug, p.pkg] as const))("%s: the trace template step cites src-rule only when the package has it", (_slug, pkg) => {
    const template = buildTrace(pkg).steps.find((s) => s.id === "template")!;
    const hasRuleSource = pkg.sources.some((s) => s.id === "src-rule");
    expect(template.evidenceIds.includes("src-rule")).toBe(hasRuleSource);
    if (hasRuleSource) expect(template.evidenceIds).toContain("src-rule");
  });

  it.each(PACKAGES.map((p) => [p.slug, p.pkg] as const))("%s: curated companion answers cite ids in the scoped package", (_slug, pkg) => {
    const claims = ids(pkg.claims);
    const sources = ids(pkg.sources);
    for (const card of CARDS) {
      if (!applicable(card, pkg)) continue;
      for (const id of card.claimIds ?? []) expect(claims.has(id), `card ${card.id} claimId ${id}`).toBe(true);
      for (const id of card.sourceIds ?? []) expect(sources.has(id), `card ${card.id} sourceId ${id}`).toBe(true);
      // resolution itself must never invent ids
      const resolved = resolveEvidence(card, pkg);
      for (const id of resolved.claimIds) expect(claims.has(id)).toBe(true);
      for (const id of resolved.sourceIds) expect(sources.has(id)).toBe(true);
    }
  });
});
