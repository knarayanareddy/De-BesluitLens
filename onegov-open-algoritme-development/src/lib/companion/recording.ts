/**
 * Recording helpers for the cloud STT flow: container negotiation, filename
 * derivation and the auto-stop session timer.
 *
 * The browser's default MediaRecorder container is not always WebM (mobile
 * Safari records MP4/AAC), so the upload filename and MIME must follow the
 * actual recording — a fixed `question.webm` can disagree with the bytes.
 *
 * The 30 s auto-stop timer is session-scoped: stopping recording A and
 * starting B must never let A's stale timeout stop B early (the review's
 * overlapping-timer finding). One timer instance per panel, `start()`
 * replaces any pending timeout and `cancel()` clears it on stop/error/unmount.
 */

/** Preference order: Opus-in-WebM first (provider-friendly), then MP4, OGG. */
export const RECORDING_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

/**
 * Pick the recording MIME type to request from MediaRecorder, or null to
 * accept the browser default (then the default's own type is used).
 */
export function pickRecordingMime(isSupported: (type: string) => boolean): string | null {
  for (const type of RECORDING_MIME_CANDIDATES) {
    if (isSupported(type)) return type;
  }
  return null;
}

/** File extension matching the recorded container (drives the provider hint). */
export function extensionForMime(mime: string): "webm" | "mp4" | "ogg" | "m4a" | "mp3" {
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base === "audio/mp4" || base === "audio/x-m4a" || base === "audio/m4a") return "m4a";
  if (base === "audio/ogg" || base === "audio/opus") return "ogg";
  if (base === "audio/mpeg" || base === "audio/mp3") return "mp3";
  return "webm";
}

/** Upload filename that matches the actual container. */
export function recordingFilename(mime: string): string {
  return `question.${extensionForMime(mime)}`;
}

export interface SessionTimer {
  /** Arm (or re-arm) the timeout; any pending timeout is cancelled first. */
  start(ms: number): void;
  /** Cancel the pending timeout (stop, error, unmount). */
  cancel(): void;
}

export interface TimerFns {
  set: (fn: () => void, ms: number) => number;
  clear: (id: number) => void;
}

const defaultTimerFns: TimerFns = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (id) => window.clearTimeout(id),
};

/**
 * A single-shot timeout bound to one recording session. After `cancel()` or
 * a fired run, the callback cannot fire again; a new `start()` never reuses
 * the previous session's callback. Each arm carries a sequence token so even
 * an already-queued stale callback (race after clearTimeout) neither fires
 * nor clobbers the newer session's timeout id.
 */
export function createSessionTimer(onFire: () => void, fns: TimerFns = defaultTimerFns): SessionTimer {
  let id: number | null = null;
  let arm = 0;
  return {
    start(ms: number): void {
      if (id !== null) fns.clear(id);
      const token = ++arm;
      id = fns.set(() => {
        if (token !== arm) return; // stale session: do not fire, do not clobber
        id = null;
        onFire();
      }, ms);
    },
    cancel(): void {
      if (id !== null) fns.clear(id);
      id = null;
      arm += 1;
    },
  };
}
