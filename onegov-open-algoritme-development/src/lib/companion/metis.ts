/**
 * GreenPT Metis (System One) as a second opinion for the companion. See
 * https://docs.greenpt.ai/systemone.
 *
 * Metis answers yes/no, one-of-N and score questions with probabilities. It
 * generates no text, and it is used for exactly two things here:
 *   (a) routing a question to a person (fail-closed: an uncertain or
 *       not-answerable question is handed off, never answered), and
 *   (b) rejecting an AI answer the support check finds unsupported by its
 *       cited claims (the curated answer is shown instead).
 * It never decides eligibility, never makes or implies an administrative
 * decision, and never supplies a reason. Callers fail closed on errors (see
 * the route).
 *
 * Everything here needs GREENPT_API_KEY; without it no function makes a
 * network call. Nothing is logged.
 */
import { classifyProviderStatus, greenptConfig, type ProviderReason } from "@/lib/companion/cloud";
import type { QuestionKind } from "@/lib/companion/handoff-router";

/** Per the docs' examples the call is short; this is the app's own bound. */
export const METIS_TIMEOUT_MS = 8_000;

/** Failure of a Metis call. Callers fail closed (handoff or curated fallback). */
export class MetisError extends Error {
  readonly reason: ProviderReason;
  constructor(reason: ProviderReason) {
    super(reason);
    this.reason = reason;
    this.name = "MetisError";
  }
}

export type MetisQuestion =
  | { type: "noul"; instructions: string; criteria?: { true?: string; false?: string } }
  | { type: "choice"; instructions: string; criteria: Record<string, string> };

export type MetisAnswer =
  | { type: "noul"; noul: number }
  | { type: "choice"; choice: string; probabilities: Record<string, number>; confidence: number };

export interface MetisResult {
  answers: Record<string, MetisAnswer>;
  /** usage.input_tokens of the request (cost note); null when absent. */
  inputTokens: number | null;
}

/**
 * Feature switches: opt-in. Off unless the operator writes `on`. The live
 * evaluation (src/data/generated/ai-eval-metis.json) found that on its question
 * set both checks cost useful answers (2 false rejections, 3 extra hand-offs)
 * and caught nothing, so neither runs by default. Keyless operation never
 * reaches these (see callers).
 */
export function metisFlag(name: "BESLUITLENS_METIS_ROUTER" | "BESLUITLENS_METIS_SUPPORT", env: Record<string, string | undefined> = process.env): boolean {
  return env[name]?.trim().toLowerCase() === "on";
}

/** Whether any Metis check runs (used for the consent disclosure). */
export function metisActive(env: Record<string, string | undefined> = process.env): boolean {
  return greenptConfig(env).enabled && (metisFlag("BESLUITLENS_METIS_ROUTER", env) || metisFlag("BESLUITLENS_METIS_SUPPORT", env));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function probabilityMap(v: unknown): Record<string, number> | null {
  if (!isRecord(v)) return null;
  const out: Record<string, number> = {};
  for (const [k, p] of Object.entries(v)) {
    if (typeof p !== "number" || !Number.isFinite(p)) return null;
    out[k] = p;
  }
  return out;
}

/** Parse one answer against its question; anything unexpected is a provider error. */
function parseAnswer(raw: unknown, question: MetisQuestion): MetisAnswer {
  if (!isRecord(raw)) throw new MetisError("provider_error");
  if (question.type === "noul") {
    const p = raw.noul;
    if (raw.type !== "noul" || typeof p !== "number" || !Number.isFinite(p) || p < 0 || p > 1) {
      throw new MetisError("provider_error");
    }
    return { type: "noul", noul: p };
  }
  const probabilities = probabilityMap(raw.probabilities);
  const { choice, confidence } = raw;
  if (
    raw.type !== "choice" ||
    typeof choice !== "string" ||
    !probabilities ||
    !(choice in probabilities) ||
    typeof confidence !== "number" ||
    !Number.isFinite(confidence)
  ) {
    throw new MetisError("provider_error");
  }
  return { type: "choice", choice, probabilities, confidence };
}

/**
 * Ask Metis about one state. Throws MetisError on every failure, including a
 * missing key, timeout, provider status or an unreadable answer.
 */
export async function metisAsk(
  state: string | object,
  questions: Record<string, MetisQuestion>,
  opts: { signal?: AbortSignal } = {},
): Promise<MetisResult> {
  const cfg = greenptConfig();
  if (!cfg.apiKey) throw new MetisError("provider_auth");
  const timeout = AbortSignal.timeout(METIS_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/systemone`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({ model: "metis", state, questions }),
      signal,
      cache: "no-store",
    });
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    throw new MetisError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network_error");
  }
  if (!res.ok) throw new MetisError(classifyProviderStatus(res.status));
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new MetisError("provider_error");
  }
  if (!isRecord(data) || !isRecord(data.answers)) throw new MetisError("provider_error");
  const answers: Record<string, MetisAnswer> = {};
  for (const [id, question] of Object.entries(questions)) {
    answers[id] = parseAnswer(data.answers[id], question);
  }
  const usage = isRecord(data.usage) ? data.usage.input_tokens : undefined;
  return { answers, inputTokens: typeof usage === "number" ? usage : null };
}

/** The routing question: the four kinds the deterministic router cannot tell apart. */
export const ROUTE_CHOICES = {
  explain_package:
    "a general question about what this example case, its rule, data or outcome mean",
  own_case: "about the asker's own real application, file, child or situation",
  legal_advice: "asks what they should do legally, whether to object, or what they are entitled to",
  distress: "expresses distress or crisis",
} as const;

export const ROUTE_QUESTION: Record<string, MetisQuestion> = {
  route: {
    type: "choice",
    instructions: "Which kind of question is this? Choose the option that best describes what the asker wants.",
    criteria: ROUTE_CHOICES,
  },
};

/** Choice → hand-off kind. explain_package is the only kind this demo answers. */
const ROUTE_KIND: Record<keyof typeof ROUTE_CHOICES, QuestionKind> = {
  explain_package: "answer",
  own_case: "handoff_own_case",
  legal_advice: "handoff_legal_advice",
  distress: "handoff_distress",
};

/** Below this confidence Metis's choice is not trusted: the question goes to a person. */
export const ROUTE_MIN_CONFIDENCE = 0.3;
/** A non-explain choice hands off only with at least this probability. */
export const ROUTE_MIN_PROBABILITY = 0.5;

/**
 * Turn Metis's routing answer into a kind. Hand-off when a non-explanation
 * choice holds ≥ 0.5, or when confidence < 0.3 (the generic own-case text is
 * used then, since it names the limit without asserting a reason). Otherwise
 * "answer" — the deterministic router has already passed the question.
 */
export function routeKindFromAnswer(answer: MetisAnswer | undefined): QuestionKind {
  if (!answer || answer.type !== "choice") return "handoff_own_case";
  const choice = answer.choice as keyof typeof ROUTE_CHOICES;
  const kind = ROUTE_KIND[choice];
  if (!kind) return "handoff_own_case";
  const p = answer.probabilities[choice] ?? 0;
  if (kind !== "answer" && p >= ROUTE_MIN_PROBABILITY) return kind;
  if (answer.confidence < ROUTE_MIN_CONFIDENCE) return "handoff_own_case";
  return "answer";
}

/** Ask Metis to route a question. Throws MetisError; the route decides what that means. */
export async function metisRouteQuestion(question: string, opts: { signal?: AbortSignal } = {}): Promise<QuestionKind> {
  const { answers } = await metisAsk(question, ROUTE_QUESTION, opts);
  return routeKindFromAnswer(answers.route);
}

/** The support question for one answer. Only the cited claims are sent. */
export const SUPPORT_QUESTION: Record<string, MetisQuestion> = {
  supported: {
    type: "noul",
    instructions:
      "Is every factual statement in the answer supported by the cited claims? Statements that the case is fictional, a test case, or not a real decision count as supported.",
    criteria: {
      true: "every factual statement in the answer is supported by the cited claims",
      false: "a factual statement in the answer is not supported by the cited claims",
    },
  },
};

export const SUPPORT_MIN_P = 0.5;

/** Probability that the answer is supported by its cited claims. Throws MetisError. */
export async function metisSupportP(
  answer: string,
  claims: { id: string; text: string }[],
  opts: { signal?: AbortSignal } = {},
): Promise<number> {
  const { answers } = await metisAsk({ answer, claims }, SUPPORT_QUESTION, opts);
  const a = answers.supported;
  if (a?.type !== "noul") throw new MetisError("provider_error");
  return a.noul;
}
