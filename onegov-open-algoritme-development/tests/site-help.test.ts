import { describe, expect, it } from "vitest";
import {
  SITE_HELP,
  SITE_HELP_VERSION,
  generalSuggestions,
  routeGeneral,
  siteHelpSourceLabel,
} from "@/lib/companion/site-help";
import { CARDS } from "@/lib/companion/answers";
import { CRISIS_LINE, handoffCard } from "@/lib/companion/handoff-router";

/**
 * The general help layer must be a reviewed, versioned, bilingual content
 * set that never borrows case-package answers and never invents text.
 */
describe("site-help content set", () => {
  it("is versioned and the source label carries the version", () => {
    expect(SITE_HELP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(siteHelpSourceLabel("nl")).toContain(`v${SITE_HELP_VERSION}`);
    expect(siteHelpSourceLabel("en")).toContain(`v${SITE_HELP_VERSION}`);
  });

  it("every entry is fully bilingual (question, answer, keywords)", () => {
    for (const entry of SITE_HELP) {
      expect(entry.question.nl.trim(), entry.id).not.toBe("");
      expect(entry.question.en.trim(), entry.id).not.toBe("");
      expect(entry.answer.nl.trim(), entry.id).not.toBe("");
      expect(entry.answer.en.trim(), entry.id).not.toBe("");
      if (!entry.hidden) {
        // Routed entries need keywords; hidden fallbacks are never scored.
        expect(entry.match.nl.length + entry.match.en.length, entry.id).toBeGreaterThan(0);
      }
    }
  });

  it("offers a stable set of suggested questions in both languages", () => {
    const nl = generalSuggestions("nl");
    const en = generalSuggestions("en");
    expect(nl.length).toBeGreaterThanOrEqual(5);
    expect(nl.map((e) => e.id)).toEqual(en.map((e) => e.id));
    for (const entry of nl) expect(entry.hidden).toBeFalsy();
  });

  it("keeps router fallbacks hidden from suggestions", () => {
    const ids = generalSuggestions("nl").map((e) => e.id);
    expect(ids).not.toContain("privacy");
    expect(ids).not.toContain("general-no-match");
    expect(ids).not.toContain("general-clarification");
  });
});

describe("general question routing", () => {
  it("routes recognisable questions to their entry (NL and EN)", () => {
    expect(routeGeneral("Wat is BesluitLens?", "nl").entry.id).toBe("what-is");
    expect(routeGeneral("what is this site", "en").entry.id).toBe("what-is");
    expect(routeGeneral("Hoe kies ik een voorbeeld?", "nl").entry.id).toBe("choose-example");
    expect(routeGeneral("is this a real decision", "en").entry.id).toBe("fixture-boundary");
    expect(routeGeneral("waar gaat mijn gegevens heen", "nl").entry.id).toBe("privacy-local");
  });

  it("answers identifier input with the local privacy entry — nothing sent", () => {
    const routed = routeGeneral("BSN 123456789", "nl");
    expect(routed.entry.id).toBe("privacy");
    expect(routed.score).toBe(99);
  });

  it("falls back honestly on unknown long questions instead of inventing", () => {
    const routed = routeGeneral("qzxjwv kompleet onzin vragen over iets anders", "nl");
    expect(routed.entry.id).toBe("general-no-match");
    expect(routed.entry.status).toBe("cannot_answer");
    expect(routed.answer).toContain("verzin geen antwoord".slice(0, 6)); // NL honesty line
    expect(routed.entry.actions?.some((a) => a.kind === "library")).toBe(true);
  });

  it("nudges for clarification on short unknown questions", () => {
    expect(routeGeneral("wablief?", "nl").entry.id).toBe("general-clarification");
  });

  it("never routes a case-only question to a case card without an example", () => {
    // "Wat betekent deze uitkomst?" is a CASE card keyword; general mode must
    // not answer it from case content — it falls back to the honest no-match.
    // "in mijn geval" is an own-case phrase: the hand-off wins over the case
    // keyword "wat betekent deze uitkomst" (see the next describe block).
    const routed = routeGeneral("wat betekent deze uitkomst in mijn geval dan?", "nl");
    const caseCardIds = CARDS.map((card) => card.id);
    expect(caseCardIds).toContain("meaning"); // the case card exists…
    expect(caseCardIds).not.toContain(routed.entry.id); // …but is never used here
    expect(routed.entry.id).toBe("handoff_own_case");
  });
});

describe("general panel: the same hand-offs as the case companion", () => {
  it.each([
    ["nl", "Wat betekent dit voor mijn aanvraag?", "handoff_own_case"],
    ["nl", "Moet ik bezwaar maken?", "handoff_legal_advice"],
    ["nl", "Ik weet het niet meer, help me alstublieft.", "handoff_distress"],
    ["en", "What does this mean for my application?", "handoff_own_case"],
    ["en", "Should I object to this decision?", "handoff_legal_advice"],
    ["en", "I feel desperate.", "handoff_distress"],
  ] as const)("%s %j → %s, a help card without any site-help answer", (lang, q, id) => {
    const routed = routeGeneral(q, lang);
    expect(routed.entry.id).toBe(id);
    expect(routed.entry.status).toBe("help");
    expect(routed.entry.hidden).toBe(true);
    expect(SITE_HELP.some((e) => e.id === routed.entry.id)).toBe(false);
    expect(routed.answer).toMatch(/hulppagina|help page/);
  });

  it("the hand-off text is the case companion's card text (one source of truth)", () => {
    const routed = routeGeneral("Moet ik bezwaar maken?", "nl");
    expect(routed.answer).toBe(handoffCard("handoff_legal_advice", "Moet ik bezwaar maken?").answer.nl);
  });

  it("explicit self-harm terms add the 113 line; distress without them does not", () => {
    const crisis = routeGeneral("Ik denk aan suïcide.", "nl");
    expect(crisis.entry.id).toBe("handoff_distress");
    expect(crisis.answer).toContain(CRISIS_LINE.phone);
    expect(crisis.answer).toContain(CRISIS_LINE.href);
    const plain = routeGeneral("Ik ben wanhopig, help me alstublieft", "nl");
    expect(plain.entry.id).toBe("handoff_distress");
    expect(plain.answer).not.toContain(CRISIS_LINE.phone);
  });

  it("every general suggested question routes to its own entry, not a hand-off", () => {
    for (const lang of ["nl", "en"] as const) {
      for (const entry of generalSuggestions(lang)) {
        const routed = routeGeneral(entry.question[lang], lang);
        expect(routed.entry.id, `${lang} ${entry.question[lang]}`).toBe(entry.id);
      }
    }
  });
});
