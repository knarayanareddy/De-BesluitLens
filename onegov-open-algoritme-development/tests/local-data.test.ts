import { beforeEach, describe, expect, it } from "vitest";
import { clearAllLocal, countLocal, hasLocalData, loadLocal, removeLocal, saveLocal, storageAvailable } from "@/lib/browser";
import {
  getDraftSaveState,
  reportDraftSave,
  resetDraftSaveState,
  serverDraftSaveState,
  subscribeDraftSave,
} from "@/lib/storage-status";

// Minimal localStorage stub — browser.ts touches window.localStorage at call time.
const map = new Map<string, string>();
const storage = {
  get length() {
    return map.size;
  },
  key: (i: number) => [...map.keys()][i] ?? null,
  getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
  setItem: (k: string, v: string) => void map.set(k, v),
  removeItem: (k: string) => void map.delete(k),
  clear: () => map.clear(),
};
(globalThis as unknown as { window: { localStorage: typeof storage } }).window = { localStorage: storage };

beforeEach(() => map.clear());

describe("local data footprint and erase-all (P2-11)", () => {
  it("counts only this app's keys and leaves other sites' data alone", () => {
    saveLocal("problem:some-slug", { path: "a", facts: [], claims: [] });
    saveLocal("review:some-slug", { status: {}, log: [] });
    map.set("unrelated-app:key", "value");
    expect(countLocal()).toBe(2);
    expect(hasLocalData()).toBe(true);

    expect(clearAllLocal()).toBe(2);
    expect(countLocal()).toBe(0);
    expect(hasLocalData()).toBe(false);
    expect(map.get("unrelated-app:key")).toBe("value"); // never touch foreign keys
  });

  it("erases every kind of stored state: wizard draft, review log, judgements", () => {
    saveLocal("problem:a", { draft: "concept" });
    saveLocal("review:a", { log: [{ at: "now" }] });
    saveLocal("owner:judgements", { R06: "accepted" });
    expect(countLocal()).toBe(3);
    expect(clearAllLocal()).toBe(3);
    expect(loadLocal("problem:a")).toBeNull();
    expect(loadLocal("review:a")).toBeNull();
    expect(loadLocal("owner:judgements")).toBeNull();
  });

  it("round-trips and removes single keys", () => {
    saveLocal("k", { x: 1 });
    expect(loadLocal<{ x: number }>("k")).toEqual({ x: 1 });
    removeLocal("k");
    expect(loadLocal("k")).toBeNull();
    expect(countLocal()).toBe(0);
  });

  it("storageAvailable reflects working and blocked storage", () => {
    expect(storageAvailable()).toBe(true);
    const working = storage.setItem;
    storage.setItem = () => {
      throw new DOMException("denied", "SecurityError");
    };
    expect(storageAvailable()).toBe(false);
    storage.setItem = working;
    expect(storageAvailable()).toBe(true);
  });
});

describe("draft save status follows the REAL draft write, not a probe", () => {
  beforeEach(() => resetDraftSaveState());

  it("starts idle (server snapshot included) and records actual write results", () => {
    expect(serverDraftSaveState()).toBe("idle");
    expect(getDraftSaveState()).toBe("idle");
    reportDraftSave(true);
    expect(getDraftSaveState()).toBe("saved");
    reportDraftSave(false);
    expect(getDraftSaveState()).toBe("failed");
    // the status mirrors the last real write: a later success clears the failure
    reportDraftSave(true);
    expect(getDraftSaveState()).toBe("saved");
  });

  it("notifies subscribers only on change and supports unsubscribe", () => {
    let calls = 0;
    const off = subscribeDraftSave(() => {
      calls += 1;
    });
    reportDraftSave(true); // idle → saved
    reportDraftSave(true); // no change
    expect(calls).toBe(1);
    off();
    reportDraftSave(false);
    expect(calls).toBe(1);
    expect(getDraftSaveState()).toBe("failed");
  });

  it("a small probe can succeed while the large draft write fails (the review scenario)", () => {
    // probe: tiny value → accepted
    const probe = () => {
      try {
        storage.setItem("besluitlens:__probe", "1");
        storage.removeItem("besluitlens:__probe");
        return true;
      } catch {
        return false;
      }
    };
    // draft: large payload → rejected by quota
    const working = storage.setItem;
    storage.setItem = (k: string, v: string) => {
      if (v.length > 200) throw new DOMException("quota", "QuotaExceededError");
      void working(k, v);
    };
    expect(probe()).toBe(true); // the probe would claim storage is fine
    const ok = saveLocal("problem:x", { text: "y".repeat(400) }); // real draft write
    expect(ok).toBe(false);
    reportDraftSave(ok);
    expect(storageAvailable()).toBe(true); // probe still green…
    expect(getDraftSaveState()).toBe("failed"); // …but the UI must warn anyway
    storage.setItem = working;
  });
});
