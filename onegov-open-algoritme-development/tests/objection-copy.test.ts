import { describe, expect, it } from "vitest";
import { en } from "@/lib/dict/en";
import { nl } from "@/lib/dict/nl";
import { OFFICIAL_LINKS } from "@/lib/help-links";

/**
 * The general objection sentence states the six-week period (art. 6:7 Awb) and
 * never a case-specific date: this demo calculates no deadline. Pure string
 * checks; no network access.
 */
const MONTHS =
  /januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|january|february|march|april|may|june|july|august|september|october|november|december/i;

describe("general objection sentence", () => {
  it("exists in both languages and names the six-week period and art. 6:7 Awb", () => {
    expect(nl.problem.objectionGeneral).toMatch(/binnen zes weken na de bekendmaking van een besluit/);
    expect(nl.problem.objectionGeneral).toMatch(/artikel 6:7 van de Algemene wet bestuursrecht, Awb/);
    expect(en.problem.objectionGeneral).toMatch(/within six weeks after a decision is announced/);
    expect(en.problem.objectionGeneral).toMatch(/article 6:7 of the General Administrative Law Act, Awb/);
  });

  it("states no case-specific date or calculated deadline", () => {
    for (const text of [nl.problem.objectionGeneral, en.problem.objectionGeneral]) {
      const withoutArticle = text.replace("6:7", "");
      expect(withoutArticle).not.toMatch(/\d/);
      expect(text).not.toMatch(MONTHS);
    }
  });

  it("the gezag caveat exists in both languages and states that the RvIG explanation is not a decision", () => {
    expect(nl.problem.objectionGezagCaveat).toMatch(/informatie, geen besluit zelf/);
    expect(nl.problem.objectionGezagCaveat).toMatch(/besluit van de gemeente/);
    expect(en.problem.objectionGezagCaveat).toMatch(/information, not a decision in itself/);
    expect(en.problem.objectionGezagCaveat).toMatch(/decision of the municipality/);
    for (const text of [nl.problem.objectionGezagCaveat, en.problem.objectionGezagCaveat]) {
      expect(text).not.toMatch(/\d/);
      expect(text).not.toMatch(MONTHS);
    }
  });
});

describe("official link shape (no network)", () => {
  it("every link is https on an allowed official host, and domain tags are known", () => {
    const allowed = /^https:\/\/(www\.)?(informatiepuntdigitaleoverheid\.nl|juridischloket\.nl|rechtspraak\.nl|toeslagen\.nl|rijksoverheid\.nl|belastingdienst\.nl)\//;
    for (const link of OFFICIAL_LINKS) {
      expect(link.href, link.id).toMatch(allowed);
      expect(link.label.nl.length, link.id).toBeGreaterThan(0);
      expect(link.label.en.length, link.id).toBeGreaterThan(0);
      if (link.domain !== undefined) expect(["gezag", "zorgtoeslag"]).toContain(link.domain);
    }
  });

  it("the verified deep links are present with the intended case routing", () => {
    const byId = Object.fromEntries(OFFICIAL_LINKS.map((l) => [l.id, l]));
    expect(byId["rijksoverheid-bezwaar"].domain).toBeUndefined();
    expect(byId["brp-inzage-correctie"].domain).toBe("gezag");
    expect(byId["toeslagen-wijziging"].domain).toBe("zorgtoeslag");
    expect(byId["toeslagen-bezwaar"].domain).toBe("zorgtoeslag");
    expect(byId["toeslagen"].domain).toBe("zorgtoeslag");
  });
});
