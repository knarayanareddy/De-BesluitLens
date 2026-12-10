import { describe, expect, it } from "vitest";
import { getDict } from "@/lib/i18n";

/**
 * W8: what a chat answer is, and is not.
 *
 * The review's finding: the app let a chatbot answer questions about a decision
 * without ever saying what such an answer is. The curated route and the optional
 * AI route now share one statement above the input: a summary of this package,
 * not a decision, not legal advice, not access to a file, not a register check.
 *
 * These tests pin the four negatives and the positive, in both languages, and
 * fail if a compliance-style claim ever creeps in.
 */

const COMPLIANCE = /voldoet aan|is conform|juridisch dekkend|complies with|meets article|in overeenstemming met artikel/i;
const EXECUTION = /is uitgevoerd|is toegepast|was uitgevoerd|has been executed|was executed/i;
const NEGATION = /\b(niet|geen|nooit|not|no|never|none|without)\b/i;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);

describe("chatbot boundary statement", () => {
  for (const lang of ["nl", "en"] as const) {
    it(`${lang}: four negatives and the positive, each present`, () => {
      const b = getDict(lang).companion.boundary;
      expect(b.title.trim().length).toBeGreaterThan(0);
      expect(b.is.trim().length).toBeGreaterThan(40);
      expect(b.isNot).toHaveLength(4);
      const joined = [b.is, ...b.isNot, b.note].join(" ").toLowerCase();
      // decision, legal advice, file access, register check
      expect(joined).toMatch(lang === "nl" ? /geen besluit/ : /not a decision/);
      expect(joined).toMatch(lang === "nl" ? /geen juridisch advies/ : /not legal advice/);
      expect(joined).toMatch(lang === "nl" ? /geen inzage in uw dossier/ : /not access to your file/);
      expect(joined).toMatch(lang === "nl" ? /geen controle van het register|geen registercheck/ : /not a register check/);
      // and it says where the answer comes from
      expect(joined).toMatch(lang === "nl" ? /bewijspakket/ : /evidence package/);
    });

    it(`${lang}: no compliance or execution claim, no promise about the AI`, () => {
      const b = getDict(lang).companion.boundary;
      for (const text of [b.title, b.is, b.note, ...b.isNot]) {
        for (const s of sentences(text)) {
          if (!NEGATION.test(s)) {
            expect(s, s).not.toMatch(COMPLIANCE);
            expect(s, s).not.toMatch(EXECUTION);
          }
        }
      }
      // the AI caveat is stated, and it is a caveat, not a guarantee
      expect(b.note.toLowerCase()).toMatch(lang === "nl" ? /niet gecontroleerd/ : /not checked/);
      expect(b.note.toLowerCase()).not.toMatch(/garandeert|guarantees/);
    });
  }

  for (const lang of ["nl", "en"] as const) {
    it(`${lang}: the one-line boundary is persistent copy, states the limits, and claims no compliance`, () => {
      const line = getDict(lang).companion.boundary.line;
      expect(line.trim().length).toBeGreaterThan(40);
      expect(sentences(line)).toHaveLength(1);
      expect(line.toLowerCase()).toMatch(lang === "nl" ? /eigen aanvraag of dossier/ : /own application or file/);
      expect(line.toLowerCase()).toMatch(lang === "nl" ? /geen juridisch advies/ : /no legal advice/);
      expect(line.toLowerCase()).toMatch(lang === "nl" ? /alleen het besluit zelf is bindend/ : /only the decision itself is binding/);
      expect(line, line).not.toMatch(COMPLIANCE);
      expect(line, line).not.toMatch(EXECUTION);
    });
  }

  it("both languages say the same four things (no silent drift)", () => {
    const nl = getDict("nl").companion.boundary;
    const en = getDict("en").companion.boundary;
    expect(nl.isNot.length).toBe(en.isNot.length);
    for (let i = 0; i < nl.isNot.length; i += 1) {
      expect(nl.isNot[i].trim().length).toBeGreaterThan(30);
      expect(en.isNot[i].trim().length).toBeGreaterThan(30);
      expect(nl.isNot[i]).not.toBe(en.isNot[i]);
    }
  });
});
