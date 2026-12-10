import { describe, expect, it } from "vitest";
import { nextStepsFor } from "@/lib/next-steps";

/**
 * Concrete next steps for gezag cases: 4–5 numbered steps per language, each
 * with at most one official link on an allowed domain. Zorgtoeslag keeps the
 * generic dictionary text and gets no gezag steps. Pure checks; no network.
 */
const ALLOWED_HOSTS = ["rijksoverheid.nl", "belastingdienst.nl"];

describe("next steps for gezag cases", () => {
  for (const lang of ["nl", "en"] as const) {
    it(`${lang}: 4–5 steps, closing line present, links only on allowed domains`, () => {
      const next = nextStepsFor("gezag", lang);
      expect(next).not.toBeNull();
      expect(next!.steps.length).toBeGreaterThanOrEqual(4);
      expect(next!.steps.length).toBeLessThanOrEqual(5);
      for (const step of next!.steps) {
        expect(step.text.trim().length).toBeGreaterThan(0);
        if (step.href) {
          const url = new URL(step.href);
          expect(url.protocol).toBe("https:");
          expect(ALLOWED_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))).toBe(true);
        }
      }
      expect(next!.closing.length).toBeGreaterThan(0);
    });
  }

  it("the last line is the 'nothing is sent automatically' sentence in both languages", () => {
    expect(nextStepsFor("gezag", "en")!.closing).toBe("Nothing is sent automatically.");
    expect(nextStepsFor("gezag", "nl")!.closing).toBe("Er wordt niets automatisch verstuurd.");
  });

  it("the objection step names six weeks and article 6:7 Awb, and the BRP is spelled out", () => {
    const nl = nextStepsFor("gezag", "nl")!;
    const en = nextStepsFor("gezag", "en")!;
    expect(nl.steps.some((s) => /zes weken/.test(s.text) && /artikel 6:7/.test(s.text))).toBe(true);
    expect(en.steps.some((s) => /six weeks/.test(s.text) && /article 6:7/.test(s.text))).toBe(true);
    expect(nl.steps.some((s) => s.text.includes("Basisregistratie Personen (BRP)"))).toBe(true);
    expect(en.steps.some((s) => s.text.includes("Basisregistratie Personen, BRP"))).toBe(true);
  });

  it("NL and EN have the same number of steps and the same links in the same order", () => {
    const nl = nextStepsFor("gezag", "nl")!;
    const en = nextStepsFor("gezag", "en")!;
    expect(en.steps.length).toBe(nl.steps.length);
    expect(en.steps.map((s) => s.href)).toEqual(nl.steps.map((s) => s.href));
  });

  it("zorgtoeslag has no gezag steps (keeps the generic text)", () => {
    expect(nextStepsFor("zorgtoeslag", "nl")).toBeNull();
    expect(nextStepsFor("zorgtoeslag", "en")).toBeNull();
  });
});
