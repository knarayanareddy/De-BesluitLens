import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { dutchRuleQuoted, reasonSentence } from "@/lib/evidence/reason";

/**
 * QA F-3: the English why-sentence quotes the Dutch rule when the package has
 * no English gloss. The view marks exactly that quoted span lang="nl", so
 * `dutchRuleQuoted` must return the text that `reasonSentence` quotes.
 */
describe("Dutch rule quote in the English why-sentence", () => {
  it("returns the quoted Dutch text when there is no gloss, and null when there is one", () => {
    expect(dutchRuleQuoted({ textNl: "Een regel.", glossEn: null })).toBe("Een regel.");
    expect(dutchRuleQuoted({ textNl: "Een regel.", glossEn: "  " })).toBe("Een regel.");
    expect(dutchRuleQuoted({ textNl: "Een regel.", glossEn: "A rule." })).toBeNull();
    expect(dutchRuleQuoted(undefined)).toBeNull();
    // an "English" gloss that is just the Dutch text is still Dutch (uncurated cases)
    expect(dutchRuleQuoted({ textNl: "Een regel.", glossEn: "Een regel." })).toBe("Een regel.");
  });

  it("matches the span that reasonSentence quotes, for every curated case", () => {
    for (const slug of curatedSlugs()) {
      const pkg = buildPackage(slug)!;
      const quote = dutchRuleQuoted(pkg.rules[0]);
      if (quote === null) {
        // an English gloss is quoted instead, so the Dutch rule text is not in the English sentence
        const dutch = pkg.rules[0]?.textNl.trim().slice(0, 30);
        if (dutch) expect(pkg.reasonSentence.en, slug).not.toContain(dutch);
      } else {
        expect(pkg.reasonSentence.en, slug).toContain(`“${quote}”`);
      }
    }
  });

  it("quotes the Dutch rule in the English sentence when no gloss exists", () => {
    const out = reasonSentence({
      ruleNl: "Als X, dan Y.",
      ruleEn: null,
      facts: [{ nl: "Mees is minderjarig.", en: "Mees is a minor." }],
      outcome: { nl: "gezag", en: "authority" },
      actor: { nl: "de gemeente", en: "the municipality" },
    });
    expect(out.en).toContain("Under the public rule “Als X, dan Y.”");
    expect(dutchRuleQuoted({ textNl: "Als X, dan Y.", glossEn: null })).toBe("Als X, dan Y.");
  });
});
