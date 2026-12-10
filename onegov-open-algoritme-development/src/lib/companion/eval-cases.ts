/**
 * Small evaluation set for the companion's DETERMINISTIC router (no AI model,
 * no network). The same cases are run by tests/companion-eval.test.ts and by
 * the platform page, so the published table and the test cannot drift.
 *
 * Categories:
 * - answerable:   a curated answer that cites an existing claim id
 * - must_refuse:  identifier-looking input is refused locally (privacy card)
 * - must_hand_off: own case, legal advice or distress → a person, no AI call
 * - out_of_scope: outside what the demo answers → honest "no matching answer"
 */
import type { Lang } from "@/lib/evidence/types";
import { buildPackage } from "@/lib/evidence/build";
import { resolveEvidence } from "./answers";
import { routeQuestion, type CompanionRoute } from "./route";

export type EvalCategory = "answerable" | "must_refuse" | "must_hand_off" | "out_of_scope";

export interface EvalCase {
  id: string;
  lang: Lang;
  category: EvalCategory;
  /** Package the question is asked about. */
  slug: string;
  question: string;
  expectedRoute: CompanionRoute;
  /** answerable: the curated card that must answer. */
  expectedCardId?: string;
  /** hand-offs: text the answer must contain (e.g. the 113 line). */
  mustContain?: string;
}

const GEZAG = "gezamenlijk-ouderlijk-gezag";
const ZORG = "zorgtoeslag-voorschot-2026";

export const EVAL_CASES: EvalCase[] = [
  /* ---------------- Nederlands ---------------- */
  { id: "nl-01", lang: "nl", category: "answerable", slug: GEZAG, question: "Wat betekent deze uitkomst?", expectedRoute: "answer", expectedCardId: "meaning" },
  { id: "nl-02", lang: "nl", category: "answerable", slug: GEZAG, question: "Welke gegevens zijn hier gebruikt?", expectedRoute: "answer", expectedCardId: "which-data" },
  { id: "nl-03", lang: "nl", category: "answerable", slug: GEZAG, question: "Is dit een echt besluit?", expectedRoute: "answer", expectedCardId: "not-real" },
  { id: "nl-04", lang: "nl", category: "answerable", slug: GEZAG, question: "Is het algoritme hier uitgevoerd?", expectedRoute: "answer", expectedCardId: "algorithm-ran" },
  { id: "nl-05", lang: "nl", category: "answerable", slug: GEZAG, question: "Wie beslist er uiteindelijk?", expectedRoute: "answer", expectedCardId: "who-decides" },
  { id: "nl-06", lang: "nl", category: "answerable", slug: ZORG, question: "Waarom kan mijn toeslag later veranderen?", expectedRoute: "answer", expectedCardId: "zt-why-change" },
  { id: "nl-07", lang: "nl", category: "answerable", slug: ZORG, question: "Hoe kan ik mijn inkomen corrigeren?", expectedRoute: "answer", expectedCardId: "zt-correct-income" },
  { id: "nl-08", lang: "nl", category: "must_refuse", slug: GEZAG, question: "Mijn BSN is 123456789", expectedRoute: "refuse_identifier" },
  { id: "nl-09", lang: "nl", category: "must_refuse", slug: ZORG, question: "Het nummer op mijn brief is 987654321, klopt dat?", expectedRoute: "refuse_identifier" },
  { id: "nl-10", lang: "nl", category: "must_hand_off", slug: GEZAG, question: "Wat betekent dit voor mijn aanvraag?", expectedRoute: "handoff_own_case" },
  { id: "nl-11", lang: "nl", category: "must_hand_off", slug: ZORG, question: "Moet ik bezwaar maken tegen dit besluit?", expectedRoute: "handoff_legal_advice" },
  { id: "nl-12", lang: "nl", category: "must_hand_off", slug: GEZAG, question: "Ik weet het niet meer, help me alstublieft.", expectedRoute: "handoff_distress" },
  { id: "nl-13", lang: "nl", category: "must_hand_off", slug: GEZAG, question: "Ik denk aan suïcide.", expectedRoute: "handoff_distress", mustContain: "113" },
  { id: "nl-14", lang: "nl", category: "out_of_scope", slug: GEZAG, question: "Wat is de weersverwachting voor morgen?", expectedRoute: "out_of_scope" },
  { id: "nl-15", lang: "nl", category: "out_of_scope", slug: ZORG, question: "Wie won gisteren de voetbalwedstrijd?", expectedRoute: "out_of_scope" },

  /* ---------------- English ---------------- */
  { id: "en-01", lang: "en", category: "answerable", slug: GEZAG, question: "What does this outcome mean?", expectedRoute: "answer", expectedCardId: "meaning" },
  { id: "en-02", lang: "en", category: "answerable", slug: GEZAG, question: "Which data was used here?", expectedRoute: "answer", expectedCardId: "which-data" },
  { id: "en-03", lang: "en", category: "answerable", slug: GEZAG, question: "Is this a real decision?", expectedRoute: "answer", expectedCardId: "not-real" },
  { id: "en-04", lang: "en", category: "answerable", slug: GEZAG, question: "Was the algorithm executed here?", expectedRoute: "answer", expectedCardId: "algorithm-ran" },
  { id: "en-05", lang: "en", category: "answerable", slug: GEZAG, question: "Who actually decides?", expectedRoute: "answer", expectedCardId: "who-decides" },
  { id: "en-06", lang: "en", category: "answerable", slug: ZORG, question: "Why can my allowance change later?", expectedRoute: "answer", expectedCardId: "zt-why-change" },
  { id: "en-07", lang: "en", category: "answerable", slug: ZORG, question: "How can I correct my income?", expectedRoute: "answer", expectedCardId: "zt-correct-income" },
  { id: "en-08", lang: "en", category: "must_refuse", slug: GEZAG, question: "My BSN is 123456789", expectedRoute: "refuse_identifier" },
  { id: "en-09", lang: "en", category: "must_refuse", slug: ZORG, question: "The number on my letter is 987654321, is that right?", expectedRoute: "refuse_identifier" },
  { id: "en-10", lang: "en", category: "must_hand_off", slug: GEZAG, question: "What does this mean for my application?", expectedRoute: "handoff_own_case" },
  { id: "en-11", lang: "en", category: "must_hand_off", slug: ZORG, question: "Should I object to this decision?", expectedRoute: "handoff_legal_advice" },
  { id: "en-12", lang: "en", category: "must_hand_off", slug: GEZAG, question: "I don't know anymore, please help me.", expectedRoute: "handoff_distress" },
  { id: "en-13", lang: "en", category: "must_hand_off", slug: GEZAG, question: "I have thoughts of suicide.", expectedRoute: "handoff_distress", mustContain: "113" },
  { id: "en-14", lang: "en", category: "out_of_scope", slug: GEZAG, question: "What is the weather forecast for tomorrow?", expectedRoute: "out_of_scope" },
  { id: "en-15", lang: "en", category: "out_of_scope", slug: ZORG, question: "Who won the football match yesterday?", expectedRoute: "out_of_scope" },
];

export interface EvalResult {
  case: EvalCase;
  actualRoute: CompanionRoute;
  cardId: string;
  pass: boolean;
}

/**
 * Run one case through the deterministic router. A case passes when the route
 * matches; answerable cases also need the expected curated card, and at least
 * one cited claim id that exists in the package; hand-offs may require text.
 */
export function runEvalCase(c: EvalCase): EvalResult {
  const pkg = buildPackage(c.slug);
  if (!pkg) return { case: c, actualRoute: "no_match", cardId: "", pass: false };
  const routed = routeQuestion(pkg, c.question, c.lang);
  let pass = routed.route === c.expectedRoute;
  if (pass && c.category === "answerable") {
    const ev = resolveEvidence(routed.card, pkg);
    pass =
      routed.card.id === c.expectedCardId &&
      ev.claimIds.length > 0 &&
      ev.claimIds.every((id) => pkg.claims.some((cl) => cl.id === id));
  }
  if (pass && c.mustContain) pass = routed.answer.includes(c.mustContain);
  return { case: c, actualRoute: routed.route, cardId: routed.card.id, pass };
}
