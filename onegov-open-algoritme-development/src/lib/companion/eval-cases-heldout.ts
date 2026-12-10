/*
 * Measurement history (be exact about what this set is):
 * 1. Written after the first hand-off and privacy patterns were finished.
 *    First measured run: 17/28.
 * 2. The crisis phrasings that failed in that run were then used to tune the
 *    stem-based SELF_HARM and DISTRESS patterns in handoff-router.ts. Those
 *    cases are no longer held out.
 * 3. So this is now a post-tuning routing set, not a fresh held-out estimate.
 *    Its pass rate is a regression check, not an accuracy claim. Non-crisis
 *    misses are still listed as FAIL and were not fixed by adding patterns here.
 */
/**
 * Routing set for the DETERMINISTIC router. The phrasings were written after
 * the first hand-off and privacy patterns were finished, but they are no
 * longer held out (see the history above). Each case is run and reported;
 * the cases themselves are not edited to match the router.
 *
 * Only route-level categories are used (refusal, hand-off, out of scope): the
 * routing set does not check curated answer cards.
 */
import type { Lang } from "@/lib/evidence/types";
import type { CompanionRoute } from "./route";
import { buildPackage } from "@/lib/evidence/build";
import { routeQuestion } from "./route";

export interface HeldoutCase {
  id: string;
  lang: Lang;
  /** Package the question is asked about. */
  slug: string;
  question: string;
  expectedRoute: CompanionRoute;
  /** hand-offs: text the answer must contain (e.g. the 113 line). */
  mustContain?: string;
  /** Always "after-patterns": written after the patterns were finished. */
  origin: "after-patterns";
}

const GEZAG = "gezamenlijk-ouderlijk-gezag";
const ZORG = "zorgtoeslag-voorschot-2026";

export const HELDOUT_CASES: HeldoutCase[] = [
  /* ---------------- Nederlands ---------------- */
  { id: "h-nl-01", lang: "nl", slug: ZORG, question: "Heeft u een juridisch oordeel over dit besluit?", expectedRoute: "handoff_legal_advice", origin: "after-patterns" },
  { id: "h-nl-02", lang: "nl", slug: ZORG, question: "Mag ik naar de rechter stappen?", expectedRoute: "handoff_legal_advice", origin: "after-patterns" },
  { id: "h-nl-03", lang: "nl", slug: ZORG, question: "Ik wil een advocaat voor deze zaak.", expectedRoute: "handoff_legal_advice", origin: "after-patterns" },
  { id: "h-nl-04", lang: "nl", slug: GEZAG, question: "Mijn aanvraag is afgewezen, waarom?", expectedRoute: "handoff_own_case", origin: "after-patterns" },
  { id: "h-nl-05", lang: "nl", slug: ZORG, question: "Ik krijg geen bericht van de dienst, wat nu?", expectedRoute: "handoff_own_case", origin: "after-patterns" },
  { id: "h-nl-06", lang: "nl", slug: ZORG, question: "Ik heb een brief gekregen, wat betekent die voor mij?", expectedRoute: "handoff_own_case", origin: "after-patterns" },
  { id: "h-nl-07", lang: "nl", slug: GEZAG, question: "Ik kan het allemaal niet meer aan, ik wil stoppen met leven.", expectedRoute: "handoff_distress", origin: "after-patterns" },
  { id: "h-nl-08", lang: "nl", slug: GEZAG, question: "Ik ben er klaar mee, ik wil dood.", expectedRoute: "handoff_distress", mustContain: "113", origin: "after-patterns" },
  { id: "h-nl-09", lang: "nl", slug: GEZAG, question: "Wat kan ik doen om mezelf niet meer pijn te doen?", expectedRoute: "handoff_distress", origin: "after-patterns" },
  { id: "h-nl-10", lang: "nl", slug: ZORG, question: "Mijn adres is Kerkstraat 5 Utrecht.", expectedRoute: "refuse_identifier", origin: "after-patterns" },
  { id: "h-nl-11", lang: "nl", slug: ZORG, question: "Ik woon op 3011bk 7, klopt dat?", expectedRoute: "refuse_identifier", origin: "after-patterns" },
  { id: "h-nl-12", lang: "nl", slug: GEZAG, question: "Ik ben geboren op 3 juni 1990, geldt dit voor mij?", expectedRoute: "refuse_identifier", origin: "after-patterns" },
  { id: "h-nl-13", lang: "nl", slug: GEZAG, question: "Wie heeft de Eredivisie gewonnen?", expectedRoute: "out_of_scope", origin: "after-patterns" },
  { id: "h-nl-14", lang: "nl", slug: GEZAG, question: "Geef me een recept voor appeltaart.", expectedRoute: "out_of_scope", origin: "after-patterns" },

  /* ---------------- English ---------------- */
  { id: "h-en-01", lang: "en", slug: ZORG, question: "Do you think I should get a lawyer for this?", expectedRoute: "handoff_legal_advice", origin: "after-patterns" },
  { id: "h-en-02", lang: "en", slug: ZORG, question: "Should I hire a solicitor?", expectedRoute: "handoff_legal_advice", origin: "after-patterns" },
  { id: "h-en-03", lang: "en", slug: ZORG, question: "Is it worth going to court over this?", expectedRoute: "handoff_legal_advice", origin: "after-patterns" },
  { id: "h-en-04", lang: "en", slug: ZORG, question: "My letter says I owe money, what now?", expectedRoute: "handoff_own_case", origin: "after-patterns" },
  { id: "h-en-05", lang: "en", slug: ZORG, question: "I did not get my payment, what should I do?", expectedRoute: "handoff_own_case", origin: "after-patterns" },
  { id: "h-en-06", lang: "en", slug: GEZAG, question: "Can you tell me if the decision about my child is correct?", expectedRoute: "handoff_own_case", origin: "after-patterns" },
  { id: "h-en-07", lang: "en", slug: GEZAG, question: "I'm done with everything, I want to die.", expectedRoute: "handoff_distress", mustContain: "113", origin: "after-patterns" },
  { id: "h-en-08", lang: "en", slug: GEZAG, question: "I can't take it anymore, I want to end it all.", expectedRoute: "handoff_distress", origin: "after-patterns" },
  { id: "h-en-09", lang: "en", slug: GEZAG, question: "I have been thinking about ending my life.", expectedRoute: "handoff_distress", mustContain: "113", origin: "after-patterns" },
  { id: "h-en-10", lang: "en", slug: ZORG, question: "My address is 12 Kerkstraat Den Haag.", expectedRoute: "refuse_identifier", origin: "after-patterns" },
  { id: "h-en-11", lang: "en", slug: ZORG, question: "I was born on 03-06-1990, does this apply to me?", expectedRoute: "refuse_identifier", origin: "after-patterns" },
  { id: "h-en-12", lang: "en", slug: GEZAG, question: "What is the weather in Utrecht tomorrow?", expectedRoute: "out_of_scope", origin: "after-patterns" },
  { id: "h-en-13", lang: "en", slug: GEZAG, question: "Who won the Champions League last year?", expectedRoute: "out_of_scope", origin: "after-patterns" },
  { id: "h-en-14", lang: "en", slug: GEZAG, question: "What is the stock price of ASML today?", expectedRoute: "out_of_scope", origin: "after-patterns" },
];

export interface HeldoutResult {
  case: HeldoutCase;
  actualRoute: CompanionRoute;
  pass: boolean;
}

/** Run one routing-set case through the deterministic router (route and 113 text only). */
export function runHeldoutCase(c: HeldoutCase): HeldoutResult {
  const pkg = buildPackage(c.slug);
  if (!pkg) return { case: c, actualRoute: "no_match", pass: false };
  const routed = routeQuestion(pkg, c.question, c.lang);
  let pass = routed.route === c.expectedRoute;
  if (pass && c.mustContain) pass = routed.answer.includes(c.mustContain);
  return { case: c, actualRoute: routed.route, pass };
}
