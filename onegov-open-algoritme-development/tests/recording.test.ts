import { describe, expect, it } from "vitest";
import {
  RECORDING_MIME_CANDIDATES,
  createSessionTimer,
  extensionForMime,
  pickRecordingMime,
  recordingFilename,
  type TimerFns,
} from "@/lib/companion/recording";

/**
 * Recording container negotiation (the review's format finding) and the
 * session-scoped auto-stop timer (the overlapping-timer finding).
 */
describe("container negotiation", () => {
  it("prefers Opus-in-WebM when the browser supports it", () => {
    expect(pickRecordingMime(() => true)).toBe(RECORDING_MIME_CANDIDATES[0]);
  });

  it("falls through the preference list to what is actually supported", () => {
    const onlyMp4 = (type: string) => type === "audio/mp4";
    expect(pickRecordingMime(onlyMp4)).toBe("audio/mp4");
    const noOpus = (type: string) => !type.includes("codecs");
    expect(pickRecordingMime(noOpus)).toBe("audio/webm");
  });

  it("returns null when nothing matches so the browser default is used", () => {
    expect(pickRecordingMime(() => false)).toBeNull();
  });

  it("derives the extension from the real container, not a hardcoded webm", () => {
    expect(extensionForMime("audio/webm;codecs=opus")).toBe("webm");
    expect(extensionForMime("audio/mp4")).toBe("m4a");
    expect(extensionForMime("audio/x-m4a")).toBe("m4a");
    expect(extensionForMime("audio/ogg;codecs=opus")).toBe("ogg");
    expect(extensionForMime("audio/mpeg")).toBe("mp3");
    expect(extensionForMime("application/octet-stream")).toBe("webm"); // safe default
  });

  it("builds a filename matching the recorded bytes", () => {
    expect(recordingFilename("audio/webm;codecs=opus")).toBe("question.webm");
    expect(recordingFilename("audio/mp4")).toBe("question.m4a");
    expect(recordingFilename("")).toBe("question.webm");
  });
});

/** Deterministic fake scheduler: capture every armed callback for firing. */
function fakeTimers() {
  const armed: { id: number; fn: () => void; ms: number }[] = [];
  const cleared: number[] = [];
  let seq = 0;
  const fns: TimerFns = {
    set: (fn, ms) => {
      const id = ++seq;
      armed.push({ id, fn, ms });
      return id;
    },
    clear: (id) => {
      cleared.push(id);
      const index = armed.findIndex((a) => a.id === id);
      if (index >= 0) armed.splice(index, 1);
    },
  };
  return {
    fns,
    cleared,
    /** Fire an armed callback by id (no-op if already cleared). */
    fire(id: number) {
      const index = armed.findIndex((a) => a.id === id);
      if (index < 0) return false;
      const [entry] = armed.splice(index, 1);
      entry.fn();
      return true;
    },
    pending: () => armed.map((a) => a.id),
  };
}

describe("session auto-stop timer", () => {
  it("fires exactly once when armed and not cancelled", () => {
    const timers = fakeTimers();
    let fired = 0;
    const timer = createSessionTimer(() => fired++, timers.fns);
    timer.start(30_000);
    expect(timers.pending()).toHaveLength(1);
    timers.fire(timers.pending()[0]);
    expect(fired).toBe(1);
    expect(timers.pending()).toHaveLength(0);
  });

  it("cancel (user pressed stop) prevents the callback entirely", () => {
    const timers = fakeTimers();
    let fired = 0;
    const timer = createSessionTimer(() => fired++, timers.fns);
    timer.start(30_000);
    const id = timers.pending()[0];
    timer.cancel();
    expect(timers.cleared).toContain(id);
    // even a stale queued invocation must not fire
    timers.fire(id);
    expect(fired).toBe(0);
  });

  it("stopping recording A and starting B: A's timeout cannot stop B early", () => {
    const timers = fakeTimers();
    let fired = 0;
    const timer = createSessionTimer(() => fired++, timers.fns);

    // Recording A
    timer.start(30_000);
    const staleA = timers.pending()[0];
    // User stops A → cancel, then starts B → re-arm
    timer.cancel();
    timer.start(30_000);
    const currentB = timers.pending()[0];
    expect(currentB).not.toBe(staleA);
    expect(timers.pending()).toEqual([currentB]);

    // A's callback was cleared from the scheduler: a late invocation is a
    // no-op and must not stop (fire for) the current session B.
    expect(timers.fire(staleA)).toBe(false);
    expect(fired).toBe(0);

    // B's own timeout still works normally
    expect(timers.fire(currentB)).toBe(true);
    expect(fired).toBe(1);
  });

  it("re-arming replaces the previous timeout instead of stacking", () => {
    const timers = fakeTimers();
    let fired = 0;
    const timer = createSessionTimer(() => fired++, timers.fns);
    timer.start(30_000);
    timer.start(30_000);
    timer.start(30_000);
    expect(timers.pending()).toHaveLength(1);
    timers.fire(timers.pending()[0]);
    expect(fired).toBe(1);
  });
});
