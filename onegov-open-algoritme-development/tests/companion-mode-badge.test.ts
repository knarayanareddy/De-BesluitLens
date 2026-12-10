import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanionPanel } from "@/components/CompanionPanel";
import { suggestFor } from "@/lib/companion/answers";
import { buildPackage } from "@/lib/evidence/build";
import { getDict } from "@/lib/i18n";
import type { Lang } from "@/lib/evidence/types";

const pkg = buildPackage("gezag-niet-te-bepalen")!;
const CLOUD_OFF = { chat: null, stt: null, tts: false } as const;

/** React escapes these in text content; the assertions compare against escaped text. */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

function render(role: "resident" | "reviewer", lang: Lang): string {
  return renderToStaticMarkup(
    createElement(CompanionPanel, {
      pkg,
      lang,
      t: getDict(lang),
      cloud: CLOUD_OFF,
      contextKey: `${lang}:case:${pkg.slug}`,
      idPrefix: "t",
      role,
    }),
  );
}

describe("assistant mode badge", () => {
  const cases = [
    { lang: "en" as const, resident: "Mode: Resident", reviewer: "Mode: Reviewer (case handler/expert)" },
    { lang: "nl" as const, resident: "Modus: Inwoner", reviewer: "Modus: Beoordelaar (behandelaar/expert)" },
  ];

  for (const { lang, resident, reviewer } of cases) {
    it(`renders the ${lang} resident badge and names it in the panel's accessible name`, () => {
      const html = render("resident", lang);
      expect(html).toContain(esc(resident));
      expect(html).not.toContain(esc(reviewer));
      expect(html).toContain('aria-labelledby="t-title t-mode"');
      expect(html).toContain('id="t-mode"');
    });

    it(`renders the ${lang} reviewer badge, not the resident one`, () => {
      const html = render("reviewer", lang);
      expect(html).toContain(esc(reviewer));
      expect(html).not.toContain(esc(resident));
    });
  }
});

describe("suggested questions per mode", () => {
  it("resident mode shows the curated resident suggestions, unchanged (EN and NL)", () => {
    for (const lang of ["en", "nl"] as const) {
      const html = render("resident", lang);
      for (const card of suggestFor(pkg)) {
        expect(html).toContain(esc(card.question[lang]));
      }
      for (const q of getDict(lang).companion.reviewerSuggested) {
        expect(html).not.toContain(esc(q));
      }
    }
  });

  it("reviewer mode shows the three reviewer questions and none of the resident ones (EN and NL)", () => {
    for (const lang of ["en", "nl"] as const) {
      const html = render("reviewer", lang);
      const expected =
        lang === "en"
          ? ["What is missing from this explanation?", "Which facts are unverified?", "Where do the stated reason and the facts disagree?"]
          : ["Wat ontbreekt er in deze uitleg?", "Welke feiten zijn niet geverifieerd?", "Waar spreken de genoemde reden en de feiten elkaar tegen?"];
      expect(getDict(lang).companion.reviewerSuggested).toEqual(expected);
      for (const q of expected) expect(html).toContain(esc(q));
      for (const card of suggestFor(pkg)) {
        expect(html).not.toContain(esc(card.question[lang]));
      }
    }
  });
});
