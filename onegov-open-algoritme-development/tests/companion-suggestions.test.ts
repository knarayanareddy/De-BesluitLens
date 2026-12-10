import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { suggestFor } from "@/lib/companion/answers";
import { routeQuestion } from "@/lib/companion/route";

/**
 * A suggested question is a button the user is invited to press. Pressing it
 * must show the curated card that the button was built from, never the
 * no-match / clarification card and never a hand-off.
 */
describe("suggested questions answer themselves (every package, NL + EN)", () => {
  const failures: string[] = [];

  it("each suggested question routes to the curated card it was offered for", () => {
    failures.length = 0;
    for (const slug of curatedSlugs()) {
      const pkg = buildPackage(slug);
      expect(pkg, slug).not.toBeNull();
      for (const card of suggestFor(pkg!)) {
        for (const lang of ["nl", "en"] as const) {
          const q = card.question[lang];
          const r = routeQuestion(pkg!, q, lang);
          if (r.route !== "answer" || r.card.id !== card.id) {
            failures.push(`${slug} [${lang}] "${q}" → ${r.route}/${r.card.id} (expected answer/${card.id})`);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("every package offers at least one suggested question", () => {
    for (const slug of curatedSlugs()) {
      expect(suggestFor(buildPackage(slug)!).length, slug).toBeGreaterThan(0);
    }
  });
});
