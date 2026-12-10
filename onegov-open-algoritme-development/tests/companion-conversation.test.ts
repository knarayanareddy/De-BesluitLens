import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appendTurn,
  clearTurns,
  getConsentSnapshot,
  getTurns,
  grantConsent,
  nextTurnId,
  subscribeConversation,
} from "@/lib/companion/conversation";
import type { CompanionTurn } from "@/lib/companion/conversation";

function turn(question: string, pkgSlug = ""): CompanionTurn {
  return {
    id: nextTurnId(),
    question,
    mode: "curated",
    status: "answered",
    chip: "curated",
    answer: `answer to ${question}`,
    evidence: { claimIds: [], sourceIds: [] },
    actions: [],
    showScope: false,
    pkgSlug,
  };
}

const KEY_A = "nl:case:gezag-niet-te-bepalen";
const KEY_B = "nl:case:gezamenlijk-ouderlijk-gezag";
const KEY_GENERAL = "nl:general";

describe("conversation store scoping", () => {
  beforeEach(() => {
    clearTurns(KEY_A);
    clearTurns(KEY_B);
    clearTurns(KEY_GENERAL);
  });

  it("keeps conversations isolated per context key", () => {
    appendTurn(KEY_A, turn("vraag A"));
    appendTurn(KEY_B, turn("vraag B"));
    appendTurn(KEY_GENERAL, turn("algemene vraag"));
    expect(getTurns(KEY_A).map((t) => t.question)).toEqual(["vraag A"]);
    expect(getTurns(KEY_B).map((t) => t.question)).toEqual(["vraag B"]);
    expect(getTurns(KEY_GENERAL).map((t) => t.question)).toEqual(["algemene vraag"]);
  });

  it("a different case never sees another case's turns (stale-context guard)", () => {
    appendTurn(KEY_A, turn("wat betekent dit voor geval A?", "gezag-niet-te-bepalen"));
    // switching to case B: fresh conversation, prior turns stay under A's key
    expect(getTurns(KEY_B)).toEqual([]);
    expect(getTurns(KEY_A)).toHaveLength(1);
  });

  it("clear only affects the current context", () => {
    appendTurn(KEY_A, turn("een"));
    appendTurn(KEY_GENERAL, turn("twee"));
    clearTurns(KEY_A);
    expect(getTurns(KEY_A)).toEqual([]);
    expect(getTurns(KEY_GENERAL)).toHaveLength(1);
  });

  it("notifies subscribers on append and clear", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConversation(listener);
    appendTurn(KEY_A, turn("hoi"));
    expect(listener).toHaveBeenCalledTimes(1);
    clearTurns(KEY_A);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    appendTurn(KEY_A, turn("daarna"));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("returns a stable empty snapshot for unknown keys", () => {
    const first = getTurns("nope:never-created");
    const second = getTurns("nope:never-created");
    expect(first).toBe(second);
    expect(first).toEqual([]);
  });

  it("evicts the oldest conversations beyond the cap", () => {
    for (let i = 0; i < 10; i++) {
      appendTurn(`evict:key:${i}`, turn(`q${i}`));
    }
    // 10 keys appended → cap 8 keeps the most recent, drops the oldest
    expect(getTurns("evict:key:0")).toEqual([]);
    expect(getTurns("evict:key:9")).toHaveLength(1);
    for (let i = 0; i < 10; i++) clearTurns(`evict:key:${i}`);
  });

  it("never writes to browser storage (no silent persistence)", () => {
    const local = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
    const session = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);
    appendTurn(KEY_A, turn("niet bewaren"));
    getTurns(KEY_A);
    clearTurns(KEY_A);
    expect(local.setItem).not.toHaveBeenCalled();
    expect(local.getItem).not.toHaveBeenCalled();
    expect(session.setItem).not.toHaveBeenCalled();
    expect(session.getItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("cloud consent (page session, never persisted)", () => {
  it("remembers granted features independently and idempotently", () => {
    const before = getConsentSnapshot();
    grantConsent("ai");
    const after = getConsentSnapshot();
    expect(after.ai).toBe(true);
    expect(after.stt).toBe(before.stt);
    expect(after.tts).toBe(before.tts);
    // immutable snapshot: previous reference unchanged
    expect(before.ai).toBe(false);
    grantConsent("ai");
    expect(getConsentSnapshot()).toBe(after);
  });
});
