import { describe, expect, it } from "vitest";
import { CARDS } from "@/lib/companion/answers";
import { en } from "@/lib/dict/en";
import { nl } from "@/lib/dict/nl";

/**
 * W1: the legal framing may describe the questions behind art. 3:46/3:47 Awb
 * and where the answer lives — it may never claim that the product, the text or
 * the explanation satisfies them. This is the guard the plan asks for: it walks
 * every user-visible string (both dicts and the curated companion answers) and
 * fails on a compliance claim, so the claim cannot creep back in through copy.
 */

const FORBIDDEN = [
  "voldoet aan",
  "voldoet hiermee",
  "is conform",
  "conform artikel",
  "juridisch dekkend",
  "juridisch getoetst",
  "complies with",
  "in compliance with",
  "legally reviewed",
  "meets article",
];

function walk(value: unknown, path: string, out: Array<[string, string]>): void {
  if (typeof value === "string") {
    out.push([path, value]);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, `${path}[${i}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      walk(v, path ? `${path}.${k}` : k, out);
    }
  }
}

describe("Awb 3:46/3:47 framing — present, but never a compliance claim", () => {
  it("is present in both languages, with the four questions and the standing line", () => {
    for (const dict of [nl, en]) {
      const a = dict.resident.awb;
      expect(a.title.length).toBeGreaterThan(10);
      expect(a.q.outcome.label).toMatch(/besloten|decided/i);
      expect(a.q.data.label).toMatch(/gegevens|data/i);
      expect(a.q.rule.label).toMatch(/regel|rule/i);
      expect(a.q.action.label).toMatch(/doen|can I do/i);
      // the standing line: no legal review, and the placement assumption
      expect(`${a.note} ${a.noteTitle}`).toMatch(/niet gedaan|has not been legally reviewed|not been reviewed/i);
      expect(a.assumption).toMatch(/aanname|assumption/i);
    }
    // the articles are named in the source strings (grep-able, as the plan asks)
    expect(JSON.stringify([nl, en])).toMatch(/3:46/);
    expect(JSON.stringify([nl, en])).toMatch(/3:47/);
  });

  it("contains no compliance claim in any dict string or companion answer", () => {
    const strings: Array<[string, string]> = [];
    walk({ nl, en }, "", strings);
    for (const card of CARDS) {
      walk(card.answer, `card:${card.id}.answer`, strings);
      walk(card.question, `card:${card.id}.question`, strings);
    }
    expect(strings.length).toBeGreaterThan(500);
    // A phrase is only a claim when it is asserted. "This text has not been
    // legally reviewed" is the opposite of a claim, so negated sentences pass.
    const NEGATION = /\b(niet|geen|nooit|nergens|not|no|never|none|without)\b/i;
    const offenders: string[] = [];
    for (const [path, text] of strings) {
      for (const sentence of text.split(/(?<=[.!?])\s+/)) {
        const lower = sentence.toLowerCase();
        for (const phrase of FORBIDDEN) {
          if (lower.includes(phrase) && !NEGATION.test(sentence)) {
            offenders.push(`${path}: "${phrase}" in "${sentence.slice(0, 120)}"`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the platform page states what it does not claim", () => {
    for (const dict of [nl, en]) {
      expect(dict.platform.legalRows).toHaveLength(4);
      expect(dict.platform.legalNoClaim).toMatch(/niet|no legal review|does not say/i);
      expect(dict.platform.legalNoClaimTitle.length).toBeGreaterThan(5);
    }
  });
});
