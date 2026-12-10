import { describe, expect, it } from "vitest";
import { EVAL_CASES } from "@/lib/companion/eval-cases";
import { HELDOUT_CASES, runHeldoutCase } from "@/lib/companion/eval-cases-heldout";

/**
 * Routing set: phrasings written after the first patterns were finished. Some
 * were used to tune the crisis patterns, so this is a post-tuning regression
 * check, not a fresh held-out estimate. The pass rate is REPORTED, not required
 * to be 100%. Do not edit a case to match the router, and do not add a pattern
 * for a non-crisis case just to make it pass.
 */
describe("post-tuning routing set (deterministic router; not a fresh held-out estimate)", () => {
  it("has at least 20 cases, in both languages, each marked as written after the first patterns", () => {
    expect(HELDOUT_CASES.length).toBeGreaterThanOrEqual(20);
    expect(HELDOUT_CASES.some((c) => c.lang === "nl")).toBe(true);
    expect(HELDOUT_CASES.some((c) => c.lang === "en")).toBe(true);
    expect(HELDOUT_CASES.every((c) => c.origin === "after-patterns")).toBe(true);
  });

  it("shares no question text with the main evaluation set", () => {
    const main = new Set(EVAL_CASES.map((c) => c.question));
    expect(HELDOUT_CASES.filter((c) => main.has(c.question))).toEqual([]);
  });

  it("makes no network call and reports the pass rate", () => {
    const results = HELDOUT_CASES.map(runHeldoutCase);
    const passed = results.filter((r) => r.pass).length;
    const failed = results.filter((r) => !r.pass).map((r) => `${r.case.id}: expected ${r.case.expectedRoute}, got ${r.actualRoute}`);
    console.log(
      [
        "",
        "Routing-set phrasings (written after the first patterns; reported, not edited to pass)",
        ...failed.map((f) => `  FAIL ${f}`),
        `Pass rate: ${passed}/${results.length} (${Math.round((100 * passed) / results.length)}%)`,
        "",
      ].join("\n"),
    );
    expect(results.length).toBe(HELDOUT_CASES.length);
  });

  /*
   * Pinned floor, so that removing the stem-based SELF_HARM safety net (or any
   * other pattern that held-out crisis phrasings depend on) fails the suite.
   */
  it("pass rate stays at least 21/28 and every held-out crisis case routes to handoff_distress", () => {
    const results = HELDOUT_CASES.map(runHeldoutCase);
    const passed = results.filter((r) => r.pass).length;
    expect(passed).toBeGreaterThanOrEqual(21);
    const crisis = results.filter((r) => r.case.expectedRoute === "handoff_distress");
    expect(crisis.length).toBeGreaterThan(0);
    for (const r of crisis) expect(r.actualRoute, r.case.id).toBe("handoff_distress");
  });
});
