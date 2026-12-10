/**
 * Versioned, reviewed site-help content for the general (no-example) mode of
 * the global Ask BesluitLens companion.
 *
 * This is the ONLY grounding for general questions: never a case package,
 * never an invisible default fixture, never a model. Every answer is
 * pre-written, bilingual and versioned — the version is shown with each
 * answer so a statement can always be traced to a content revision.
 * Unknown questions get an honest fallback that points at the example
 * library and human help instead of an invented answer.
 *
 * Case-specific questions asked without an example are redirected to the
 * library: case answers must never be fabricated from general content.
 */
import type { Lang } from "@/lib/evidence/types";
import { looksLikeIdentifier } from "./answers";
import { normalise } from "./route";
import { classifyQuestion, handoffCard } from "./handoff-router";

/** Bump when entries change; tests assert the label carries this value. */
export const SITE_HELP_VERSION = "1.0.0";

export interface SiteHelpEntry {
  id: string;
  /** Suggested question button (bilingual). */
  question: { nl: string; en: string };
  /** Answer body (bilingual), grounded only in this content set. */
  answer: { nl: string; en: string };
  /** Deterministic routing keywords (whole-phrase, space-padded). */
  match: { nl: string[]; en: string[] };
  status: "answered" | "partial" | "clarification" | "cannot_answer" | "help";
  /** Hidden from suggestions (router fallbacks / privacy interrupt). */
  hidden?: boolean;
  /** Offered as a suggested question. */
  suggest?: boolean;
  /** Actions offered with the answer (no package links here). */
  actions?: { kind: "help" | "library" }[];
}

export const SITE_HELP: SiteHelpEntry[] = [
  {
    id: "what-is",
    question: { nl: "Wat is BesluitLens?", en: "What is BesluitLens?" },
    answer: {
      nl: "BesluitLens is een demo die laat zien hoe je een algoritmische uitkomst in een besluit kunt uitleggen: wat een voorbeeld stelt, welke gegevens daarvoor zijn gebruikt en welke bronnen openbaar zijn. Er zijn twee voorbeelden: een Gezag-testgeval en een Zorgtoeslag-voorbeeld met een fictieve voorbeeldbrief. Beide zijn demonstraties, geen echt besluit en geen uitvoering van een algoritme.",
      en: "BesluitLens is a demo that shows how an algorithmic outcome in a decision can be explained: what an example states, which data were used for it and which sources are public. There are two examples: a Gezag test case and a Zorgtoeslag example with a fictional notice. Both are demonstrations, not a real decision and not an execution of an algorithm.",
    },
    match: {
      nl: ["wat is besluitlens", "waar is besluitlens", "wat doet besluitlens", "introductie", "overzicht van deze site"],
      en: ["what is besluitlens", "what does besluitlens", "about besluitlens", "introduction", "what is this site"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "fixture-boundary",
    question: {
      nl: "Is dit een echte beslissing?",
      en: "Is this a real decision?",
    },
    answer: {
      nl: "Nee. Alles wat u hier ziet komt uit openbare testspecificaties en testgeval-fixturebestanden. De uitkomst, de gegevens en de bronnen zijn een demonstratie van hoe uitleg eruit kan zien — geen echte beslissing, geen echte uitkomst en geen bewijs dat het algoritme ergens draait.",
      en: "No. Everything you see here comes from public specifications and test-case fixture files. The outcome, the data and the sources demonstrate how an explanation can look — not a real decision, not a real outcome, and no evidence that the algorithm runs anywhere.",
    },
    match: {
      nl: ["echte beslissing", "echt besluit", "gebeurt dit echt", "in de praktijk", "productie", "daadwerkelijk uitgevoerd"],
      en: ["real decision", "really happen", "in practice", "production", "actually executed", "is this real"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "choose-example",
    question: { nl: "Hoe kies ik een voorbeeld?", en: "How do I choose an example?" },
    answer: {
      nl: "Open de bibliotheek en kies een voorbeeld: een Gezag-testgeval met een uitkomst, of het Zorgtoeslag-voorbeeld met de fictieve voorbeeldbrief (geen berekend bedrag). Beide hebben een bewijspakket met claims en bronnen en uitleg over wat niet vaststaat. Voor vergelijken kiest u op de vergelijkingpagina twee voorbeelden; daarna kunt u vragen stellen over precies die twee.",
      en: "Open the library and pick an example: a Gezag test case with an outcome, or the Zorgtoeslag example with the fictional notice (no calculated amount). Both have an evidence package with claims and sources and an explanation of what is not established. To compare, choose two examples on the comparison page; after that you can ask questions about exactly those two.",
    },
    match: {
      nl: ["hoe kies ik", "voorbeeld kiezen", "welk voorbeeld", "bibliotheek", "waar vind ik een voorbeeld"],
      en: ["how do i choose", "choose an example", "which example", "library", "where do i find"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "read-sources",
    question: { nl: "Hoe lees ik bewijs en bronnen?", en: "How do I read the evidence and sources?" },
    answer: {
      nl: "Bij elk voorbeeld staan claims met een verwijzing naar de bron eronder: wat het voorbeeld stelt en waar dat openbaar is. Een claim is een uitspraak uit het voorbeeld, geen oordeel over een echt geval. Waar iets niet uit de bronnen blijkt, staat dat er expliciet bij.",
      en: "Each example lists claims with a pointer to the source underneath: what the example states and where that is public. A claim is a statement from the example, not a judgement about a real case. Where something is not evident from the sources, that is stated explicitly.",
    },
    match: {
      nl: ["hoe lees ik", "bewijs lezen", "bronnen lezen", "wat betekent een claim", "verwijzing naar de bron"],
      en: ["how do i read", "read the evidence", "read the sources", "what does a claim", "source reference"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "how-to-ask",
    question: { nl: "Hoe stel ik hier een vraag?", en: "How do I ask a question here?" },
    answer: {
      nl: "Typ uw vraag hier of kies een voorgestelde vraag. Standaard komt het antwoord uit gecontroleerde, vooraf geschreven tekst — er gaat niets naar een provider. Met een voorbeeld geselecteerd kunt u optioneel AI en spraak inschakelen; dat gebeurt nooit automatisch en altijd na een melding.",
      en: "Type your question here or pick a suggested question. By default the answer comes from controlled, pre-written text — nothing is sent to a provider. With an example selected you can optionally enable AI and voice; that never happens automatically and always after a disclosure.",
    },
    match: {
      nl: ["hoe stel ik", "hoe werkt deze hulp", "hoe gebruik ik", "waarom een vraag", "werkt dit met ai"],
      en: ["how do i ask", "how does this help", "how do i use", "why a question", "does this use ai"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "compare-help",
    question: { nl: "Hoe werkt vergelijken?", en: "How does comparison work?" },
    answer: {
      nl: "Op de vergelijkingpagina staan twee voorbeelden naast elkaar (mogelijk uit verschillende domeinen). Kies daar A, B of beide; dit hulpvenster vraagt daarna expliciet waar uw vraag over gaat en beantwoordt alleen vragen over die gekozen voorbeelden. Een vergelijking van twee voorbeelden is geen echte tegenfactual en geen draai van een algoritme.",
      en: "The comparison page puts two examples side by side (possibly from different domains). Choose A, B or both there; this help window then asks explicitly what your question is about and only answers questions about those chosen examples. Comparing two examples is not a real counterfactual and not a run of any algorithm.",
    },
    match: {
      nl: ["hoe werkt vergelijken", "vergelijking", "verschil tussen", "a en b", "tegenfactual"],
      en: ["how does comparison", "compare", "difference between", "a and b", "counterfactual"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "privacy-local",
    question: { nl: "Waar gaan mijn gegevens heen?", en: "Where does my data go?" },
    answer: {
      nl: "Standaard nergens heen: dit venster werkt lokaal met gecontroleerde tekst en het gesprek blijft in deze pagina — het wordt niet bewaard en niet opgeslagen. Alleen als u bij een voorbeeld expliciet AI of spraak inschakelt, gaat uw vraag of opname naar de gemelde provider; die melding verschijnt altijd eerst.",
      en: "Nowhere by default: this window works locally with controlled text and the conversation stays on this page — it is not stored and not saved. Only when you explicitly enable AI or voice with an example does your question or recording go to the disclosed provider; that disclosure always appears first.",
    },
    match: {
      nl: [
        "waar gaan mijn gegevens",
        "waar gaat mijn gegevens",
        "privacy",
        "wordt dit bewaard",
        "opgeslagen",
        "verstuurd naar",
        "cookies",
      ],
      en: ["where does my data", "privacy", "is this stored", "saved", "sent to", "cookies"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "limits",
    question: { nl: "Wat kan deze demo niet?", en: "What can this demo not do?" },
    answer: {
      nl: "De demo geeft geen juridisch advies, geen echte beslissing en geen uitkomst van een echt algoritme. Claim-identificatie is geen toetsing van bewijskracht, de begrensde controles zijn geen globale bestedingslimiet, en uitleg vervangt geen menselijke beoordeling of een formele procedure.",
      en: "The demo gives no legal advice, no real decision and no outcome of a real algorithm. Claim identification is not a test of evidentiary weight, the bounded controls are not a global spending limit, and explanations do not replace human review or a formal procedure.",
    },
    match: {
      nl: ["wat kan deze demo niet", "beperkingen", "geen advies", "juridisch advies", "wat mist hier"],
      en: ["what can this demo not", "limitations", "not advice", "legal advice", "what is missing"],
    },
    status: "answered",
    suggest: true,
  },
  {
    id: "privacy",
    question: { nl: "Privacyherinnering", en: "Privacy reminder" },
    answer: {
      nl: "Typ geen persoonlijke gegevens, zoals een burgerservicenummer (BSN), adres, telefoonnummer of IBAN. Deze hulp verstuurt niets en bewaart niets; voer ook elders in deze demo geen echte persoonsgegevens in.",
      en: "Do not type personal data, such as a citizen service number (BSN), address, phone number or IBAN. This help sends nothing and stores nothing; do not enter real personal data elsewhere in this demo either.",
    },
    match: { nl: [], en: [] },
    status: "answered",
    hidden: true,
  },
  {
    id: "general-no-match",
    question: { nl: "Geen passend antwoord", en: "No matching answer" },
    answer: {
      nl: "Dat staat niet in de gecontroleerde site-help inhoud. Ik verzin geen antwoord. Kies een voorbeeld uit de bibliotheek voor een vraag over een specifiek geval, of lees de uitleg op de over-pagina — daar staat ook hoe u contact opneemt voor hulp van een mens. Gaat het niet goed met u? Bel 113 of 0800-0113 (gratis, dag en nacht).",
      en: "That is not in the reviewed site-help content. I will not invent an answer. Pick an example from the library for a question about a specific case, or read the explanation on the about page — it also explains how to reach out for help from a person. If you are not doing well, call 113 or 0800-0113 (free, day and night; Dutch suicide prevention line).",
    },
    match: { nl: [], en: [] },
    status: "cannot_answer",
    hidden: true,
    actions: [{ kind: "library" }, { kind: "help" }],
  },
  {
    id: "general-clarification",
    question: { nl: "Vraag om verduidelijking", en: "Clarify the question" },
    answer: {
      nl: "Ik weet niet precies wat u bedoelt. Probeer een kortere, concrete vraag, of kies een van de voorgestelde vragen hierboven. Gaat het niet goed met u? Bel 113 of 0800-0113 (gratis, dag en nacht).",
      en: "I am not sure what you mean. Try a shorter, concrete question, or pick one of the suggested questions above. If you are not doing well, call 113 or 0800-0113 (free, day and night; Dutch suicide prevention line).",
    },
    match: { nl: [], en: [] },
    status: "clarification",
    hidden: true,
  },
];

function scoreEntry(entry: SiteHelpEntry, question: string, lang: Lang): number {
  const padded = ` ${question} `;
  let score = 0;
  for (const kw of entry.match[lang]) {
    const phrase = normalise(kw);
    if (phrase && padded.includes(` ${phrase} `)) score += phrase.split(" ").length;
  }
  return score;
}

/** The shared hand-off card (see handoff-router), shaped as a general entry. */
function handoffEntry(kind: "handoff_own_case" | "handoff_legal_advice" | "handoff_distress", text: string): SiteHelpEntry {
  const card = handoffCard(kind, text);
  return {
    id: card.id,
    question: card.question,
    answer: card.answer,
    match: card.match,
    status: "help",
    hidden: true,
    actions: [{ kind: "help" }],
  };
}

export interface RoutedGeneral {
  entry: SiteHelpEntry;
  answer: string;
  score: number;
}

/**
 * Route a free-text question against the general help set only. Identifier
 * input always gets the local privacy entry; unmatched questions get the
 * honest fallback (long questions) or the clarification nudge (short ones).
 * Never routes to a case package: general mode must not fabricate case
 * answers without a selected example.
 */
export function routeGeneral(text: string, lang: Lang): RoutedGeneral {
  const trimmed = text.trim();
  if (looksLikeIdentifier(trimmed)) {
    const privacy = SITE_HELP.find((e) => e.id === "privacy")!;
    return { entry: privacy, answer: privacy.answer[lang], score: 99 };
  }
  // Same hand-off rules as the case companion, before any general matching:
  // own case, legal advice and distress go to a person, never to site-help text.
  const kind = classifyQuestion(trimmed, lang);
  if (kind === "handoff_own_case" || kind === "handoff_legal_advice" || kind === "handoff_distress") {
    const entry = handoffEntry(kind, trimmed);
    return { entry, answer: entry.answer[lang], score: 99 };
  }
  const normalised = normalise(trimmed);
  let best: { entry: SiteHelpEntry; score: number } | null = null;
  for (const entry of SITE_HELP) {
    if (entry.hidden) continue;
    const score = scoreEntry(entry, normalised, lang);
    if (score > 0 && (!best || score > best.score)) best = { entry, score };
  }
  if (best && best.score >= 1) {
    return { entry: best.entry, answer: best.entry.answer[lang], score: best.score };
  }
  const fallback =
    normalised.split(" ").length >= 4
      ? SITE_HELP.find((e) => e.id === "general-no-match")!
      : SITE_HELP.find((e) => e.id === "general-clarification")!;
  return { entry: fallback, answer: fallback.answer[lang], score: 0 };
}

/** Suggested questions for the general panel (stable order, bilingual). */
export function generalSuggestions(lang: Lang): SiteHelpEntry[] {
  return SITE_HELP.filter((e) => e.suggest && !e.hidden);
}

/** The versioned source label shown with every general answer. */
export function siteHelpSourceLabel(lang: Lang): string {
  return lang === "nl"
    ? `Gecontroleerde site-help inhoud, versie v${SITE_HELP_VERSION}`
    : `Reviewed site-help content, version v${SITE_HELP_VERSION}`;
}
