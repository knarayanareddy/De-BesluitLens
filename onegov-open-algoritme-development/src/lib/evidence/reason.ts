import type { L10n, Lang, OutcomeType } from "./types";

/**
 * The "why" sentence (W3 step 3).
 *
 * Two templates, both built from the package itself and both without a
 * motivation per case:
 *
 * - Curated packages (and the Zorgtoeslag example) keep the original template:
 *   the public rule, the data as the example states them, and the expected
 *   outcome. Their sentences are pinned byte-for-byte by tests.
 * - Uncurated packages (`uncurated: true`) get a safer template. It cites no
 *   data items (those are shown on the case page; the upstream facts are not
 *   verified and were often clipped), quotes the full rule text, and never says
 *   the rule *expects* the outcome: when the rule names an outcome that the
 *   scenario does not have, the sentence says so instead.
 *
 * In both, the rule *expects* this at these data, and which item was decisive
 * is explicitly not established. Nothing here is case-specific prose.
 */

export interface ReasonInput {
  /** The public rule's text in Dutch (as published by the source); null when the package has no rule. */
  ruleNl?: string | null;
  /** Free English gloss of the same rule, when the source has one. */
  ruleEn?: string | null;
  /** Data items as the example states them, in the order to cite them (already in both languages). Cited by curated packages only. */
  facts: L10n[];
  /** The expected outcome, in both languages. */
  outcome: L10n;
  /** Who the reader should ask to check a data item (domain-specific). */
  actor: L10n;
  /** How many further outcomes the case has beyond the one quoted above. */
  extraOutcomes?: number;
  /** Canonical types of all the case's outcomes; used to detect a negative example (the rule expects another outcome type). */
  outcomeTypes?: OutcomeType[];
  /** True for uncurated packages: selects the safe template (see the module comment). */
  uncurated?: boolean;
}

const MAX_FACTS = 3;

function joinList(items: string[], lang: Lang): string {
  if (items.length <= 1) return items[0] ?? "";
  const last = items[items.length - 1];
  return `${items.slice(0, -1).join(", ")} ${lang === "nl" ? "en" : "and"} ${last}`;
}

/** Collapse whitespace and remove register codes such as "(32.10)", which mean nothing to a reader. */
function tidy(text: string): string {
  return text.replace(/\s*\(\d{2}\.\d{2}\)/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Sentence-initial words that are lowercased when a fact is cited mid-sentence.
 * Deliberately closed: a name (Mees, Bert, Laura…) is never in this list.
 */
const STOPLIST: Record<Lang, ReadonlySet<string>> = {
  nl: new Set(["De", "Het", "Een", "In", "Er", "Als", "Op", "Bij", "Dit", "Deze", "Volgens", "Voor"]),
  en: new Set(["The", "A", "An", "In", "There", "If", "On", "At", "This", "These", "According", "For"]),
};

/**
 * A fact is cited inside a sentence, so its own full stop is dropped and a stoplist first word is lowercased.
 * Never clipped: a cut sentence reads as broken text, so curated sentences are complete.
 */
function citeFact(text: string, lang: Lang): string {
  const cited = tidy(text.trim().replace(/\.$/, ""));
  const first = cited.match(/^\p{L}+/u)?.[0];
  if (first && STOPLIST[lang].has(first)) return cited[0].toLowerCase() + cited.slice(1);
  return cited;
}

function extraNl(n: number): string {
  if (n <= 0) return "";
  return ` (en nog ${n} andere ${n === 1 ? "uitkomst" : "uitkomsten"})`;
}

function extraEn(n: number): string {
  if (n <= 0) return "";
  return ` (and ${n} more ${n === 1 ? "outcome" : "outcomes"})`;
}

/**
 * Indeterminate wording in a rule text. Checked first: a rule that says the
 * gezag "kan (nog) niet worden bepaald" expects niet_te_bepalen, even when it
 * also names another outcome in its conditions (e.g. "eenhoofdig ouderlijk gezag").
 */
const INDETERMINATE_NL: RegExp[] = [
  /\bniet te bepalen\b/,
  /\bkan (\(nog\) |nog )?niet (worden )?bepaald\b/,
  /\bniet (kan )?worden bepaald\b/,
  /\bkan er geen gezag ?uitspraak worden gedaan\b/,
];

/** Dutch wording a rule text uses for each outcome type, longest first. */
const RULE_OUTCOME_TERMS: [string, OutcomeType][] = [
  ["tijdelijk geen gezag", "tijdelijk_geen_gezag"],
  ["geen gezaghouder", "geen_gezaghouder"],
  ["geen gezag", "geen_gezag"],
  ["eenhoofdig ouderlijk gezag", "eenhoofdig_ouderlijk_gezag"],
  ["gezamenlijk ouderlijk gezag", "gezamenlijk_ouderlijk_gezag"],
  ["voogdij", "voogdij"],
];

/**
 * The outcome type a rule text expects, or null when it is not clear from the
 * text (no indeterminate form, and no single outcome term or several different ones).
 */
function ruleOutcomeType(ruleNl: string): OutcomeType | null {
  const text = ruleNl.toLowerCase();
  if (INDETERMINATE_NL.some((re) => re.test(text))) return "niet_te_bepalen";
  let rest = text;
  const found = new Set<OutcomeType>();
  for (const [phrase, type] of RULE_OUTCOME_TERMS) {
    if (!rest.includes(phrase)) continue;
    found.add(type);
    // blank the matched phrase so that "geen gezag" is not also found inside "tijdelijk geen gezag"
    rest = rest.split(phrase).join(" ");
  }
  return found.size === 1 ? [...found][0] : null;
}

/**
 * Outcome types that express the same "no gezag" meaning. geen_gezaghouder's own
 * wording (content.ts) is "No gezag is then given", the rule wording "geen gezag
 * geleverd", so a rule naming either matches either.
 */
const SAME_OUTCOME: OutcomeType[][] = [["geen_gezag", "geen_gezaghouder"]];

function sameOutcome(a: OutcomeType, b: OutcomeType): boolean {
  return a === b || SAME_OUTCOME.some((family) => family.includes(a) && family.includes(b));
}

/**
 * A negative example: the rule's own expected outcome type is known and matches
 * none of the package's outcome types. Unknown on either side is not negative.
 */
function isNegativeExample(ruleNl: string, outcomeTypes: readonly OutcomeType[] | undefined): boolean {
  if (!outcomeTypes || outcomeTypes.length === 0) return false;
  const ruleType = ruleOutcomeType(ruleNl);
  return ruleType !== null && !outcomeTypes.some((t) => sameOutcome(t, ruleType));
}

/**
 * The Dutch text that the English sentence quotes as the rule, or null when a
 * real English gloss is quoted instead. A "gloss" equal to the Dutch text (the
 * uncurated cases) or no gloss at all both quote Dutch. Same text as
 * `reasonSentence` quotes, so the view can mark exactly the quoted span (F-3).
 */
export function dutchRuleQuoted(rule: { textNl: string; glossEn?: string | null } | undefined): string | null {
  if (!rule || !rule.textNl.trim()) return null;
  const gloss = rule.glossEn?.trim();
  if (gloss && gloss !== rule.textNl.trim()) return null;
  return tidy(rule.textNl);
}

/** The safe template for uncurated packages: no cited data items, full rule text, no claim that the rule expects the outcome. */
function uncuratedSentence(input: ReasonInput): L10n {
  const outcomeNl = tidy(input.outcome.nl);
  const outcomeEn = tidy(input.outcome.en);
  const extra = input.extraOutcomes ?? 0;
  const ruleNl = input.ruleNl?.trim() ? tidy(input.ruleNl) : null;
  const ruleEn = input.ruleEn?.trim() ? tidy(input.ruleEn) : ruleNl;
  const tail = {
    nl: `De gegevens van het testgeval staan hieronder; welk gegeven de doorslag gaf, weten we niet. Klopt er iets niet, vraag ${input.actor.nl} het te controleren.`,
    en: `The data of the test case are shown below; which data item was decisive we do not know. If something is wrong, ask ${input.actor.en} to check it.`,
  };

  if (ruleNl === null || ruleEn === null) {
    return {
      nl: `Dit testgeval heeft geen regeltekst in het pakket. Verwachte uitkomst in dit testgeval: ${outcomeNl}${extraNl(extra)}. ${tail.nl}`,
      en: `This test case has no rule text in the package. Expected outcome in this test case: ${outcomeEn}${extraEn(extra)}. ${tail.en}`,
    };
  }

  if (isNegativeExample(ruleNl, input.outcomeTypes)) {
    return {
      nl: `Dit testgeval staat in de RvIG-specificatie onder de regel «${ruleNl}», maar de verwachte uitkomst is anders: ${outcomeNl}${extraNl(extra)}. ${tail.nl}`,
      en: `This test case is listed under the rule “${ruleEn}” in the RvIG specification, but the expected outcome is different: ${outcomeEn}${extraEn(extra)}. ${tail.en}`,
    };
  }

  return {
    nl: `Dit testgeval valt onder de regel «${ruleNl}» in de openbare RvIG-specificatie. Verwachte uitkomst in dit testgeval: ${outcomeNl}${extraNl(extra)}. ${tail.nl}`,
    en: `This test case falls under the rule “${ruleEn}” in the public RvIG specification. Expected outcome in this test case: ${outcomeEn}${extraEn(extra)}. ${tail.en}`,
  };
}

export function reasonSentence(input: ReasonInput): L10n {
  if (input.uncurated) return uncuratedSentence(input);

  const factsNl = input.facts.slice(0, MAX_FACTS).map((f) => citeFact(f.nl, "nl"));
  const factsEn = input.facts.slice(0, MAX_FACTS).map((f) => citeFact(f.en, "en"));
  const outcomeNl = tidy(input.outcome.nl);
  const outcomeEn = tidy(input.outcome.en);
  const extra = input.extraOutcomes ?? 0;
  const ruleNl = input.ruleNl?.trim() ? tidy(input.ruleNl) : null;

  if (ruleNl === null) {
    // No rule text in the package: say only what the example states, never a rule.
    return {
      nl:
        `In dit voorbeeld worden deze gegevens genoemd: ${joinList(factsNl, "nl")}. ` +
        `Verwachte uitkomst: ${outcomeNl}${extraNl(extra)}. Welk gegeven precies de doorslag gaf, weten we niet; ` +
        `klopt er iets niet, vraag ${input.actor.nl} het te controleren.`,
      en:
        `In this example these data are stated: ${joinList(factsEn, "en")}. ` +
        `Expected outcome: ${outcomeEn}${extraEn(extra)}. Which data item was decisive we do not know; ` +
        `if something is wrong, ask ${input.actor.en} to check it.`,
    };
  }

  const ruleEn = tidy(input.ruleEn?.trim() || input.ruleNl || "");
  return {
    nl:
      `Volgens de openbare regel «${ruleNl}» verwacht de regel bij deze gegevens: ${joinList(factsNl, "nl")} — ` +
      `uitkomst: ${outcomeNl}${extraNl(extra)}. Welk gegeven precies de doorslag gaf, weten we niet; ` +
      `klopt er iets niet, vraag ${input.actor.nl} het te controleren.`,
    en:
      `Under the public rule “${ruleEn}”, these data lead the rule to expect: ${joinList(factsEn, "en")} — ` +
      `outcome: ${outcomeEn}${extraEn(extra)}. Which data item was decisive we do not know; ` +
      `if something is wrong, ask ${input.actor.en} to check it.`,
  };
}
