import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPackage } from "@/lib/evidence/build";
import { getDict } from "@/lib/i18n";
import { buildHandoff, EMPTY_SELECTION, selectionCount, type HandoffSelection } from "@/lib/handoff";

const pkg = buildPackage("gezamenlijk-ouderlijk-gezag")!;
const tNl = getDict("nl");
const tEn = getDict("en");
const DATE = "2026-12-07";

function build(sel: HandoffSelection, lang: "nl" | "en" = "nl", question = "") {
  return buildHandoff({ pkg, lang, t: lang === "nl" ? tNl : tEn, sel, question, date: DATE });
}

const ALL: HandoffSelection = { summary: true, question: true, evidence: true, unknowns: true };

describe("demo handoff sheet", () => {
  it("is stamped DEMO at the top and the bottom and carries the no-send intro", () => {
    const out = build(ALL);
    expect(out.trim().startsWith(tNl.help.handoff.stamp)).toBe(true);
    expect(out.trim().endsWith(tNl.help.handoff.stamp)).toBe(true);
    expect(out).toContain(tNl.help.handoff.intro);
    expect(out).toContain("2026-12-07");
    expect(out).toContain(tNl.help.handoff.stamp.replace(/DEMO.*/, "DEMO — NIETS VERSTUURD"));
  });

  it("includes only the selected sections", () => {
    const summaryOnly = build({ ...EMPTY_SELECTION, summary: true });
    expect(summaryOnly).toContain(pkg.headline.nl);
    expect(summaryOnly).toContain(tNl.help.handoff.sections.summary);
    expect(summaryOnly).not.toContain(tNl.help.handoff.sections.evidence);
    expect(summaryOnly).not.toContain(tNl.help.handoff.sections.question);

    const questionOnly = build({ ...EMPTY_SELECTION, question: true }, "nl", "Mijn vraag over het gezag");
    expect(questionOnly).toContain("Mijn vraag over het gezag");
    expect(questionOnly).not.toContain(pkg.headline.nl);

    const evidenceOnly = build({ ...EMPTY_SELECTION, evidence: true });
    expect(evidenceOnly).toContain(pkg.sources[0].title.nl);
    expect(evidenceOnly).not.toContain(pkg.unknowns[0]?.nl ?? "\u0000");
  });

  it("explains a missing prepared question instead of inventing one", () => {
    const out = build({ ...EMPTY_SELECTION, question: true });
    expect(out).toContain(tNl.help.handoff.questionEmpty);
  });

  it("renders bilingual variants with different copy", () => {
    const nl = build(ALL, "nl");
    const en = build(ALL, "en");
    expect(nl).toContain(tNl.help.handoff.stamp);
    expect(en).toContain(tEn.help.handoff.stamp);
    expect(nl).toContain(pkg.headline.nl);
    expect(en).toContain(pkg.headline.en);
    expect(nl).not.toBe(en);
  });

  it("contains no BSN-like numbers and no fabricated case number or deadline", () => {
    const out = build(ALL);
    expect(out).not.toMatch(/(^|\D)\d{9}(\D|$)/);
    expect(out).not.toMatch(/zaaknummer[:\s]*\d+/i);
    expect(out).not.toMatch(/termijn van \d+/i);
    expect(out).not.toMatch(/verzonden op/i);
    expect(out).not.toMatch(/ontvanger[:\s]+\S+/i);
  });

  it("counts selected sections", () => {
    expect(selectionCount(EMPTY_SELECTION)).toBe(0);
    expect(selectionCount(ALL)).toBe(4);
  });
});

describe("help view source contract (no accidental submission, no external calls)", () => {
  const helpView = readFileSync(
    path.resolve(__dirname, "../src/components/HelpView.tsx"),
    "utf8",
  );
  const handoffLib = readFileSync(path.resolve(__dirname, "../src/lib/handoff.ts"), "utf8");

  it("the help view never sends anything", () => {
    for (const src of [helpView, handoffLib]) {
      expect(src).not.toMatch(/fetch\s*\(/);
      expect(src).not.toMatch(/XMLHttpRequest/);
      expect(src).not.toMatch(/sendBeacon/);
      expect(src).not.toMatch(/navigator\.share/);
      expect(src).not.toMatch(/mailto:/);
    }
    expect(helpView).not.toMatch(/<form/);
    expect(helpView).not.toMatch(/onSubmit/);
  });

  it("the handoff sheet can only be previewed, printed or downloaded locally", () => {
    expect(helpView).toMatch(/window\.print\(\)/);
    expect(helpView).toMatch(/downloadText\(/);
  });

  it("official links are https and go to the documented domains", () => {
    // P2 (independent review): HelpView now renders from OFFICIAL_LINKS — a
    // single source of truth — so the contract pins that module, not hardcoded
    // markup. Juridisch Loket uses its official domain (juridischloket.nl);
    // Toeslagen.nl (Dienst Toeslagen) was added for allowance-specific help.
    const helpLinks = readFileSync(
      path.join(process.cwd(), "src/lib/help-links.ts"),
      "utf8",
    );
    expect(helpView).toMatch(/OFFICIAL_LINKS/);
    const links = [...helpLinks.matchAll(/href: "(https:[^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThanOrEqual(3);
    for (const href of links) {
      expect(href.startsWith("https://")).toBe(true);
      expect(href).toMatch(
        /informatiepuntdigitaleoverheid\.nl|juridischloket\.nl|rechtspraak\.nl|toeslagen\.nl|rijksoverheid\.nl|belastingdienst\.nl/,
      );
    }
    // the previously mistyped domain must not survive anywhere in help copy
    expect(helpLinks).not.toMatch(/juridischeloket\.nl/);
    expect(helpView).not.toMatch(/juridischeloket\.nl/);
  });
});
