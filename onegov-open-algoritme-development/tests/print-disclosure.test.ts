import { describe, expect, it } from "vitest";
import { en } from "@/lib/dict/en";
import { nl } from "@/lib/dict/nl";

/**
 * W0b: the screen stays clean (the shell banner already discloses), but every
 * printed or PDF copy that leaves the machine must carry the disclosure itself.
 * These strings are rendered into a `.print-only` block by the language layout;
 * the e2e asserts it is invisible on screen (e2e/app.spec.ts).
 */
describe("print/PDF disclosure", () => {
  for (const [lang, dict] of [
    ["nl", nl],
    ["en", en],
  ] as const) {
    it(`${lang}: names the demonstration and states that no real decision was taken`, () => {
      const footer = dict.print.footer.toLowerCase();
      const context = dict.print.context.toLowerCase();
      if (lang === "nl") {
        expect(dict.print.footer).toContain("Demonstratie met fictieve gegevens");
        expect(dict.print.footer).toContain("geen echt besluit");
        expect(context).toContain("verzonnen");
      } else {
        expect(dict.print.footer).toContain("Demonstration with fictional data");
        expect(dict.print.footer).toContain("not a real decision");
        expect(context).toContain("invented");
      }
      // never a compliance or approval claim on a printed artefact
      expect(footer).not.toContain("voldoet aan");
      expect(footer).not.toContain("complies");
      expect(footer).not.toContain("goedgekeurd");
      expect(footer).not.toContain("approved");
    });
  }
});
