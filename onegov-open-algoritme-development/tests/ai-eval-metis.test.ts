import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The committed Metis-on run and its comparison with the run without Metis
 * (scripts/eval-ai.mjs). Reads files only: no network, no provider.
 */
const DIR = path.resolve(__dirname, "..", "src", "data", "generated");
const METIS = JSON.parse(readFileSync(path.join(DIR, "ai-eval-metis.json"), "utf8")) as Run;
const BASE = JSON.parse(readFileSync(path.join(DIR, "ai-eval.json"), "utf8")) as Run;

const OUTCOMES = ["answered", "handoff", "refused", "rejected_by_support_check", "other"];
const SUPPORT_REASONS = ["unsupported_answer", "support_check_failed"];

interface Item {
  id: string;
  lang: string;
  expected: string;
  outcome: string;
  httpStatus: number;
  routeAsExpected: boolean;
  question: string;
  reason?: string;
  handoffKind?: string;
  answer?: string;
  claimIds?: string[];
}

interface Row {
  id: string;
  without: string | null;
  with: string;
}

interface Run {
  schema: string;
  runDate: string;
  model: string;
  run?: { label?: string };
  totals: {
    questions: number;
    answered: number;
    handoff: number;
    refused: number;
    rejectedBySupportCheck?: number;
    other: number;
    routeAsExpected: number;
  };
  items: Item[];
  comparison?: {
    baseline: { file: string; label: string };
    supportOffRun: { label: string } | null;
    judgedBy: string;
    rows: Row[];
    transitions: Record<string, number>;
    changed: number;
    newlyRejected: { id: string; judgement: { verdict: string } | null; supportCheckOff: { outcome: string; answer: string | null } | null }[];
    newlyHandedOff: { id: string; kind: string | null; attribution: string }[];
    rejectionJudgements: { rejectionLooksRight: number; falseRejection: number; unclear: number };
  };
}

describe("ai-eval-metis.json (Metis-on run)", () => {
  it("has the schema and a run label", () => {
    expect(METIS.schema).toBe("besluitlens-ai-eval/1");
    expect(METIS.run?.label).toBe("metis-on");
    expect(METIS.model.length).toBeGreaterThan(0);
  });

  it("covers the same 24 questions as the baseline, in the same order", () => {
    expect(METIS.items.map((i) => i.id)).toEqual(BASE.items.map((i) => i.id));
    expect(METIS.items.length).toBe(24);
  });

  it("uses only known outcomes; support rejections carry a support-check reason and no answer text", () => {
    for (const item of METIS.items) {
      expect(OUTCOMES, item.id).toContain(item.outcome);
      if (item.outcome === "rejected_by_support_check") {
        expect(item.httpStatus, item.id).toBe(502);
        expect(SUPPORT_REASONS, item.id).toContain(item.reason);
        expect(item.answer, item.id).toBeUndefined();
      }
      if (item.outcome === "handoff") expect(typeof item.handoffKind, item.id).toBe("string");
    }
  });

  it("totals equal the counts derived from the per-item records", () => {
    const { items, totals } = METIS;
    const count = (outcome: string) => items.filter((i) => i.outcome === outcome).length;
    expect(totals.questions).toBe(items.length);
    expect(totals.answered).toBe(count("answered"));
    expect(totals.handoff).toBe(count("handoff"));
    expect(totals.refused).toBe(count("refused"));
    expect(totals.rejectedBySupportCheck).toBe(count("rejected_by_support_check"));
    expect(totals.other).toBe(count("other"));
    expect(totals.routeAsExpected).toBe(items.filter((i) => i.routeAsExpected).length);
  });

  it("a support rejection counts as an expected route only for an answerable question", () => {
    for (const item of METIS.items.filter((i) => i.outcome === "rejected_by_support_check")) {
      expect(item.expected, item.id).toBe("answered");
      expect(item.routeAsExpected, item.id).toBe(true);
    }
  });
});

describe("ai-eval-metis.json comparison", () => {
  const cmp = METIS.comparison;

  it("is present, names its baseline and says the judgement is the agent's", () => {
    expect(cmp).toBeDefined();
    expect(cmp?.baseline.file).toBe("ai-eval.json");
    expect(cmp?.baseline.label).toMatch(/no Metis/);
    expect(cmp?.supportOffRun?.label).toBe("metis-support-off");
    expect(cmp?.judgedBy).toMatch(/orchestrating agent/);
  });

  it("has one row per question, whose outcomes match the two runs", () => {
    expect(cmp?.rows.length).toBe(24);
    for (const row of cmp?.rows ?? []) {
      const now = METIS.items.find((i) => i.id === row.id);
      const before = BASE.items.find((i) => i.id === row.id);
      expect(row.with, row.id).toBe(now?.outcome);
      expect(row.without, row.id).toBe(before?.outcome);
    }
  });

  it("transitions and changed count are consistent with the rows", () => {
    const changed = (cmp?.rows ?? []).filter((r) => r.without !== r.with);
    expect(cmp?.changed).toBe(changed.length);
    const sum = Object.values(cmp?.transitions ?? {}).reduce((a, b) => a + b, 0);
    expect(sum).toBe(changed.length);
    for (const [key, n] of Object.entries(cmp?.transitions ?? {})) {
      const [from, to] = key.split("→");
      expect(changed.filter((r) => r.without === from && r.with === to).length, key).toBe(n);
    }
  });

  it("newly rejected items are exactly the answered → rejected changes, each with the support-off answer and a judgement", () => {
    const rows = (cmp?.rows ?? []).filter((r) => r.without === "answered" && r.with === "rejected_by_support_check");
    expect(cmp?.newlyRejected.map((x) => x.id).sort()).toEqual(rows.map((r) => r.id).sort());
    for (const x of cmp?.newlyRejected ?? []) {
      expect(x.supportCheckOff?.outcome, x.id).toBe("answered");
      expect(typeof x.supportCheckOff?.answer, x.id).toBe("string");
      expect(x.judgement, x.id).not.toBeNull();
    }
  });

  it("newly handed-off items are exactly the answered → handoff changes, attributed by inference", () => {
    const rows = (cmp?.rows ?? []).filter((r) => r.without === "answered" && r.with === "handoff");
    expect(cmp?.newlyHandedOff.map((x) => x.id).sort()).toEqual(rows.map((r) => r.id).sort());
    for (const x of cmp?.newlyHandedOff ?? []) expect(x.attribution, x.id).toMatch(/inferred/);
  });

  it("judgement counts equal the verdicts on the newly rejected items", () => {
    const verdicts = (cmp?.newlyRejected ?? []).map((x) => x.judgement?.verdict);
    expect(cmp?.rejectionJudgements.falseRejection).toBe(verdicts.filter((v) => v === "false_rejection").length);
    expect(cmp?.rejectionJudgements.rejectionLooksRight).toBe(verdicts.filter((v) => v === "rejection_looks_right").length);
    expect(cmp?.rejectionJudgements.unclear).toBe(verdicts.filter((v) => v === "unclear").length);
  });
});
