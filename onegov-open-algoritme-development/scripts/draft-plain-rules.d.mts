/**
 * Types for the plain-rule drafting script (scripts/draft-plain-rules.mjs), so the unit tests
 * exercise the same pure helpers the CLI uses instead of a copy.
 */
export interface DraftChecks {
  jsonParses?: boolean;
  nlWords?: number;
  enWords?: number;
  maxWords?: boolean;
  numbersFromSource?: boolean;
  forbiddenPhrases?: boolean;
}

export interface DraftResult {
  ok: boolean;
  checks: DraftChecks;
  problems: string[];
}

export const MODEL: string;
export const ENDPOINT: string;
export const MAX_WORDS: number;
export const FORBIDDEN: string[];
export const SYSTEM_PROMPT: string;

export function sha256Hex(text: string): string;

export function checkDraft(sourceText: string, draft: { nl: string; en: string } | null): DraftResult;

export function curatedScenarioIds(contentSource: string): string[];

export function parseDraft(content: unknown): { nl: string; en: string } | null;
