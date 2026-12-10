import type { EvidencePackage, Lang, SourceKind } from "./types";

export interface Target {
  id: string;
  label: string;
  /** what kind of thing this is, for chips */
  kind: SourceKind | "claim" | "fact";
  sourceId?: string;
}

/** Resolve any id used in claim links (source, rule, fact, claim) to a readable label. */
export function resolveTarget(pkg: EvidencePackage, id: string, lang: Lang): Target {
  const s = pkg.sources.find((x) => x.id === id);
  if (s) return { id, label: s.title[lang], kind: s.kind };
  const r = pkg.rules.find((x) => x.id === id);
  if (r) {
    return { id, label: lang === "nl" ? r.textNl : r.glossEn, kind: "public_rule_spec", sourceId: r.sourceId };
  }
  const f = pkg.facts.find((x) => x.id === id);
  if (f) return { id, label: lang === "nl" ? f.textNl : f.textEn, kind: "fact", sourceId: f.sourceId };
  const c = pkg.claims.find((x) => x.id === id);
  if (c) return { id, label: c.text[lang].slice(0, 90) + (c.text[lang].length > 90 ? "…" : ""), kind: "claim" };
  return { id, label: id, kind: "claim" };
}

/** The first line of a claim, for lists. */
export function claimTitle(text: string, max = 110): string {
  const first = text.split(/(?<=[.!?])\s/)[0] ?? text;
  return first.length > max ? first.slice(0, max - 1) + "…" : first;
}

export function factText(f: EvidencePackage["facts"][number], lang: Lang): string {
  return lang === "nl" ? f.textNl : f.textEn;
}

/** Group facts by person (null → relationships/events). Order of first appearance is preserved. */
export function groupFacts(facts: EvidencePackage["facts"]): { person: string | null; facts: EvidencePackage["facts"] }[] {
  const order: (string | null)[] = [];
  const map = new Map<string | null, EvidencePackage["facts"]>();
  for (const f of facts) {
    // facts about two people ("A and B married") stay in the relationships group
    const multi = /' en '|' and '| en | and /.test(f.sourceStep) && /'[^']+'.*'[^']+'/.test(f.sourceStep) && !f.sourceStep.includes("[");
    const key = multi ? null : f.person;
    if (!map.has(key)) {
      map.set(key, []);
      order.push(key);
    }
    map.get(key)!.push(f);
  }
  // relationships/events last
  const sorted: (string | null)[] = order.filter((k) => k !== null);
  if (order.includes(null)) sorted.push(null);
  return sorted.map((k) => ({ person: k, facts: map.get(k)! }));
}
