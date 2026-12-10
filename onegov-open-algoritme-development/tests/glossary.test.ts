import { describe, expect, it } from "vitest";
import { en } from "@/lib/dict/en";
import { nl } from "@/lib/dict/nl";

/**
 * Residents should not have to look up abbreviations. Two guards:
 *  1. the glossary has NL and EN text for every entry, and both languages list
 *     the same terms in the same order;
 *  2. on the resident case page, the first use of an abbreviation in each
 *     string that renders there is written out with the abbreviation in brackets.
 *
 * Open item: problem.objectionGeneral still says "artikel 6:7 Awb" bare; it is
 * pinned by tests/objection-copy.test.ts (outside this change), so it is not listed here.
 *
 * Scope note: the Mees (RNI) fact and rule text lives in src/lib/evidence/
 * content.ts and reason.ts, outside the dictionaries. This test covers the
 * dictionary strings only.
 */

const ABBREVIATIONS = ["RNI", "BRP", "RvIG", "Awb", "BSN", "LARS"] as const;

/** First-use strings on the resident case page (overview, why, evidence) and the path pages. */
const FIRST_USE_PATHS = [
  "resident.start.boundary",
  "resident.overview.indeterminateText",
  "resident.why.sourceFileNote",
  "resident.why.factLineRef",
  "resident.evidence.tagsTitle",
  "resident.specimenBody",
  "problem.paths.correct.who",
  "problem.paths.review.who",
  "problem.paths.objection.note",
] as const;

function valueAt(dict: unknown, path: string): string {
  const v = path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], dict);
  if (typeof v !== "string") throw new Error(`${path} is not a string`);
  return v;
}

describe("resident glossary", () => {
  it("has NL and EN text for every entry, with the same terms in the same order", () => {
    const enTerms = en.resident.glossary.terms;
    const nlTerms = nl.resident.glossary.terms;
    expect(enTerms.length).toBeGreaterThan(0);
    // Labels are localised; parity is the same entries in the same order, same sources.
    expect(nlTerms.length).toBe(enTerms.length);
    expect(nlTerms.map((t) => ("url" in t ? t.url : undefined))).toEqual(enTerms.map((t) => ("url" in t ? t.url : undefined)));
    for (const entry of [...enTerms, ...nlTerms]) {
      expect(entry.term.trim()).not.toBe("");
      expect(entry.text.trim()).not.toBe("");
      if ("url" in entry && entry.url !== undefined) expect(entry.url).toMatch(/^https:\/\//);
    }
    expect(en.resident.glossary.title.trim()).not.toBe("");
    expect(nl.resident.glossary.title.trim()).not.toBe("");
    expect(en.resident.glossary.lede.trim()).not.toBe("");
    expect(nl.resident.glossary.lede.trim()).not.toBe("");
  });

  it.each(["en", "nl"] as const)("%s: each first use of an abbreviation on the resident page is written out in full", (lang) => {
    const dict = lang === "en" ? en : nl;
    for (const path of FIRST_USE_PATHS) {
      const text = valueAt(dict, path);
      for (const abbr of ABBREVIATIONS) {
        if (new RegExp(`\\b${abbr}\\b`).test(text)) {
          expect(text, `${lang} ${path} uses ${abbr} without a bracketed expansion`).toContain(`(${abbr})`);
        }
      }
    }
  });
});
