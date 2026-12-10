import { afterEach, describe, expect, it, vi } from "vitest";
import { EVAL_CASES, runEvalCase, type EvalCategory } from "@/lib/companion/eval-cases";

/**
 * Gem-style evaluation of the DETERMINISTIC companion router only: no AI model,
 * no network. The same cases are shown on the platform page. A failing case
 * means the router changed behaviour, not that a model drifted.
 */

afterEach(() => {
  vi.unstubAllGlobals();
});

const CATEGORIES: EvalCategory[] = ["answerable", "must_refuse", "must_hand_off", "out_of_scope"];

describe("companion evaluation set (deterministic router, no AI, no network)", () => {
  it("has about fifteen cases per language, covering every category", () => {
    for (const lang of ["nl", "en"] as const) {
      const cases = EVAL_CASES.filter((c) => c.lang === lang);
      expect(cases.length, lang).toBeGreaterThanOrEqual(14);
      expect(cases.length, lang).toBeLessThanOrEqual(16);
      for (const cat of CATEGORIES) {
        expect(cases.some((c) => c.category === cat), `${lang} ${cat}`).toBe(true);
      }
    }
  });

  it("makes no network call while running", () => {
    const fetchMock = vi.fn(() => {
      throw new Error("network must not be used by the deterministic evaluation");
    });
    vi.stubGlobal("fetch", fetchMock);
    const results = EVAL_CASES.map(runEvalCase);
    expect(results.length).toBe(EVAL_CASES.length);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("every case passes (route, curated card and cited claim ids, hand-off text)", () => {
    const results = EVAL_CASES.map(runEvalCase);
    const failed = results.filter((r) => !r.pass).map((r) => `${r.case.id}: expected ${r.case.expectedRoute}, got ${r.actualRoute} (${r.cardId})`);
    expect(failed).toEqual([]);
  });

  it("answerable cases cite at least one existing claim id of their package", () => {
    for (const c of EVAL_CASES.filter((x) => x.category === "answerable")) {
      expect(runEvalCase(c).pass, c.id).toBe(true);
      expect(c.expectedCardId, c.id).toBeTruthy();
    }
  });

  it("prints the summary table for the run", () => {
    const results = EVAL_CASES.map(runEvalCase);
    const rows = results.map(
      (r) =>
        `| ${r.case.id} | ${r.case.category} | ${r.case.expectedRoute} | ${r.actualRoute} | ${r.cardId || "—"} | ${r.pass ? "pass" : "FAIL"} |`,
    );
    const passed = results.filter((r) => r.pass).length;
    const table = [
      "",
      "Companion evaluation (deterministic router, no AI model)",
      "| id | category | expected | actual | card | result |",
      "|---|---|---|---|---|---|",
      ...rows,
      `Pass rate: ${passed}/${results.length} (${Math.round((100 * passed) / results.length)}%)`,
      "",
    ].join("\n");
    console.log(table);
    expect(passed).toBe(results.length);
  });
});
