import type { TimelineState } from "@/lib/evidence/types";

/**
 * Parsers for state that travels in the query string (?view=, ?state=, ?step=).
 * Kept in a non-client module so server pages can validate values before
 * passing them down as props — the server therefore renders the correct
 * initial state and no client-side "read the URL in an effect" pass is needed.
 */

/** Resident disclosure tabs; order matters for keyboard navigation. */
export const RESIDENT_VIEWS = ["overview", "why", "evidence", "ask"] as const;
export type ResidentViewId = (typeof RESIDENT_VIEWS)[number];

/** Simulated data-processing timeline states. */
export const TIMELINE_STATES = ["events", "none", "disconnected", "unavailable", "unknown"] as const;

/** Steps in the guided problem wizard. */
export const WIZARD_STEP_COUNT = 4;

export function parseResidentView(value: string | null | undefined): ResidentViewId {
  if (value && (RESIDENT_VIEWS as readonly string[]).includes(value)) return value as ResidentViewId;
  return "overview";
}

export function parseTimelineState(value: string | null | undefined): TimelineState {
  if (value && (TIMELINE_STATES as readonly string[]).includes(value)) return value as TimelineState;
  return "events";
}

/** Clamps ?step= to 1..WIZARD_STEP_COUNT; anything unparsable becomes step 1. */
export function parseWizardStep(value: string | null | undefined): number {
  const n = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n)) return 1;
  return Math.min(WIZARD_STEP_COUNT, Math.max(1, n));
}

/**
 * ?demo=1 shows the demonstration annotations (chips, stamp, scenario id, the
 * fixture kicker and the start-fact counts). Default OFF: those are meta-labels
 * for this prototype, not part of what a resident needs to read — the global
 * shell banner and the "example letter" label stay visible in both modes.
 */
export function parseDemo(value: string | null | undefined): boolean {
  return value === "1" || value === "true";
}
