/**
 * Decision canvas: which statements from the example notice / explanation
 * get a "statement → evidence" card, and in which order.
 *
 * Pure and deterministic so tests can assert the contract: 1..5 items, every
 * item is a real claim of the package, and every item carries resolvable
 * evidence (the component resolves links through `resolveTarget`).
 */
import type { Claim, EvidencePackage } from "@/lib/evidence/types";

/** Preferred reading order: outcome first, boundaries last-ish. */
const PREFERRED: Claim["type"][] = [
  "outcome",
  "rule",
  "algorithm_role",
  "consequence",
  "boundary",
  "register",
];

/** Zorgtoeslag has no outcomes or rule labels; its canvas reads from the
 * notice's stated facts, the register's general statement, the trace boundary
 * and the general-guidance claims (the rights claim stays available in the
 * full claims list below the canvas). */
const PREFERRED_ZORG: Claim["type"][] = [
  "facts",
  "register",
  "boundary",
  "public_guidance",
];

export const CANVAS_MAX = 5;

export function canvasClaims(pkg: EvidencePackage): Claim[] {
  const preferred = pkg.domain === "zorgtoeslag" ? PREFERRED_ZORG : PREFERRED;
  const out: Claim[] = [];
  const seen = new Set<string>();
  for (const type of preferred) {
    for (const claim of pkg.claims) {
      if (claim.type === type && !seen.has(claim.id)) {
        out.push(claim);
        seen.add(claim.id);
      }
    }
    if (out.length >= CANVAS_MAX) break;
  }
  return out.slice(0, CANVAS_MAX);
}
