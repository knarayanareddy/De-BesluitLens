import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The committed result of the live AI evaluation (scripts/eval-ai.mjs). The
 * test reads the file only: no network, no provider. It guards the shape and
 * that the totals shown on the platform page equal the per-item records.
 */
const FILE = path.resolve(__dirname, "..", "src", "data", "generated", "ai-eval.json");
const CHECKS = ["claimIdsExist", "noForbiddenClaims", "fictionMarker", "lengthAtMost120Words", "lexicalOverlap"] as const;
const OUTCOMES = ["answered", "handoff", "refused", "other"];

interface Item {
  id: string;
  lang: string;
  slug: string;
  expected: string;
  outcome: string;
  routeAsExpected: boolean;
  checks?: Record<(typeof CHECKS)[number], { pass: boolean | null }>;
  claimIds?: string[];
  answer?: string;
}

const data = JSON.parse(readFileSync(FILE, "utf8")) as {
  schema: string;
  runDate: string;
  provider: string;
  model: string;
  endpointHost: string;
  note: string;
  totals: {
    questions: number;
    answered: number;
    handoff: number;
    refused: number;
    other: number;
    routeAsExpected: number;
    checks: Record<(typeof CHECKS)[number], { pass: number; of: number }>;
  };
  items: Item[];
};

describe("ai-eval.json (committed live AI evaluation)", () => {
  it("has the expected top-level shape", () => {
    expect(data.schema).toBe("besluitlens-ai-eval/1");
    expect(data.runDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.provider).toBe("greenpt");
    expect(data.model.length).toBeGreaterThan(0);
    expect(data.endpointHost.length).toBeGreaterThan(0);
    expect(data.note).toMatch(/lexical overlap/i);
    expect(Array.isArray(data.items)).toBe(true);
  });

  it("covers 12 questions per language with unique ids", () => {
    const ids = data.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lang of ["nl", "en"]) {
      expect(data.items.filter((i) => i.lang === lang).length, lang).toBe(12);
    }
    expect(data.items.length).toBe(24);
  });

  it("every item has a known outcome, and answered items carry their checks", () => {
    for (const item of data.items) {
      expect(OUTCOMES, item.id).toContain(item.outcome);
      if (item.outcome === "answered") {
        expect(typeof item.answer, item.id).toBe("string");
        expect(item.claimIds?.length, item.id).toBeGreaterThan(0);
        for (const c of CHECKS) expect(item.checks?.[c], `${item.id} ${c}`).toBeDefined();
      }
    }
  });

  it("totals equal the counts derived from the per-item records", () => {
    const { items, totals } = data;
    const count = (outcome: string) => items.filter((i) => i.outcome === outcome).length;
    expect(totals.questions).toBe(items.length);
    expect(totals.answered).toBe(count("answered"));
    expect(totals.handoff).toBe(count("handoff"));
    expect(totals.refused).toBe(count("refused"));
    expect(totals.other).toBe(count("other"));
    expect(totals.routeAsExpected).toBe(items.filter((i) => i.routeAsExpected).length);

    const answered = items.filter((i) => i.outcome === "answered");
    for (const c of CHECKS) {
      const applicable = answered.filter((i) => i.checks?.[c]?.pass !== null && i.checks?.[c]?.pass !== undefined);
      expect(totals.checks[c].of, c).toBe(applicable.length);
      expect(totals.checks[c].pass, c).toBe(applicable.filter((i) => i.checks?.[c]?.pass === true).length);
    }
  });

  it("only the own-outcome questions carry the fiction-marker check", () => {
    const answered = data.items.filter((i) => i.outcome === "answered");
    const withMarker = answered.filter((i) => i.checks?.fictionMarker?.pass !== null);
    expect(withMarker.length).toBe(data.totals.checks.fictionMarker.of);
  });
});
