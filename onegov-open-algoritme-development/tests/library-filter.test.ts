import { describe, expect, it } from "vitest";
import { hasWarningTag, matchesTagFilter, WARNING_TAGS } from "@/lib/library";

describe("library tag filter semantics", () => {
  it("defines exactly the two verification-warning tags", () => {
    expect([...WARNING_TAGS]).toEqual(["skip-verify", "to-do"]);
  });

  it("hasWarningTag matches only skip-verify / to-do", () => {
    expect(hasWarningTag(["skip-verify"])).toBe(true);
    expect(hasWarningTag(["to-do"])).toBe(true);
    expect(hasWarningTag(["nieuw", "to-do"])).toBe(true);
    expect(hasWarningTag(["nieuw"])).toBe(false);
    expect(hasWarningTag([])).toBe(false);
  });

  it('the "tagged" filter does not sweep in unrelated tags such as nieuw', () => {
    // Regression: the old filter was `e.tags.length > 0`, which matched the
    // 2 dataset entries tagged only `nieuw` as if they were warnings.
    expect(matchesTagFilter(["nieuw"], "tagged")).toBe(false);
    expect(matchesTagFilter(["skip-verify"], "tagged")).toBe(true);
    expect(matchesTagFilter([], "tagged")).toBe(false);
  });

  it('the "untagged" filter is the exact complement', () => {
    expect(matchesTagFilter(["nieuw"], "untagged")).toBe(true);
    expect(matchesTagFilter(["to-do"], "untagged")).toBe(false);
    expect(matchesTagFilter([], "untagged")).toBe(true);
  });

  it('the "" (all) filter accepts everything', () => {
    expect(matchesTagFilter([], "")).toBe(true);
    expect(matchesTagFilter(["nieuw"], "")).toBe(true);
    expect(matchesTagFilter(["skip-verify"], "")).toBe(true);
  });
});
