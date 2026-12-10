import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs, listLibrary } from "@/lib/evidence/build";
import { dutchRuleQuoted } from "@/lib/evidence/reason";

/**
 * Scan of the "why" sentence over every uncurated library package (the RvIG
 * scenarios without authored content), and over the curated packages and the
 * Zorgtoeslag example. Curated sentences are also pinned in full
 * (reason-sentence.test.ts). Neither group may contain a cut-off sentence.
 */

const STOP_NL = ["De", "Het", "Een", "In", "Er", "Als", "Op", "Bij", "Dit", "Deze", "Volgens", "Voor"];
const STOP_EN = ["The", "A", "An", "In", "There", "If", "On", "At", "This", "These", "According", "For"];

/** A stoplist word that starts a clause mid-sentence (after a comma, "en", a colon…), not after a sentence end or a quote opener. */
function capitalisedMidSentence(text: string, words: string[]): string | null {
  for (const m of text.matchAll(new RegExp(`\\b(${words.join("|")})\\b`, "g"))) {
    const before = text.slice(0, m.index);
    if (before === "" || /[.?!]\s$/.test(before) || /[«“(]$/.test(before)) continue;
    return m[0];
  }
  return null;
}

function unbalanced(text: string, open: string, close: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === open) depth += 1;
    else if (ch === close && --depth < 0) return true;
  }
  return depth !== 0;
}

const uncurated = listLibrary().filter((e) => !e.curated);
const curated = curatedSlugs();

describe("reason sentence scan over uncurated library packages", () => {
  it("covers every uncurated package", () => {
    expect(uncurated.length).toBeGreaterThan(200);
  });

  it("has no clipped text, register codes, unbalanced brackets or quotes, or mid-sentence stoplist capitals", () => {
    const failures: string[] = [];
    for (const slug of [...uncurated.map((e) => e.slug), ...curated]) {
      const pkg = buildPackage(slug)!;
      for (const [lang, text] of [
        ["nl", pkg.reasonSentence.nl],
        ["en", pkg.reasonSentence.en],
      ] as const) {
        const where = `${slug} [${lang}]`;
        if (text.includes("…")) failures.push(`${where}: ellipsis`);
        if (/\(\d{2}\.\d{2}\)/.test(text)) failures.push(`${where}: register code`);
        if (unbalanced(text, "(", ")")) failures.push(`${where}: unbalanced parentheses`);
        if (unbalanced(text, "«", "»") || unbalanced(text, "“", "”")) failures.push(`${where}: unbalanced quotes`);
        const stop = capitalisedMidSentence(text, lang === "nl" ? STOP_NL : STOP_EN);
        if (stop) failures.push(`${where}: capitalised "${stop}" mid-sentence`);
      }
      // only the safe uncurated template must never say the rule expects the outcome
      if (!pkg.curated && /verwacht de regel|lead the rule to expect/.test(pkg.reasonSentence.nl + pkg.reasonSentence.en)) {
        failures.push(`${slug}: claims the rule expects the outcome`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("pins the negative-example wording: 26 uncurated sentences say the outcome is different", () => {
    const NL_PHRASE = "maar de verwachte uitkomst is anders";
    const EN_PHRASE = "but the expected outcome is different";
    const nlHits = uncurated.filter((e) => buildPackage(e.slug)!.reasonSentence.nl.includes(NL_PHRASE));
    const enHits = uncurated.filter((e) => buildPackage(e.slug)!.reasonSentence.en.includes(EN_PHRASE));
    expect(nlHits).toHaveLength(26);
    expect(enHits.map((e) => e.slug)).toEqual(nlHits.map((e) => e.slug));
    expect(nlHits.map((e) => e.slug)).toContain("gezag-minderjarige--3.1-recente-gebeurtenis-adoptie-256-1");
    // the rule says "kan (nog) niet worden bepaald" and the outcome is niet_te_bepalen: they agree, so not negative
    for (const slug of ["immigrant-43", "immigrant-53", "immigrant-63-1", "immigrant-63-2"]) {
      const { nl, en } = buildPackage(slug)!.reasonSentence;
      expect(nl, slug).not.toContain(NL_PHRASE);
      expect(en, slug).not.toContain(EN_PHRASE);
      expect(nl, slug).toContain("onder de regel «");
    }
    for (const entry of nlHits) {
      expect(buildPackage(entry.slug)!.reasonSentence.nl, entry.slug).toContain("onder de regel «");
    }
  });

  it("states the expected outcome, and the rule only as the quoted rule text", () => {
    for (const entry of uncurated) {
      const pkg = buildPackage(entry.slug)!;
      const { nl, en } = pkg.reasonSentence;
      const outcomeNl = pkg.outcomes[0]?.term.nl ?? "";
      expect(nl, entry.slug).toContain(outcomeNl);
      expect(en, entry.slug).toContain(pkg.outcomes[0]?.term.en ?? "");
      const quote = dutchRuleQuoted(pkg.rules[0]);
      if (quote) {
        expect(nl, entry.slug).toContain(`«${quote}»`);
        expect(en, entry.slug).toContain(`“${quote}”`);
      } else {
        expect(nl, entry.slug).not.toContain("«");
      }
    }
  });
});
