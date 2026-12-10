/**
 * Package-level gap feedback + four-state separation (independent review of
 * PR #13, findings P1-2 and P2 "owner gap draft").
 *
 * The draft must be derived from package absences only, use "not supplied in
 * this package" wording (never "the agency/register lacks this"), stay local
 * and unsent, and remain distinct from register checks and audits. The four
 * states — capability exists / check run / field found / no check run — must
 * stay visibly apart in package data, dict copy and the export notice.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import type { EvidencePackage } from "@/lib/evidence/types";
import { ZORG_SLUG } from "@/lib/evidence/domains/zorgtoeslag";
import { buildPackageGaps, renderGapDraft } from "@/lib/gap-feedback";
import { getDict } from "@/lib/i18n";

const zorg = buildPackage(ZORG_SLUG) as EvidencePackage;
const gezag = buildPackage(curatedSlugs().find((s) => s !== ZORG_SLUG)!) as EvidencePackage;

const chrome = {
  stamp: "LOKAAL CONCEPT — NIET VERZONDEN",
  evidenceLabel: "Ondersteunend pakketbewijs",
  unknownLabel: "Wat niet vaststaat",
  questionLabel: "Voorgestelde vraag aan de eigenaar",
  footer: "Dit concept is geen registercontrole, geen audit en geen goedkeuring.",
  notSent: "Niet verstuurd — niets is verstuurd.",
};

describe("package gap feedback: local, unsent, package-absence wording", () => {
  it("derives one gap per structural absence in the Zorgtoeslag package", () => {
    const gaps = buildPackageGaps(zorg);
    const ids = gaps.map((g) => g.id);
    expect(ids).toContain("gap-execution-trace"); // no local_execution source
    expect(ids).toContain("gap-verified-inputs"); // unverified facts exist
    expect(ids).toContain("gap-determination"); // outcomes is empty
    expect(ids).toContain("gap-open-unknowns"); // unknowns are named
  });

  it("every cited evidence id exists in the package (no invented evidence)", () => {
    for (const g of buildPackageGaps(zorg)) {
      // the unknowns gap carries the open questions themselves; every gap that
      // cites ids must cite real ones
      if (g.id !== "gap-open-unknowns") expect(g.evidenceIds.length, g.id).toBeGreaterThan(0);
      for (const id of g.evidenceIds) {
        const exists =
          zorg.sources.some((s) => s.id === id) ||
          zorg.claims.some((c) => c.id === id) ||
          zorg.facts.some((f) => f.id === id) ||
          zorg.capabilities.some((c) => c.id === id);
        expect(exists, `${g.id} → ${id}`).toBe(true);
      }
    }
  });

  it("uses package-absence wording and never claims an agency/register lacks anything", () => {
    const draft = renderGapDraft(zorg, "nl", chrome);
    expect(draft).toContain("NIET VERZONDEN");
    expect(draft).toContain("Niet geleverd in dit pakket");
    expect(draft).not.toMatch(
      /de belastingdienst (ontbreekt|mist)|dienst toeslagen (ontbreekt|mist)|het register (ontbreekt|mist)|the agency lacks|the register lacks|tax administration lacks/i,
    );
    // always framed as package-level, never as an audit or approval
    expect(draft).toContain("geen registercontrole, geen audit en geen goedkeuring");
  });

  it("renders bilingual drafts with the same four gaps", () => {
    const nl = renderGapDraft(zorg, "nl", chrome);
    const en = renderGapDraft(zorg, "en", {
      ...chrome,
      stamp: "LOCAL DRAFT — NOT SENT",
      evidenceLabel: "Supporting package evidence",
      unknownLabel: "What is not established",
      questionLabel: "Suggested question for the owner",
      footer: "This draft is not a register check, not an audit and not an approval.",
      notSent: "Not sent — nothing was sent.",
    });
    expect(en).toContain("NOT SENT");
    expect(en).toContain("Not supplied in this package");
    for (const g of buildPackageGaps(zorg)) {
      expect(nl).toContain(g.title.nl);
      expect(en).toContain(g.title.en);
    }
  });

  it("stays generic: a healthy package with local execution gets no execution gap", () => {
    // Gezag has a local_execution source and real outcomes: only its open
    // unknowns may surface. The mechanism must not manufacture complaints.
    const ids = buildPackageGaps(gezag).map((g) => g.id);
    expect(ids).not.toContain("gap-execution-trace");
    expect(ids).not.toContain("gap-determination");
    // (any verified-inputs gap for Gezag would reflect a genuinely unverified
    // fact in that package — the mechanism reports absence, it does not
    // manufacture one; nothing here may claim the agency lacks anything)
  });
});

describe("four-state separation: capability, check, field, no-run", () => {
  it("keeps the four states apart in package data", () => {
    const ownerCheck = zorg.capabilities.find((c) => c.id === "capability-owner-check");
    expect(ownerCheck?.status).toBe("actual_local_execution"); // runs on the stored snapshot
    const gapDraft = zorg.capabilities.find((c) => c.id === "capability-gap-draft");
    expect(gapDraft?.status).toBe("implemented"); // local draft exists
    // no per-field capability row may be implied: the owner check is one capability
    expect(zorg.capabilities.filter((c) => c.id.includes("field"))).toHaveLength(0);
  });

  it("the owner view copy states exactly the same four states (NL and EN)", () => {
    for (const lang of ["nl", "en"] as const) {
      const s = getDict(lang).zorg.owner.states;
      const rows = [
        [s.capability, s.capabilityValue],
        [s.ran, s.ranValue],
        [s.field, s.fieldValue],
        [s.noRun, s.noRunValue],
      ];
      for (const [label, value] of rows) {
        expect(label.trim().length, lang).toBeGreaterThan(0);
        expect(value.trim().length, lang).toBeGreaterThan(0);
      }
      // Since W4 the check DOES run on the Zorgtoeslag record: state 2 must say
      // so, and state 4 — the human assessment — must stay "no".
      expect(s.ranValue).toMatch(lang === "nl" ? /^Ja/ : /^Yes/);
      expect(s.noRunValue).toMatch(lang === "nl" ? /Nee\./ : /^No\./);
      // state 1 must not claim a run result: the machinery belongs to the app
      expect(s.capabilityValue).toMatch(lang === "nl" ? /bestaat in deze app/ : /exists in this app/);
    }
  });

  it("the export notice says the checks ran on a stored snapshot, not that nothing was run", () => {
    const routeSrc = readFileSync(
      path.join(process.cwd(), "src/app/api/evidence/[slug]/route.ts"),
      "utf8",
    );
    // Since W4 the checks DO run on this domain, on a stored snapshot. The notice
    // must say what was run and must not repeat the old "nothing was fetched".
    expect(routeSrc).toMatch(/eleven field-presence checks were run on a stored snapshot/);
    expect(routeSrc).toMatch(/they report field presence only/);
    expect(routeSrc).not.toMatch(/No register field check was run for this domain/);
    expect(routeSrc).not.toMatch(/no snapshot was fetched/);
    // and keep the illustrative-advance-decision framing (P1-3)
    expect(routeSrc).toMatch(/advance decision \(voorschotbeschikking\)/);
    expect(routeSrc).toMatch(/no real decision was ever issued/);
  });

  it("the gap draft section is offered only as a local, never-sent draft", () => {
    const dict = getDict("nl").zorg.owner.gap;
    expect(dict.stamp).toContain("NIET VERZONDEN");
    expect(dict.notSent).toMatch(/niet verstuurd/i);
    expect(dict.lede).toContain("niet van wat een organisatie of register mist");
    const enDict = getDict("en").zorg.owner.gap;
    expect(enDict.stamp).toContain("NOT SENT");
    expect(enDict.lede).toContain("not from what an agency or register lacks");
  });
});
