import { beforeEach, describe, expect, it } from "vitest";
import {
  clearDraftStash,
  clearStashedPending,
  peekStashedDraft,
  peekStashedPending,
  setStashedPending,
  stashDraft,
} from "@/lib/draft-memory";
import type { Saved } from "@/components/ProblemWizard";

const payload: Saved = {
  path: "question",
  facts: ["fact-a"],
  claims: ["claim-b"],
  other: false,
  text: "Tekst die niet bewaard kan worden.",
  draft: null,
};

describe("draft-memory (in-memory copy across history navigation)", () => {
  beforeEach(() => {
    clearDraftStash();
  });

  it("keeps the payload for the same package and never leaks it to another", () => {
    stashDraft("gezag-niet-te-bepalen", payload, "/nl/case/gezag-niet-te-bepalen");
    expect(peekStashedDraft("gezag-niet-te-bepalen")).toEqual(payload);
    expect(peekStashedDraft("gezamenlijk-ouderlijk-gezag")).toBeNull();
    expect(peekStashedPending("gezamenlijk-ouderlijk-gezag")).toBeNull();
  });

  it("tracks the interrupted guard dialog separately from the payload", () => {
    stashDraft("case-a", payload, "/nl/case/case-a");
    expect(peekStashedPending("case-a")).toBe("/nl/case/case-a");
    clearStashedPending();
    expect(peekStashedPending("case-a")).toBeNull();
    expect(peekStashedDraft("case-a")).toEqual(payload); // payload survives
    setStashedPending(null); // no-op on an existing stash
    expect(peekStashedDraft("case-a")).toEqual(payload);
  });

  it("setStashedPending never creates a stash from nothing", () => {
    setStashedPending("/somewhere");
    expect(peekStashedDraft("any")).toBeNull();
    expect(peekStashedPending("any")).toBeNull();
  });

  it("clearDraftStash drops everything and reports whether it had anything", () => {
    expect(clearDraftStash()).toBe(false);
    stashDraft("case-a", payload, null);
    expect(clearDraftStash()).toBe(true);
    expect(peekStashedDraft("case-a")).toBeNull();
    expect(peekStashedPending("case-a")).toBeNull();
    expect(clearDraftStash()).toBe(false);
  });

  it("a later stash overwrites the earlier one (leave refreshes the payload)", () => {
    stashDraft("case-a", payload, "/target");
    const edited: Saved = { ...payload, text: "Nieuwere tekst." };
    stashDraft("case-a", edited, null);
    expect(peekStashedDraft("case-a")).toEqual(edited);
    expect(peekStashedPending("case-a")).toBeNull();
  });
});
