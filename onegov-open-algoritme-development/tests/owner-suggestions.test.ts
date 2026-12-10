import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModelSuggestion, suggestionFor, type OwnerSuggestion } from "@/components/ModelSuggestion";
import { en } from "@/lib/dict/en";
import { nl } from "@/lib/dict/nl";
import { AS_OF, SNAPSHOT, ZORG_SNAPSHOT, draftMessage, fieldText, runChecks, summarize } from "@/lib/registration";
import file from "@/data/generated/owner-suggestions.json";

/**
 * Build-time suggestion for the manual check (R06) on each stored snapshot.
 *
 * What is asserted:
 *  - the committed JSON has the agreed shape and one R06 item per snapshot;
 *  - every quote the build marked as verified is recomputed here as an exact
 *    substring of the snapshot's field text (same HTML-to-text as the app);
 *  - a suggestion never changes a status: R06 stays "handmatig", the human
 *    assessment stays "no" (humanConfirmed is false everywhere), the counts are
 *    the pinned ones, and the owner's draft message does not carry the suggestion;
 *  - the UI shows the verified quote with its field, or only "no verifiable
 *    passage" when the quote could not be verified.
 */

type SnapRecord = typeof SNAPSHOT.record;
const RECORDS: Record<string, SnapRecord> = {
  [SNAPSHOT.record.lars]: SNAPSHOT.record,
  [ZORG_SNAPSHOT.record.lars]: ZORG_SNAPSHOT.record,
};
const ITEMS = file.items as OwnerSuggestion[];
const R06_FIELDS = ["decision_making_process", "impact", "goal"];
const ITEM_KEYS = ["checkId", "field", "humanConfirmed", "lars", "note", "quote", "quoteVerified", "suggestion"];

describe("owner suggestions (build-time, unconfirmed)", () => {
  it("has the agreed file shape", () => {
    expect(Object.keys(file).sort()).toEqual(["endpoint", "generatedAt", "items", "model"]);
    expect(Number.isNaN(Date.parse(file.generatedAt))).toBe(false);
    expect(file.model).toBe("glm-5.3");
    expect(file.endpoint).toBe("https://api.greenpt.ai/v1/chat/completions");
    expect(ITEMS.map((i) => i.lars).sort()).toEqual([SNAPSHOT.record.lars, ZORG_SNAPSHOT.record.lars].sort());
  });

  it.each(ITEMS.map((i) => [i.lars, i] as const))("item for LARS %s has the agreed fields and values", (_lars, item) => {
    expect(Object.keys(item).sort()).toEqual(ITEM_KEYS);
    expect(item.checkId).toBe("R06");
    expect(["yes", "no", "unclear"]).toContain(item.suggestion);
    expect(typeof item.quoteVerified).toBe("boolean");
    expect(item.humanConfirmed).toBe(false);
    if (item.note) {
      for (const n of [item.note.nl, item.note.en]) {
        expect(n.trim().length).toBeGreaterThan(0);
        expect(n.trim().split(/\s+/).length).toBeLessThanOrEqual(40);
      }
    }
    if (item.quoteVerified) {
      expect(typeof item.quote).toBe("string");
      expect(R06_FIELDS).toContain(item.field);
    } else {
      // an unverified answer carries no quote, no field and no note
      expect(item.suggestion).toBe("unclear");
      expect(item.quote).toBeNull();
      expect(item.field).toBeNull();
      expect(item.note).toBeNull();
    }
  });

  it("every verified quote is an exact substring of the snapshot field it names", () => {
    const verified = ITEMS.filter((i) => i.quoteVerified);
    expect(verified.length).toBeGreaterThan(0);
    for (const item of verified) {
      const record = RECORDS[item.lars];
      expect(record).toBeDefined();
      expect(fieldText(record, item.field as string).includes(item.quote as string)).toBe(true);
    }
  });

  it("keeps the human-assessment state at 'no' and the checks as they were", () => {
    for (const record of [SNAPSHOT.record, ZORG_SNAPSHOT.record]) {
      const findings = runChecks(record, AS_OF, []);
      expect(findings.find((f) => f.id === "R06")?.status).toBe("handmatig");
      expect(ITEMS.filter((i) => i.lars === record.lars).every((i) => i.humanConfirmed === false)).toBe(true);
    }
    expect(suggestionFor(SNAPSHOT.record.lars, "R06")).toBeDefined();
    expect(suggestionFor(ZORG_SNAPSHOT.record.lars, "R06")).toBeDefined();
    expect(suggestionFor(SNAPSHOT.record.lars, "R01")).toBeUndefined();
  });

  it("keeps the pinned counts: Gezag 7/1/2/1, Zorgtoeslag 5/1/4/1", () => {
    const count = (r: SnapRecord) => {
      const s = summarize(runChecks(r, AS_OF, []));
      return [s.ok.length, s.ontbreekt.length, s.aandacht.length, s.handmatig.length];
    };
    expect(count(SNAPSHOT.record)).toEqual([7, 1, 2, 1]);
    expect(count(ZORG_SNAPSHOT.record)).toEqual([5, 1, 4, 1]);
  });

  it("does not change the owner's draft message", () => {
    for (const [lars, record] of Object.entries(RECORDS)) {
      const draft = draftMessage(runChecks(record, AS_OF, []), "nl", record);
      expect(draft).not.toMatch(/suggestie|taalmodel/i);
      for (const item of ITEMS.filter((i) => i.lars === lars && i.quoteVerified)) {
        expect(draft).not.toContain(item.quote as string);
      }
    }
  });
});

describe("owner suggestion copy (NL/EN)", () => {
  it("renders the verified quote with its field, and says that a person confirms it", () => {
    const item = ITEMS.find((i) => i.quoteVerified) as OwnerSuggestion;
    for (const s of [nl.zorg.owner.modelSuggestion, en.zorg.owner.modelSuggestion]) {
      const html = renderToStaticMarkup(createElement(ModelSuggestion, { item, s }));
      expect(html).toContain(item.quote as string);
      expect(html).toContain(`(${item.field})`);
      expect(html).not.toContain("{quote}");
      expect(html).not.toContain("{suggestion}");
    }
    expect(renderToStaticMarkup(createElement(ModelSuggestion, { item, s: nl.zorg.owner.modelSuggestion }))).toContain("blijft Nee");
    expect(renderToStaticMarkup(createElement(ModelSuggestion, { item, s: en.zorg.owner.modelSuggestion }))).toContain("stays No");
  });

  it("shows only that no verifiable passage was found when the quote is unverified", () => {
    const item = ITEMS.find((i) => !i.quoteVerified) as OwnerSuggestion;
    const html = renderToStaticMarkup(createElement(ModelSuggestion, { item, s: nl.owner.modelSuggestion }));
    expect(html).toContain("geen controleerbaar citaat");
    expect(html).not.toContain("citaat uit het register");
    expect(html).not.toContain("{quote}");
  });

  it("has NL/EN parity for the suggestion copy", () => {
    expect(Object.keys(en.owner.modelSuggestion).sort()).toEqual(Object.keys(nl.owner.modelSuggestion).sort());
    expect(Object.keys(en.zorg.owner.modelSuggestion).sort()).toEqual(Object.keys(nl.zorg.owner.modelSuggestion).sort());
  });
});
