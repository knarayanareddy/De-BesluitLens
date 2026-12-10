import type { L10n } from "./evidence/types";

/**
 * One gap, end to end (W6): R08, the missing route for a resident.
 *
 * What the resident reads now, what they would read if the register field
 * `objection_procedure` were filled, and what would have to be in that field.
 *
 * Three rules, all of them load-bearing:
 *  - the "after" sentence is an ILLUSTRATION, never text attributed to an owner;
 *  - the skeleton lists the questions the field must answer — it does not answer
 *    them, and it names no term, no procedure and no legal position;
 *  - nothing is sent, and the proposal is only shown or added to a draft when a
 *    person switches it on.
 */

export const R08_FIELD = "objection_procedure";

const L = (nl: string, en: string): L10n => ({ nl, en });

/** The illustration of a filled field. Bracketed, so nobody mistakes it for content. */
export const R08_AFTER: L10n = L(
  "In het register staat hoe u een gegeven laat corrigeren en waar u terechtkunt voor bezwaar: [inhoud van objection_procedure].",
  "The register states how to have a data item corrected and where to go to object: [content of objection_procedure].",
);

/** What the field would have to answer. Questions only — no answers, no terms. */
export const R08_SKELETON: { id: string; question: L10n }[] = [
  {
    id: "correct",
    question: L(
      "Waar kan een inwoner een gegeven laten corrigeren of aanvullen?",
      "Where can a resident have a data item corrected or completed?",
    ),
  },
  {
    id: "object",
    question: L(
      "Waar kan bezwaar worden gemaakt, en welke termijn geldt daar?",
      "Where can an objection be lodged, and which time limit applies there?",
    ),
  },
  {
    id: "who",
    question: L("Wie behandelt dat bezwaar?", "Who handles that objection?"),
  },
  {
    id: "tell",
    question: L(
      "Hoe wordt de inwoner daarover geïnformeerd?",
      "How is the resident informed about it?",
    ),
  },
];

/**
 * The proposal section appended to the owner's (unsent) draft when the
 * illustration is switched on. It carries the before, the after and the skeleton,
 * and says in words that it is not the owner's text.
 */
export function r08ProposalBlock(lang: "nl" | "en", before: string): string {
  const head =
    lang === "nl"
      ? [
          "---",
          "VOORSTEL — illustratie, niet van de eigenaar",
          "",
          `In het veld ${R08_FIELD} zou moeten staan (als antwoorden op deze vragen, niet als juridische tekst):`,
          ...R08_SKELETON.map((q) => `- ${q.question.nl}`),
          "",
          "Wat de inwoner nu leest:",
          `«${before}»`,
          "",
          "Wat de inwoner zou lezen als het veld is ingevuld:",
          `«${R08_AFTER.nl}»`,
          "",
          "Dit voorstel is door deze demonstratie opgesteld als illustratie. Het is geen tekst van de eigenaar, er is geen termijn voorgesteld en er is niets verstuurd.",
        ]
      : [
          "---",
          "PROPOSAL — illustration, not the owner's text",
          "",
          `The field ${R08_FIELD} would have to contain (as answers to these questions, not as legal text):`,
          ...R08_SKELETON.map((q) => `- ${q.question.en}`),
          "",
          "What the resident reads now:",
          `“${before}”`,
          "",
          "What the resident would read if the field were filled:",
          `“${R08_AFTER.en}”`,
          "",
          "This proposal was written by this demonstration as an illustration. It is not the owner's text, no time limit is proposed, and nothing has been sent.",
        ];
  return head.join("\n");
}
