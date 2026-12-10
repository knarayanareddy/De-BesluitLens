import { describe, expect, it } from "vitest";
import { parseResidentView, parseTimelineState, parseWizardStep, WIZARD_STEP_COUNT } from "@/lib/url-state";

describe("parseResidentView (?view=)", () => {
  it("accepts the three disclosure levels", () => {
    expect(parseResidentView("overview")).toBe("overview");
    expect(parseResidentView("why")).toBe("why");
    expect(parseResidentView("evidence")).toBe("evidence");
  });
  it("falls back to overview for anything else", () => {
    expect(parseResidentView("nonsense")).toBe("overview");
    expect(parseResidentView("")).toBe("overview");
    expect(parseResidentView(undefined)).toBe("overview");
    expect(parseResidentView(null)).toBe("overview");
  });
});

describe("parseTimelineState (?state=)", () => {
  it("accepts the five simulated states", () => {
    for (const s of ["events", "none", "disconnected", "unavailable", "unknown"]) {
      expect(parseTimelineState(s)).toBe(s);
    }
  });
  it("falls back to events for anything else", () => {
    expect(parseTimelineState("connected")).toBe("events");
    expect(parseTimelineState(undefined)).toBe("events");
  });
});

describe("parseWizardStep (?step=)", () => {
  it("parses a valid step", () => {
    expect(parseWizardStep("3")).toBe(3);
    expect(parseWizardStep("1")).toBe(1);
  });
  it("clamps out-of-range steps", () => {
    expect(parseWizardStep("0")).toBe(1);
    expect(parseWizardStep(String(WIZARD_STEP_COUNT + 5))).toBe(WIZARD_STEP_COUNT);
  });
  it("returns step 1 for missing or unparsable values", () => {
    expect(parseWizardStep(undefined)).toBe(1);
    expect(parseWizardStep(null)).toBe(1);
    expect(parseWizardStep("")).toBe(1);
    expect(parseWizardStep("abc")).toBe(1);
    expect(parseWizardStep("2.9")).toBe(2);
  });
});
