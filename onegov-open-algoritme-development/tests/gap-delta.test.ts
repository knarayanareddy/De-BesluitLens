import { describe, expect, it } from "vitest";
import { R08_AFTER, R08_FIELD, R08_SKELETON, r08ProposalBlock } from "@/lib/gap-delta";
import { getDict } from "@/lib/i18n";
import { AS_OF, SNAPSHOT, ZORG_SNAPSHOT, runChecks } from "@/lib/registration";

/**
 * W6: one gap, before and after (R08).
 *
 * What must stay true: R08 is genuinely missing in both records (otherwise the
 * illustration demonstrates nothing), the "after" sentence is bracketed so it
 * cannot be mistaken for content, the skeleton asks questions without answering
 * them, no time limit is invented, and the proposal says it is ours and unsent.
 */

const ALL = [SNAPSHOT, ZORG_SNAPSHOT];
const proposal = (lang: "nl" | "en") =>
  r08ProposalBlock(lang, getDict(lang).resident.overview.next.objection);

describe("R08 before/after", () => {
  it("is a real gap in both registrations", () => {
    for (const snap of ALL) {
      const r08 = runChecks(snap.record, AS_OF, []).find((f) => f.id === "R08")!;
      expect(r08.status).toBe("ontbreekt");
    }
    expect(R08_FIELD).toBe("objection_procedure");
  });

  it("keeps the illustration visibly an illustration", () => {
    for (const lang of ["nl", "en"] as const) {
      // bracketed placeholder, not a plausible sentence someone could quote
      expect(R08_AFTER[lang]).toContain("[");
      expect(R08_AFTER[lang]).toContain("objection_procedure");
      expect(R08_AFTER[lang]).not.toMatch(/zes weken|six weeks|binnen \d+/i);
    }
  });

  it("asks four questions and answers none of them", () => {
    expect(R08_SKELETON).toHaveLength(4);
    for (const q of R08_SKELETON) {
      expect(q.question.nl.trim().endsWith("?")).toBe(true);
      expect(q.question.en.trim().endsWith("?")).toBe(true);
    }
    const joined = R08_SKELETON.map((q) => q.question.nl).join(" ");
    // the questions mention a term, but we propose none
    expect(joined).toContain("termijn");
    expect(joined).not.toMatch(/\d+\s*(weken|dagen|maanden)/);
  });

  it("writes a proposal that says whose it is, and that nothing was sent", () => {
    const nl = proposal("nl");
    const en = proposal("en");
    expect(nl).toContain("VOORSTEL");
    expect(nl).toContain("niet van de eigenaar");
    expect(nl).toContain("niets verstuurd");
    expect(nl).toContain("Wat de inwoner nu leest");
    expect(nl).toContain("Wat de inwoner zou lezen");
    for (const q of R08_SKELETON) expect(nl).toContain(q.question.nl);
    expect(en).toContain("PROPOSAL");
    expect(en).toContain("not the owner's text");
    expect(en).toContain("nothing has been sent");
    for (const q of R08_SKELETON) expect(en).toContain(q.question.en);
    // no legal claim, no invented deadline
    for (const text of [nl, en]) {
      expect(text).not.toMatch(/voldoet aan|complies with/i);
      expect(text).not.toMatch(/\b\d+\s*(weken|dagen|weeks|days)\b/i);
    }
  });

  it("says what the panel does when the illustration is off", () => {
    for (const lang of ["nl", "en"] as const) {
      const g = getDict(lang).owner.gapDelta;
      expect(g.toggle.trim().length).toBeGreaterThan(10);
      expect(g.offHint.trim().length).toBeGreaterThan(10);
      expect(g.lede).toMatch(lang === "nl" ? /illustratie/i : /illustration/i);
      expect(g.lede).toMatch(lang === "nl" ? /niets verstuurd/i : /nothing is sent/i);
      expect(g.skeletonLede).toMatch(lang === "nl" ? /Wij beantwoorden ze niet/ : /We do not answer them/);
    }
  });
});
