/**
 * Deterministic question routing for the resident companion.
 *
 * No network, no model: a question is normalised and matched against the
 * keyword phrases of the curated cards that apply to the package. Ties are
 * broken by card order, so routing is reproducible in tests. When nothing
 * matches (or the question looks like it contains an identifier) a hidden
 * fallback card is returned instead of an invented answer.
 */
import type { EvidencePackage } from "@/lib/evidence/types";
import {
  applicable,
  CARDS,
  cardById,
  fillAnswer,
  looksLikeIdentifier,
  type AnswerCard,
} from "./answers";
import { classifyQuestion, handoffCard, type QuestionKind } from "./handoff-router";

/**
 * Where a question was routed. `answer` = a curated card matched; `no_match` =
 * the honest fallback; the rest are refusals or hand-offs (no AI call).
 */
export type CompanionRoute =
  | "answer"
  | "no_match"
  | "refuse_identifier"
  | Exclude<QuestionKind, "answer">;

export interface RoutedAnswer {
  card: AnswerCard;
  answer: string;
  score: number;
  route: CompanionRoute;
}

export function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreCard(card: AnswerCard, question: string, lang: "nl" | "en"): number {
  const keywords = card.match[lang];
  // Space-padded whole-phrase matching: "verwacht" must not match
  // "weersverwachting", "object" must not match "objectief".
  const padded = ` ${question} `;
  let score = 0;
  for (const kw of keywords) {
    const phrase = normalise(kw);
    if (phrase && padded.includes(` ${phrase} `)) score += phrase.split(" ").length;
  }
  return score;
}

/**
 * Route a free-text question to a curated card for this package.
 * Never returns an inapplicable card (case isolation) and never invents text:
 * unmatched questions get the hidden `clarification` / `no-match` cards, and
 * identifier-looking input gets the `privacy` interrupt first.
 */
export function routeQuestion(
  pkg: EvidencePackage,
  text: string,
  lang: "nl" | "en",
): RoutedAnswer {
  const privacy = cardById("privacy")!;
  if (looksLikeIdentifier(text)) {
    return { card: privacy, answer: fillAnswer(privacy, pkg, lang), score: 99, route: "refuse_identifier" };
  }
  // Hand-offs come before any curated matching: a question this demo must not
  // answer (own case, legal advice, distress) never reaches a curated card.
  const kind = classifyQuestion(text, lang);
  if (kind === "out_of_scope") {
    const card = cardById("no-match")!;
    return { card, answer: fillAnswer(card, pkg, lang), score: 0, route: kind };
  }
  if (kind !== "answer") {
    const card = handoffCard(kind, text);
    return { card, answer: fillAnswer(card, pkg, lang), score: 99, route: kind };
  }
  const normalised = normalise(text);
  const candidates = CARDS.filter((c) => !c.hidden && applicable(c, pkg));
  let best: { card: AnswerCard; score: number } | null = null;
  for (const card of candidates) {
    const score = scoreCard(card, normalised, lang);
    if (score > 0 && (!best || score > best.score)) best = { card, score };
  }
  if (best && best.score >= 1) {
    return { card: best.card, answer: fillAnswer(best.card, pkg, lang), score: best.score, route: "answer" };
  }
  // No curated match: the clarification card nudges towards the suggested
  // questions; the stronger no-match card is used when the question is long
  // enough that we are sure it is not just phrased oddly.
  const fallback =
    normalised.split(" ").length >= 4 ? cardById("no-match")! : cardById("clarification")!;
  return { card: fallback, answer: fillAnswer(fallback, pkg, lang), score: 0, route: "no_match" };
}
