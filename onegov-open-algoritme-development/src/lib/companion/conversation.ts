/**
 * In-memory conversation + consent session state for the Ask BesluitLens
 * companion.
 *
 * Turns are scoped by a context key (language + mode + selected example) so
 * that a conversation deliberately survives same-context client-side
 * navigation while answers from another case, comparison or language can
 * never be presented as belonging to the current one. State lives only in
 * module memory: nothing is written to localStorage/sessionStorage, and a
 * full page reload starts empty (the UI says so).
 *
 * Consent (per cloud feature) is remembered for the page session across
 * dialog open/close, but never persisted.
 */
import type { AnswerAction, AnswerStatus, ResolvedEvidence } from "./answers";
import type { ChecklistItem } from "./reviewer-mode";

export interface CompanionTurn {
  id: number;
  question: string;
  mode: "curated" | "ai";
  status: AnswerStatus;
  chip: "curated" | "none" | "privacy" | "handoff";
  answer: string;
  evidence: ResolvedEvidence;
  actions: AnswerAction[];
  showScope: boolean;
  aiFailed?: boolean;
  /** The package this turn is grounded in ("" for general site-help). */
  pkgSlug: string;
  /** Optional scope label, e.g. a comparison part ("Deel A"). */
  scopeLabel?: string;
  /** Reviewer scope: the deterministic checklist (no AI key, or AI failed). */
  checklist?: ChecklistItem[];
  /** Reviewer scope: an AI suggestion for the expert (validated against the package). */
  reviewer?: boolean;
}

const EMPTY: CompanionTurn[] = [];

/** Bounded number of remembered conversations (oldest evicted first). */
const KEY_LIMIT = 8;

let turnSeq = 0;
export function nextTurnId(): number {
  return ++turnSeq;
}

const byKey = new Map<string, CompanionTurn[]>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeConversation(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Snapshot for useSyncExternalStore: stable reference between updates. */
export function getTurns(key: string): CompanionTurn[] {
  return byKey.get(key) ?? EMPTY;
}

function evict(oldKey: string): void {
  while (byKey.size > KEY_LIMIT) {
    for (const key of byKey.keys()) {
      if (key !== oldKey) {
        byKey.delete(key);
        break;
      }
    }
  }
}

export function appendTurn(key: string, turn: CompanionTurn): void {
  const current = byKey.get(key) ?? [];
  byKey.set(key, [...current, turn]);
  evict(key);
  emit();
}

export function clearTurns(key: string): void {
  if (!byKey.has(key)) return;
  byKey.delete(key);
  emit();
}

/* ------------------------- cloud consent (session) ------------------------ */

export type ConsentKind = "ai" | "stt" | "tts";

let consentState: Record<ConsentKind, boolean> = { ai: false, stt: false, tts: false };

export function getConsentSnapshot(): Record<ConsentKind, boolean> {
  return consentState;
}

export function grantConsent(kind: ConsentKind): void {
  if (consentState[kind]) return;
  consentState = { ...consentState, [kind]: true };
  emit();
}
