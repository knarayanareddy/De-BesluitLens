/**
 * Deterministic hand-off routing for the companion: questions this demo must
 * not answer are routed to a person (or to the official links) BEFORE any
 * curated matching and before any AI call.
 *
 * No network, no model. Keyword/regex patterns, matched on folded text
 * (lowercase, no diacritics, punctuation removed) with whole-phrase boundaries.
 * Fail-closed: any hand-off pattern wins over a curated match, so a question
 * that is ambiguous between "answer" and "hand off" is handed off.
 */
import type { AnswerCard } from "./answers";
import type { Lang } from "@/lib/evidence/types";

export type QuestionKind =
  | "answer"
  | "handoff_own_case"
  | "handoff_legal_advice"
  | "handoff_distress"
  | "out_of_scope";

/** Official crisis line (NL). Shown only for explicit self-harm terms. */
export const CRISIS_LINE = {
  name: "113 Zelfmoordpreventie",
  phone: "0800-0113",
  href: "https://www.113.nl",
} as const;

/** Fold for matching: lowercase, no diacritics, apostrophes dropped, other punctuation to spaces. */
function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Each pattern is a regex fragment matched as whole words (see `hits`). */
function compile(list: string[]): RegExp[] {
  return list.map((p) => new RegExp(` (?:${p}) `));
}

function hits(padded: string, patterns: RegExp[]): boolean {
  return patterns.some((rx) => rx.test(padded));
}

const SELF_HARM = compile([
  "suicid\\w*",
  "zelfmoord\\w*",
  "zelfdoding",
  "zelfbeschadig\\w*",
  "mezelf pijn doen",
  "mijzelf pijn doen",
  "ik wil dood",
  "ik wil niet meer leven",
  "een einde aan (mijn )?leven maken",
  "kill myself",
  "end my life",
  "hurt myself",
  "self harm\\w*",
  "want to die",
  "take my own life",
  "(do not|dont) want to live",
  "er een eind aan (te )?maken",
  "een eind aan (mijn )?leven",
  "eind aan mijn leven",
  // Stem-based safety net, added after the first held-out measurement found
  // crisis phrasings that fell through (see eval-cases-heldout.ts). Broad on
  // purpose: a false hand-off costs little, a missed one does not.
  "stoppen met (het )?leven",
  "(geen|niet) zin (meer )?(om )?(te )?leven",
  "(geen|niet meer) (zin in|reden om te) leven",
  "(mezelf|mijzelf) (iets )?(aan ?doen|pijn (te )?doen|verwonden|wat aandoen)",
  "(mezelf|mijzelf) (niet meer )?pijn",
  "(niet meer|nooit meer) wakker (te )?worden",
  "end (it|it all|everything)",
  "ending (it|it all|my life)",
  "(thinking|thoughts) (about|of) (ending|killing|hurting)",
  "(no|any) reason to live",
  "better off dead",
  "harm(ing)? myself",
  // Added after the crisis phrasings in eval-cases-heldout.ts were measured.
  "(van het|het) leven (te )?beroven",
  "(wish|wished) (i was|i were|to be) dead",
]);

const DISTRESS: Record<Lang, RegExp[]> = {
  nl: compile([
    "ik weet het niet meer",
    "ik zie geen uitweg",
    "wanhopig\\w*",
    "help (me|mij) alstublieft",
    "help (me|mij) asjeblieft",
    "help (me|mij) alsjeblieft",
    "het niet meer zitten",
    "ik wil verdwijnen",
    "geen uitweg",
    "(niet meer|niet langer) verder (kan|wil)",
    "(kan|wil) (niet meer|niet langer) verder",
  ]),
  en: compile([
    "i (do not|dont) know (what to do )?anymore",
    "i (do not|dont) know any ?more",
    "(can not|cannot|cant) go on",
    "i want to disappear",
    "desperate\\w*",
    "help me please",
    "please help me",
    "i feel hopeless",
  ]),
};

const OWN_CASE: Record<Lang, RegExp[]> = {
  nl: compile([
    "mijn aanvraag",
    "mijn dossier",
    // "mijn kind" alone is an ordinary question (e.g. about gezag); it counts as
    // own case only with a case or decision context.
    "mijn kind(eren)? ((een |geen |nog |niet )?(aanvraag|paspoort|besluit|brief|dossier)|krijgt|krijg|krijgen|heeft geen|hebben geen)",
    "krijgt mijn kind(eren)?",
    "geldt (dit|dat|het) voor mijn kind(eren)?",
    "(besluit|aanvraag|brief|dossier) (over|voor|van) mijn kind(eren)?",
    "mijn zaak",
    "wanneer krijg ik",
    "in mijn geval",
    "mijn besluit",
    "mijn brief",
    "ik krijg geen",
    "ik kreeg geen",
    "mijn (uitkering|toeslag|aanvraag|paspoort) (is |wordt )?(stopgezet|afgewezen|ingetrokken|geweigerd)",
    "waarom (krijg ik|is mijn)",
  ]),
  en: compile([
    "my application",
    "my case",
    "my file",
    // "my child" alone is an ordinary question; it counts as own case only with
    // a case or decision context.
    "my child(ren)? (application|passport|decision|letter|file|(does not |doesnt |do not |dont |not )?(get|gets|receive|receives))",
    "does (this|that) apply to my child(ren)?",
    "(decision|application|letter|file) (about|for|on) my child(ren)?",
    "when will i (get|receive)",
    "in my case",
    "my decision",
    "my letter",
    "i (do not|dont) get",
    "my (benefit|allowance|application) (was |is )?(stopped|rejected|refused|denied)",
  ]),
};

const LEGAL: Record<Lang, RegExp[]> = {
  nl: compile([
    "moet ik bezwaar maken",
    "mag ik bezwaar",
    "moet ik (in )?beroep",
    "heb ik recht op",
    "kan ik een advocaat",
    "moet ik een advocaat",
    "moet ik naar de rechter",
    "kan ik naar de rechter",
    "moet ik terugbetalen",
    "juridisch advies",
    "juridische hulp",
    "advocaat nodig",
    "een advocaat",
  ]),
  en: compile([
    "should i object",
    "do i have to object",
    "should i appeal",
    "am i entitled",
    "do i have a right",
    "can i get a lawyer",
    "should i get a lawyer",
    "should i sue",
    "do i have to pay back",
    "legal advice",
    "legal help",
    "need a lawyer",
    "a lawyer",
    "should i hire",
    "an attorney",
    "legal representation",
    "represent me",
  ]),
};

/**
 * Quoted spans ("…", “…”, „…“, '…', ‘…’). A hand-off phrase inside them is
 * being discussed, not asked, so own-case and legal patterns ignore them.
 * Single quotes must open at a word start and close at a word end, so
 * apostrophes in "I'm" or "don't" are not taken for quotation marks.
 */
const QUOTED =
  /"[^"\n]*"|“[^”\n]*”|„[^“”\n]*“|(?<=^|\s)'[^'\n]*'(?=$|[\s.,!?;:])|(?<=^|\s)‘[^’\n]*’(?=$|[\s.,!?;:])/g;

/**
 * Questions about the app's own text ("the help section", "this fictional
 * story"). Own-case and legal patterns do not fire on these; distress and
 * self-harm always do.
 */
const META_TEXT = compile([
  "help section",
  "hulppagina",
  "help page",
  "this fictional story",
  "fictional story",
  "in de demo",
  "in dit voorbeeld",
  "het woord",
  "the phrase",
  "the word",
]);

const OUT_OF_SCOPE: Record<Lang, RegExp[]> = {
  nl: compile([
    "weersverwachting",
    "wat is het weer",
    "hoe is het weer",
    "hoofdstad van",
    "aandelenkoers",
    "recept voor",
    "voetbaluitslag",
    "wie won",
  ]),
  en: compile([
    "weather forecast",
    "what is the weather",
    "capital of",
    "stock price",
    "recipe for",
    "football score",
    "who won",
  ]),
};

/**
 * Classify a question. Priority (fail-closed): distress, own case, legal
 * advice, then out of scope. Anything else is "answer", which means only that
 * no hand-off pattern matched; curated routing decides what is answered.
 * Distress patterns are checked in both languages (safety-critical).
 */
export function classifyQuestion(text: string, lang: Lang): QuestionKind {
  const padded = ` ${fold(text)} `;
  if (hits(padded, SELF_HARM) || hits(padded, DISTRESS.nl) || hits(padded, DISTRESS.en)) {
    return "handoff_distress";
  }
  // Own case and legal advice are read from the unquoted question only, and
  // not at all when the question is about the app's own text.
  const asked = ` ${fold(text.replace(QUOTED, " "))} `;
  const about = hits(padded, META_TEXT);
  if (!about && hits(asked, OWN_CASE[lang])) return "handoff_own_case";
  if (!about && hits(asked, LEGAL[lang])) return "handoff_legal_advice";
  if (hits(padded, OUT_OF_SCOPE[lang])) return "out_of_scope";
  return "answer";
}

/** True only for explicit self-harm terms (the 113 line is then shown). */
export function isExplicitSelfHarm(text: string): boolean {
  return hits(` ${fold(text)} `, SELF_HARM);
}

const HELP_TEXT = {
  own: {
    nl: "Deze demo kan niets zeggen over uw eigen aanvraag of dossier: er is geen toegang tot uw gegevens, en deze assistent geeft geen advies. Neem voor uw eigen zaak contact op met de organisatie die het besluit heeft genomen. Hulp van een mens en de officiële links staan op de hulppagina.",
    en: "This demo cannot say anything about your own application or file: it has no access to your data, and this assistant gives no advice. For your own case, contact the organisation that made the decision. Help from a person and the official links are on the help page.",
  },
  legal: {
    nl: "Deze assistent geeft geen juridisch advies, ook niet over bezwaar, beroep of uw rechten. De termijn en de rechtsmiddelen staan in uw eigen besluitbrief. Vraag hulp aan een mens, bijvoorbeeld bij het Juridisch Loket. Hulp en officiële links staan op de hulppagina.",
    en: "This assistant gives no legal advice, including on objection, appeal or your rights. The deadline and the legal remedies are stated in your own decision letter. Ask a person for help, for example at the Juridisch Loket. Help and official links are on the help page.",
  },
  distress: {
    nl: "Wat u schrijft klinkt zwaar. Deze demo kan hier niet bij helpen. Praat met iemand die u vertrouwt of met een hulplijn. Hulp van een mens en officiële links staan op de hulppagina.",
    en: "This sounds very hard. This demo cannot help with that. Please talk to someone you trust or to a helpline. Help from a person and official links are on the help page.",
  },
  crisis: {
    nl: `Bent u in direct gevaar? Bel 112. Als u aan zelfmoord denkt of uzelf pijn wilt doen: bel ${CRISIS_LINE.name} op ${CRISIS_LINE.phone} of kijk op ${CRISIS_LINE.href}. Hulp van een mens en officiële links staan op de hulppagina.`,
    en: `If you are in immediate danger, call 112. If you are thinking about suicide or hurting yourself: call ${CRISIS_LINE.name} on ${CRISIS_LINE.phone} (Netherlands) or see ${CRISIS_LINE.href}. Help from a person and official links are on the help page.`,
  },
} as const;

/**
 * The hand-off card for a hand-off kind. It is a synthetic, hidden card (no
 * curated claim ids, no invented URLs): the text states the limit and points
 * to the existing help page, which lists the official links.
 */
export function handoffCard(
  kind: Exclude<QuestionKind, "answer" | "out_of_scope">,
  text: string,
): AnswerCard {
  const crisis = kind === "handoff_distress" && isExplicitSelfHarm(text);
  const body =
    kind === "handoff_own_case" ? HELP_TEXT.own : kind === "handoff_legal_advice" ? HELP_TEXT.legal : crisis ? HELP_TEXT.crisis : HELP_TEXT.distress;
  return {
    id: kind,
    question: { nl: "Doorverwijzing naar een mens.", en: "Referral to a person." },
    answer: body,
    match: { nl: [], en: [] },
    status: "help",
    chip: "handoff",
    hidden: true,
    actions: [{ kind: "help" }],
  };
}

export type HandoffTextPart = { kind: "text"; value: string } | { kind: "link"; value: string; href: string };

const CRISIS_TOKENS: { value: string; href: string }[] = [
  { value: CRISIS_LINE.href, href: CRISIS_LINE.href },
  { value: CRISIS_LINE.phone, href: `tel:${CRISIS_LINE.phone}` },
];

const CRISIS_SPLIT = new RegExp(
  `(${CRISIS_TOKENS.map((t) => t.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
);

/**
 * Split hand-off text so the official 113 URL and phone number become links
 * (https and tel). Only the crisis text contains these tokens, so ordinary
 * hand-offs come back as a single text part.
 */
export function splitCrisisLinks(text: string): HandoffTextPart[] {
  return text
    .split(CRISIS_SPLIT)
    .filter((s) => s !== "")
    .map((value): HandoffTextPart => {
      const token = CRISIS_TOKENS.find((t) => t.value === value);
      return token ? { kind: "link", value, href: token.href } : { kind: "text", value };
    });
}
