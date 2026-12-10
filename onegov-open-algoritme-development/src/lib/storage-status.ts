/**
 * The result of writing the ACTUAL draft, not a small storage probe.
 *
 * Autosave status, the blocked-storage warning and the leave confirmation all
 * derive from this store: `saved` means the real (potentially large) draft
 * payload was accepted by localStorage on its last write; `failed` means that
 * write was rejected (blocked storage or quota). A small probe can succeed
 * while the larger draft fails, so the probe is never the basis for these
 * user-facing guarantees.
 *
 * Exposed as a tiny external store (subscribe/getSnapshot) so the wizard can
 * read it with useSyncExternalStore — reporting a failure from inside the
 * persistence effect never calls setState directly.
 */
export type DraftSaveState = "idle" | "saved" | "failed";

let state: DraftSaveState = "idle";
const listeners = new Set<() => void>();

/** Record the outcome of one real draft write. */
export function reportDraftSave(ok: boolean): void {
  const next: DraftSaveState = ok ? "saved" : "failed";
  if (next === state) return;
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeDraftSave(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDraftSaveState(): DraftSaveState {
  return state;
}

/** SSR / hydration render: no write has happened yet. */
export function serverDraftSaveState(): DraftSaveState {
  return "idle";
}

/** Test helper: forget any recorded outcome. */
export function resetDraftSaveState(): void {
  state = "idle";
  for (const listener of listeners) listener();
}
