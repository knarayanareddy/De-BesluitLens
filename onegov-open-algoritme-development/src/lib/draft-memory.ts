import type { Saved } from "@/components/ProblemWizard";

/**
 * In-memory stash for the wizard draft while localStorage cannot hold it
 * (blocked or quota-failed storage), plus the browser-history guard that
 * keeps that stash useful.
 *
 * Module scope lives as long as the SPA session, so the copy survives
 * client-side route changes — notably browser Back/Forward — where component
 * state is dropped on unmount. This is NOT storage: a full page load or
 * closing the tab destroys it, which is why the wizard still asks for
 * confirmation (beforeunload) on those exits while a draft is open.
 *
 * Written only while the draft cannot be persisted; dropped as soon as a real
 * save succeeds, the resident clears the draft, or the About-page erase-all
 * runs. Scoped by package slug so a different case never restores it.
 */
type Stash = { slug: string; payload: Saved; pendingNav: string | null };

let stash: Stash | null = null;

/** Keep the draft (and optionally the interrupted guard dialog target) in memory. */
export function stashDraft(slug: string, payload: Saved, pendingNav: string | null = null): void {
  stash = { slug, payload, pendingNav };
}

/** Refresh/clear only the pending-dialog marker of an existing stash. */
export function setStashedPending(pendingNav: string | null): void {
  if (stash) stash = { ...stash, pendingNav };
}

export function peekStashedDraft(slug: string): Saved | null {
  return stash && stash.slug === slug ? stash.payload : null;
}

/** Target of a history guard dialog that outlived its component (unmount during the undo). */
export function peekStashedPending(slug: string): string | null {
  return stash && stash.slug === slug ? stash.pendingNav : null;
}

export function clearStashedPending(): void {
  setStashedPending(null);
}

/**
 * Drop the in-memory copy (save succeeded, resident cleared, erase-all).
 * Returns whether anything was actually dropped, so UIs can report honestly.
 */
export function clearDraftStash(): boolean {
  const had = stash !== null;
  stash = null;
  return had;
}

/**
 * Browser-history guard for a wizard whose draft cannot be persisted.
 *
 * popstate cannot be cancelled: by the time it fires the URL has already
 * changed. When a history step moves away from the armed wizard, this handler
 * keeps the draft first (stashDraft), asks the component to show the stay /
 * recover / leave dialog, and then steps back to the entry the resident came
 * from. The undo's own popstate is recognised and ignored; if a browser
 * refuses the undo, the stash still restores the draft when the wizard is
 * shown again.
 *
 * The listener is registered at module evaluation — strictly before
 * Next.js registers its own popstate listener (a root effect during
 * hydration). Order matters: Next's handler can synchronously unmount the
 * wizard mid-dispatch, which removes a later-registered component listener
 * before its turn would run.
 */
type ArmedHistoryGuard = {
  slug: string;
  /** Pathname of the wizard entry; a popstate elsewhere is an exit. */
  path: string;
  getPayload: () => Saved;
  /** Show the dialog in the (possibly still mounted) wizard. */
  onExit: (target: string) => void;
};

let armed: ArmedHistoryGuard | null = null;
let historyUndoAt: number | null = null;
let approvedLeaveAt: number | null = null;

export function armHistoryGuard(g: ArmedHistoryGuard): void {
  armed = g;
}

export function disarmHistoryGuard(): void {
  armed = null;
}

/** A dialog-approved history leave (its popstate must not be re-undone). */
export function markApprovedHistoryLeave(): void {
  approvedLeaveAt = performance.now();
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    const g = armed;
    if (!g) return;
    const now = performance.now();
    if (approvedLeaveAt !== null) {
      // The dialog-approved leave completing: not a new exit.
      if (now - approvedLeaveAt < 1_500) {
        approvedLeaveAt = null;
        return;
      }
      approvedLeaveAt = null; // stale flag: fall through and protect
    }
    if (window.location.pathname === g.path) {
      historyUndoAt = null; // our undo landed (or a hash-only step)
      return;
    }
    if (historyUndoAt !== null && now - historyUndoAt >= 1_500) {
      historyUndoAt = null; // the undo never reported: treat as a new exit
    }
    const target = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    stashDraft(g.slug, g.getPayload(), target);
    g.onExit(target);
    historyUndoAt = now;
    window.history.go(1); // undo the step the resident just took
  });
}
