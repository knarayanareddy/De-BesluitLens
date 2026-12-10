/**
 * Thin capability detection for browser speech APIs.
 *
 * Detection only — no fallbacks are faked: when a constructor is missing the
 * caller must show an "unavailable" state instead of pretending to listen.
 */

export interface RecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
}

export interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export type RecognitionCtor = new () => RecognitionLike;

/** Returns the Web Speech Recognition constructor, or null when unsupported. */
export function getRecognitionCtor(win?: Window): RecognitionCtor | null {
  if (!win) return null;
  const w = win as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function" ? (ctor as RecognitionCtor) : null;
}

/** BCP-47 tag for utterances / recognition in the given UI language. */
export function speechLang(lang: "nl" | "en"): string {
  return lang === "nl" ? "nl-NL" : "en-US";
}
