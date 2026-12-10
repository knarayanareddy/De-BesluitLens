import type { Capability, L10n, OutcomeType, SyntheticEvent, Tension } from "./types";

/* ------------------------------------------------------------------------------------------------
 * Outcome wording.
 * NL strings are NOT written here: they come verbatim from the starter's templates
 * (data/uitleg/gezag.yaml and data/besluiten/reisdocument-minderjarige.yaml) — with one documented
 * local amendment: `gevolg.niet_te_bepalen` is reworded to conditional fictional-example phrasing
 * (review P1-6; see scripts/generate-data.py, which applies it after loading the vendor YAML).
 * EN strings are an authored English adaptation (same placeholders), not an official translation.
 * ---------------------------------------------------------------------------------------------- */

export interface OutcomeEn {
  term: string;
  statement: string;
  meaning: string;
  consequence: string;
}

export const OUTCOME_EN: Record<OutcomeType, OutcomeEn> = {
  gezamenlijk_ouderlijk_gezag: {
    term: "joint parental authority (gezamenlijk ouderlijk gezag)",
    statement: "{houders} share gezag over {kind}.",
    meaning: "This is called joint parental authority: the two parents hold gezag together.",
    consequence: "We therefore need consent from {houders}.",
  },
  eenhoofdig_ouderlijk_gezag: {
    term: "single-parent authority (eenhoofdig ouderlijk gezag)",
    statement: "{houders} alone holds gezag over {kind}.",
    meaning: "This is called single-parent authority: one parent holds gezag.",
    consequence: "We therefore only need consent from {houders}.",
  },
  gezamenlijk_gezag: {
    term: "joint authority (gezamenlijk gezag)",
    statement: "{houders} share gezag over {kind}.",
    meaning:
      "This is called joint authority: a parent holds gezag together with someone who is not the child's parent, for example a partner.",
    consequence: "We therefore need consent from {houders}.",
  },
  voogdij: {
    term: "guardianship (voogdij)",
    statement: "Gezag over {kind} lies with {houders}.",
    meaning:
      "This is called guardianship: someone who is not a parent holds gezag. That can also be a youth-care organisation.",
    consequence: "We therefore need consent from {houders}.",
  },
  tijdelijk_geen_gezag: {
    term: "temporarily no gezag (tijdelijk geen gezag)",
    statement: "At this moment nobody holds gezag over {kind}.",
    meaning:
      "This is called temporarily no gezag: nobody can exercise gezag right now, for example because the parent who held it has died.",
    consequence: "At this moment nobody can give consent. We would contact you to discuss what is needed.",
  },
  niet_te_bepalen: {
    term: "gezag cannot be determined (gezag niet te bepalen)",
    statement: "The data in the BRP do not show who holds gezag over {kind}.",
    meaning:
      "That does not mean nobody has gezag. There is simply not enough data to say with certainty. Someone may well hold gezag; this outcome only says the data cannot tell.",
    consequence:
      "We therefore cannot establish who has to give consent. In this fictional example we would ask you for additional information. What a real request requires must be confirmed by the responsible organisation.",
  },
  geen_gezag: {
    term: "no gezag (geen gezag)",
    statement: "According to the data, {persoon} does not hold gezag over a minor child.",
    meaning: "Someone can be a child's parent without holding gezag.",
    consequence: "",
  },
  geen_gezaghouder: {
    term: "no holder of gezag (geen gezaghouder)",
    statement: "According to the data nobody holds gezag over {kind}.",
    meaning: "No gezag is then given, for example because {kind} is an adult or has died.",
    consequence:
      "According to the data nobody's consent is needed. We would check this and contact you if anything is required.",
  },
};

export const EN_TOELICHTING = "The gezag determination gives this explanation with the outcome: {toelichting}";
export const EN_IN_ONDERZOEK =
  "Note: a data item needed to determine gezag is currently under investigation. The outcome may therefore still change.";

/** Informal English glosses of the Dutch toelichting texts used by curated cases (flagged as translations). */
export const TOELICHTING_EN: Record<string, string> = {
  "Gezag kan niet worden bepaald omdat minderjarige niet in Nederland woont.":
    "Gezag cannot be determined because the minor does not live in the Netherlands.",
};

/**
 * Full explanation sentences for test-case explanations that point the other way from facts stated
 * in the same case. Shown instead of the generic sentence: the explanation is labelled as what the
 * test case says, not as a fact about the person. Keyed by the Dutch toelichting text.
 */
export const TOELICHTING_CONFLICT: Record<string, L10n> = {
  "Gezag kan niet worden bepaald omdat minderjarige niet in Nederland woont.": {
    nl: "Het testgeval geeft deze reden: de minderjarige woont niet in Nederland. De feiten in hetzelfde testgeval zeggen het tegenovergestelde (in Nederland geboren, niet geëmigreerd). Deze pagina kan dat niet vaststellen; de gemeente zou moeten nagaan waar het kind woont.",
    en: "The test case gives this reason: the minor does not live in the Netherlands. The facts stated in the same case say the opposite (born in the Netherlands, has not emigrated). The page cannot settle this; the municipality would have to check where the child lives.",
  },
};

export function joinNames(names: string[], lang: "nl" | "en"): string {
  const and = lang === "nl" ? "en" : "and";
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

export function fill(template: string, values: Record<string, string>): string {
  // mirrors the starter's `_fill`: substitute placeholders, collapse whitespace
  return template
    .replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? `{${k}}`)
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/* ------------------------------------------------------------------------------------------------
 * Curated cases (bilingual facts, glosses, unknowns, tensions)
 * ---------------------------------------------------------------------------------------------- */

export interface CuratedCase {
  slug: string;
  scenarioId: string;
  badge: L10n;
  headline: L10n;
  summary: L10n;
  /** English rendering for each given-step index that has a plain sentence */
  factsEn: Record<number, string>;
  ruleGlossEn: string;
  unknowns: L10n[];
  tensions: Tension[];
  extraLimitations: L10n[];
  /** order of closing events (after the shared opening) */
  closing: "joint" | "indeterminate" | "guardian" | "none";
  /**
   * Fact ids (e.g. "fact-8") to cite in the "why" sentence, in that order. These are the
   * data the quoted rule is about; without this, the heuristic in build.ts applies.
   */
  reasonFactIds?: string[];
}

export const CURATED: CuratedCase[] = [
  {
    slug: "gezamenlijk-ouderlijk-gezag",
    scenarioId: "twee-ouders-met-relatie:19",
    badge: { nl: "Gezamenlijk ouderlijk gezag", en: "Joint parental authority" },
    headline: {
      nl: "Paspoort voor Bert: toestemming van twee ouders",
      en: "Passport for Bert: consent from two parents",
    },
    summary: {
      nl: "Het testgeval verwacht dat twee gehuwde ouders samen het gezag hebben. Een ‘gewone’ uitkomst: wat laat dit zien, en wat nog niet?",
      en: "The test case expects two married parents to hold gezag together. An ‘ordinary’ outcome: what does it show, and what does it not?",
    },
    factsEn: {
      1: "Gerda is an adult",
      3: "Aart is an adult",
      5: "Bert is registered in the BRP",
      6: "Bert has Aart and Gerda as parents",
      7: "Bert was born 7 years ago",
      8: "Gerda and Aart married 8 years ago",
    },
    ruleGlossEn:
      "If the parents were married or in a registered partnership for a period after the child's birth, the parents have joint parental authority.",
    unknowns: [
      {
        nl: "Het testgeval zegt niet welke van de gegevens (bijvoorbeeld de huwelijksdatum) in een echt systeem doorslaggevend zouden zijn.",
        en: "The test case does not say which data item (for example the marriage date) would be decisive in a real system.",
      },
    ],
    tensions: [],
    extraLimitations: [],
    closing: "joint",
    reasonFactIds: ["fact-7", "fact-8", "fact-6"],
  },
  {
    slug: "gezag-niet-te-bepalen",
    scenarioId: "gezag-meerderjarige/meerderjarige-rni:18",
    badge: { nl: "Gezag niet te bepalen", en: "Gezag cannot be determined" },
    headline: {
      nl: "Paspoort voor Mees: de gegevens volstaan niet",
      en: "Passport for Mees: the data are not enough",
    },
    summary: {
      nl: "Het testgeval verwacht ‘gezag niet te bepalen’. Dat betekent niet dat niemand gezag heeft — maar wat dan wel, en wat nu?",
      en: "The test case expects ‘gezag cannot be determined’. That does not mean nobody has gezag — so what does it mean, and what happens next?",
    },
    factsEn: {
      1: "Mark is registered in the BRP",
      2: "Mark is an adult",
      4: "Marlies is registered in the BRP",
      5: "Marlies is an adult",
      6: "Mark and Marlies are married to each other",
      8: "Mees is registered in the RNI (register of non-residents)",
      9: "Mees is a minor",
      10: "Mees was born in the Netherlands",
      11: "Mees has never emigrated",
      12: "Mees has Marlies as parent 1",
      13: "Mees has Mark as parent 2",
    },
    ruleGlossEn: "A person registered in the RNI gets ‘gezag cannot be determined’ when their age is below 18.",
    unknowns: [
      {
        nl: "Waar het kind woont is niet vastgesteld: het testgeval geeft een reden die de vermelde feiten tegenspreken. De gemeente zou dat moeten nagaan.",
        en: "Where the child lives is not established: the test case gives a reason that the stated facts contradict. The municipality would have to check it.",
      },
      {
        nl: "Welk document een gemeente in plaats daarvan zou accepteren is niet vastgelegd: de procedure van de fictieve gemeente is in de starter verzonnen.",
        en: "Which document a municipality would accept instead is not recorded: the fictional municipality's procedure is made up in the starter.",
      },
    ],
    tensions: [
      {
        id: "t-rni-residence",
        title: {
          nl: "Toelichting en gegevens zeggen niet precies hetzelfde",
          en: "The explanation text and the facts do not say exactly the same thing",
        },
        text: {
          nl: "De toelichting bij de uitkomst zegt dat het kind niet in Nederland woont. De gegevens in het testgeval vermelden alleen de inschrijving in de RNI (en dat het kind in Nederland is geboren en niet is geëmigreerd), niet de woonplaats zelf. De regel in de specificatie noemt de RNI-inschrijving én een leeftijd onder 18 als reden. We lossen dit niet op en vullen niets aan: een inhoudelijke beoordeling hoort bij een domeinexpert.",
          en: "The explanation attached to the outcome says the child does not live in the Netherlands. The test case's facts only mention RNI registration (and that the child was born in the Netherlands and never emigrated), not residence itself. The rule in the specification names RNI registration and an age under 18 as the reason. We do not resolve this or fill the gap: a substantive assessment belongs with a domain expert.",
        },
        between: ["claim-outcome-0", "claim-facts", "claim-rule"],
      },
    ],
    extraLimitations: [],
    closing: "indeterminate",
    reasonFactIds: ["fact-8", "fact-9"],
  },
  {
    slug: "voogdij-derde",
    scenarioId: "gerechtelijke-uitspraak:99",
    badge: { nl: "Voogdij (iemand die geen ouder is)", en: "Guardianship (someone who is not a parent)" },
    headline: {
      nl: "Paspoort voor Bert: het gezag ligt niet bij de ouders",
      en: "Passport for Bert: gezag does not lie with the parents",
    },
    summary: {
      nl: "Een rechterlijke uitspraak benoemt een derde tot voogd. Gezag kan dus ook bij iemand liggen die geen ouder is — het testgeval noemt die persoon niet.",
      en: "A court ruling appoints a third party as guardian. Gezag can therefore lie with someone who is not a parent — the test case does not name that person.",
    },
    factsEn: {
      1: "Ariana is an adult",
      3: "Gerard is an adult",
      4: "The minor Bert has two parents, Gerda and Aart, who were not married to each other when Bert was born",
      5: "In a court ruling a third party was appointed guardian",
    },
    ruleGlossEn: "If there is a court ruling that a guardian holds gezag, this is guardianship (voogdij).",
    unknowns: [
      {
        nl: "Wie de voogd is, staat niet in het testgeval. Ariana en Gerard komen voor als meerderjarige personen, maar de stappen zeggen niet of een van hen de voogd is. We vullen dat niet in.",
        en: "Who the guardian is, is not in the test case. Ariana and Gerard appear as adults, but the steps do not say whether either is the guardian. We do not fill that in.",
      },
    ],
    tensions: [],
    extraLimitations: [],
    closing: "guardian",
    reasonFactIds: ["fact-5", "fact-4"],
  },
  {
    slug: "meerdere-uitkomsten",
    scenarioId: "gezag-meerderjarige/gezag-bij-overlijden:30",
    badge: { nl: "Drie uitkomsten in één testgeval", en: "Three outcomes in one test case" },
    headline: {
      nl: "Eén vraag, drie uitkomsten: gezag over drie kinderen",
      en: "One question, three outcomes: gezag over three children",
    },
    summary: {
      nl: "Hier wordt gevraagd over welke kinderen één volwassene gezag heeft. Alle drie de uitkomsten blijven zichtbaar — niet alleen de eerste.",
      en: "This case asks which children one adult holds gezag over. All three outcomes stay visible — not just the first.",
    },
    factsEn: {
      1: "Hendrik is an adult",
      3: "Laura is registered in the BRP",
      4: "Laura is a minor",
      5: "Laura was born in the Netherlands",
      6: "Laura has Hendrik as parent 1",
      8: "Arjan is registered in the BRP",
      9: "Arjan is a minor",
      10: "Arjan was born in the Netherlands",
      11: "Arjan has Hendrik as parent 1",
      13: "Jan is registered in the BRP",
      14: "Jan is a minor",
      15: "Jan was born in the Netherlands",
      16: "Jan has Hendrik as parent 1",
    },
    ruleGlossEn:
      "A gezag query for an adult returns that person's gezag relationships with their surviving minor children.",
    unknowns: [],
    tensions: [],
    extraLimitations: [
      {
        nl: "Dit testgeval stelt de vraag vanuit een volwassene (‘over wie heeft Hendrik gezag?’). Het reisdocument-voorbeeld hoort bij een vraag over een minderjarige; daarom tonen we hier géén gevolg voor een aanvraag. De Python-tool van de starter weigert dezelfde combinatie ook.",
        en: "This test case asks from an adult's perspective (‘over whom does Hendrik hold gezag?’). The travel-document example belongs to a question about a minor, so we show NO consequence for an application here. The starter's Python tool also refuses this combination.",
      },
      {
        nl: "De Python-tool van de starter gebruikt voor het gevolg alleen de eerste uitkomst (outcomes[0]). BesluitLens toont elke uitkomst afzonderlijk.",
        en: "The starter's Python tool uses only the first outcome (outcomes[0]) for the consequence. BesluitLens shows every outcome separately.",
      },
    ],
    closing: "none",
    reasonFactIds: ["fact-4", "fact-6", "fact-1"],
  },
];

export const DEFAULT_SLUG = CURATED[0].slug;

/* ------------------------------------------------------------------------------------------------
 * Synthetic events. All fictional. Times are relative ("D+0 09:14"), never calendar dates.
 * ---------------------------------------------------------------------------------------------- */

const NOT_PROOF: L10n = {
  nl: "Dat de regel is toegepast, dat een bepaald gegeven doorslaggevend was, of dat dit in een echt systeem zo gebeurde.",
  en: "That a rule was applied, that a particular fact was decisive, or that this happened in a real system.",
};

function ev(
  n: number,
  at: string,
  actor: L10n,
  title: L10n,
  detail: L10n,
  canShow: L10n,
): SyntheticEvent {
  return {
    id: `ev-${n}`,
    at,
    actor,
    title,
    detail,
    simulated: true,
    provenance: "synthetic",
    canShow,
    cannotShow: NOT_PROOF,
  };
}

const MUNI: L10n = { nl: "Gemeente Voorbeeldstad (fictief)", en: "Example Town municipality (fictional)" };
const SVC: L10n = { nl: "Gezag-informatievraag (gesimuleerd)", en: "Gezag information request (simulated)" };

export function syntheticEvents(closing: CuratedCase["closing"]): SyntheticEvent[] {
  const base: SyntheticEvent[] = [
    ev(1, "D+0 09:14", MUNI,
      { nl: "Aanvraag paspoort ontvangen", en: "Passport application received" },
      { nl: "Een fictieve baliemedewerker registreert de aanvraag. Er is geen echte aanvraag.", en: "A fictional front-desk employee registers the application. There is no real application." },
      { nl: "Dat in een echt systeem een aanvraag zou zijn geregistreerd.", en: "That in a real system an application would have been registered." }),
    ev(2, "D+0 09:15", MUNI,
      { nl: "Gezaginformatie gevraagd", en: "Gezag information requested" },
      { nl: "Gesimuleerd verzoek aan de gezag-informatievraag voor het kind uit het testgeval. Er is geen verbinding met de BRP of RvIG gemaakt.", en: "Simulated request to the gezag information service for the child in the test case. No connection to the BRP or RvIG was made." },
      { nl: "Dat een gegevensverzoek is gedaan (in een echt systeem).", en: "That a data request was made (in a real system)." }),
    ev(3, "D+0 09:15", SVC,
      { nl: "Antwoord ontvangen: verwachte uitkomst uit testgeval", en: "Answer received: expected outcome from test case" },
      { nl: "Het antwoord is de verwachte uitkomst uit het openbare testgeval. Het algoritme van RvIG is niet uitgevoerd.", en: "The answer is the expected outcome from the public test case. RvIG's algorithm was not executed." },
      { nl: "Dat een uitkomst is verstrekt (in een echt systeem).", en: "That an outcome was supplied (in a real system)." }),
    ev(4, "D+0 09:21", MUNI,
      { nl: "Uitkomst getoond aan medewerker", en: "Outcome shown to caseworker" },
      { nl: "De medewerker ziet de uitkomst. Een mens beslist; het algoritme neemt zelf geen besluit.", en: "The caseworker sees the outcome. A person decides; the algorithm does not decide by itself." },
      { nl: "Dat een medewerker de uitkomst had kunnen zien.", en: "That a caseworker could have seen the outcome." }),
  ];
  if (closing === "none") {
    // adult-perspective case: there is no application, so no application/letter events — only the simulated query
    return base.slice(1, 3);
  }
  const tail: SyntheticEvent[] = [];
  if (closing === "joint")
    tail.push(ev(5, "D+0 09:40", MUNI,
      { nl: "Toestemmingsverklaringen gevraagd (voorbeeld)", en: "Consent declarations requested (example)" },
      { nl: "Fictieve gemeente-procedure uit de starter: toestemming van beide gezaghouders.", en: "Fictional municipal procedure from the starter: consent from both holders of gezag." },
      { nl: "Dat een volgende stap in het fictieve voorbeeld is gezet.", en: "That a next step was taken in the fictional example." }));
  if (closing === "indeterminate")
    tail.push(ev(5, "D+0 09:40", MUNI,
      { nl: "Uittreksel gezagsregister gevraagd (voorbeeld)", en: "Gezag-register extract requested (example)" },
      { nl: "Fictieve gemeente-procedure uit de starter: de aanvrager wordt gevraagd om een uittreksel uit het gezagsregister.", en: "Fictional municipal procedure from the starter: the applicant is asked for an extract from the gezag register." },
      { nl: "Dat een volgende stap in het fictieve voorbeeld is gezet.", en: "That a next step was taken in the fictional example." }));
  if (closing === "guardian")
    tail.push(ev(5, "D+0 09:40", MUNI,
      { nl: "Toestemming van voogd gevraagd (voorbeeld)", en: "Consent requested from guardian (example)" },
      { nl: "Fictieve gemeente-procedure uit de starter: toestemming van de voogd. Wie dat is, staat niet in het testgeval.", en: "Fictional municipal procedure from the starter: consent from the guardian. Who that is, is not in the test case." },
      { nl: "Dat een volgende stap in het fictieve voorbeeld is gezet.", en: "That a next step was taken in the fictional example." }));
  tail.push(ev(tail.length + 5, "D+1 10:02", MUNI,
    { nl: "Uitlegbrief klaargezet (voorbeeld)", en: "Explanation letter prepared (example)" },
    { nl: "BesluitLens toont dit als voorbeeld van de uitleg die bij een besluit zou kunnen horen. Er is geen echt besluit genomen.", en: "BesluitLens shows this as an example of the explanation that could accompany a decision. No real decision was taken." },
    { nl: "Dat dit voorbeeld is gegenereerd.", en: "That this example was generated." }));
  return [...base, ...tail];
}

/* ------------------------------------------------------------------------------------------------
 * Capability manifest (status matrix)
 * ---------------------------------------------------------------------------------------------- */

export const CAPABILITIES: Capability[] = [
  {
    id: "starter-fixtures",
    name: { nl: "RvIG-testgevallen uit de starter (294 gevallen, 307 uitkomsten)", en: "RvIG test cases from the starter (294 cases, 307 outcomes)" },
    status: "fixture_backed",
    detail: { nl: "Verwachte uitkomsten van openbare specificaties. Geen uitvoering van het algoritme.", en: "Expected outcomes from public specifications. No execution of the algorithm." },
  },
  {
    id: "rvig-execution",
    name: { nl: "Uitvoering van het RvIG-gezagalgoritme", en: "Execution of the RvIG gezag algorithm" },
    status: "unavailable",
    detail: { nl: "Niet gebouwd: de Java-module heeft een database met BRP-gegevens nodig. Er is geen BRP-koppeling en er wordt geen wettelijke uitkomst berekend.", en: "Not built: the Java module needs a database with BRP data. There is no BRP connection and no legal result is calculated." },
  },
  {
    id: "registration-check",
    name: { nl: "Registratiecheck (11 vragen) — TypeScript-port, live in de browser/server", en: "Registration check (11 questions) — TypeScript port, live" },
    status: "actual_local_execution",
    detail: { nl: "Draait echt, lokaal, op de openbare registratie-momentopname. Pariteit met de Python-tool van de starter wordt getest.", en: "Really runs, locally, on the public register snapshot. Parity with the starter's Python tool is tested." },
  },
  {
    id: "python-generation",
    name: { nl: "Starter-tooling (Python) uitgevoerd bij het genereren van data", en: "Starter tooling (Python) executed during data generation" },
    status: "actual_local_execution",
    detail: { nl: "scripts/generate-data.py voert check, explain en specs van de starter uit en schrijft referentie-uitvoer.", en: "scripts/generate-data.py executes the starter's check, explain and specs and writes reference output." },
  },
  {
    id: "synthetic-timeline",
    name: { nl: "Tijdlijn van gegevensverwerking", en: "Data-processing timeline" },
    status: "synthetic",
    detail: { nl: "Gegenereerde, zichtbaar gesimuleerde gebeurtenissen. Geen logboek van een organisatie is geraadpleegd.", en: "Generated, visibly simulated events. No organisation's log was accessed." },
  },
  {
    id: "review-actions",
    name: { nl: "Beoordelingsacties van de reviewer", en: "Reviewer actions" },
    status: "simulated",
    detail: { nl: "Lokale demo-activiteit in uw browser. Geen echte beoordelaar, validatie of goedkeuring.", en: "Local demo activity in your browser. No real reviewer, validation or approval." },
  },
  {
    id: "drafts-export",
    name: { nl: "Concepten, afdrukken en export (JSON, tekst)", en: "Drafts, print and export (JSON, text)" },
    status: "implemented",
    detail: { nl: "Alles lokaal. Er wordt niets verstuurd en niets op een server bewaard.", en: "All local. Nothing is sent and nothing is stored on a server." },
  },
  {
    id: "i18n",
    name: { nl: "Tweetalig (NL/EN) met behoud van casus en pagina", en: "Bilingual (NL/EN) preserving case and page" },
    status: "implemented",
    detail: { nl: "Sleutelpariteit wordt getest. Brontekst van testgevallen blijft Nederlands; Engels is een eigen vertaling voor de uitgelichte casussen.", en: "Key parity is tested. Test-case source text stays Dutch; English is an own translation for the featured cases." },
  },
  {
    id: "live-register",
    name: { nl: "Live ophalen uit het Algoritmeregister", en: "Live fetch from the Algoritmeregister" },
    status: "future",
    detail: { nl: "Niet gebouwd. De demo werkt volledig op de vastgezette momentopname van 24 november 2026.", en: "Not built. The demo works entirely on the pinned snapshot of 24 November 2026." },
  },
  {
    id: "ldv",
    name: { nl: "Koppeling met een Logboek Dataverwerkingen (LDV)", en: "Connection to a Logboek Dataverwerkingen (LDV)" },
    status: "future",
    detail: { nl: "Alleen ontworpen (zie Platform). Geen conformiteit met enige standaard geclaimd.", en: "Design only (see Platform). No conformance to any standard is claimed." },
  },
  {
    id: "panel",
    name: { nl: "Inbedbaar besluitpaneel", en: "Embeddable decision panel" },
    status: "future",
    detail: { nl: "Alleen ontworpen. Het pakketformaat en de API-route zijn de eerste bouwstenen.", en: "Design only. The package format and API route are the first building blocks." },
  },
  {
    id: "regelrecht",
    name: { nl: "RegelRecht-voorbeeld (apart regelvoorbeeld)", en: "RegelRecht example (separate rules example)" },
    status: "unavailable",
    detail: { nl: "Niet geverifieerd: in deze omgeving was geen Rust-toolchain beschikbaar en er is geen poging gedaan om de engine te bouwen of uit te voeren. Niets nagebootst.", en: "Not verified: no Rust toolchain was available in this environment and no attempt was made to build or run the engine. Nothing is faked." },
  },
  {
    id: "ai-drafting",
    name: { nl: "AI-ondersteund opstellen", en: "AI-assisted drafting" },
    status: "unavailable",
    detail: { nl: "Niet gebouwd. De demo werkt zonder externe AI-aanbieder; er gaan geen persoonsgegevens naar externe diensten.", en: "Not built. The demo works without an external AI provider; no personal data goes to external services." },
  },
  {
    id: "brp",
    name: { nl: "BRP-koppeling / echte persoonsgegevens", en: "BRP connection / real personal data" },
    status: "unavailable",
    detail: { nl: "Bewust niet aanwezig. Alle personen zijn fictief.", en: "Deliberately absent. All persons are fictional." },
  },
  {
    id: "resident-companion",
    name: { nl: "Vraaggenoot met gecontroleerde antwoorden", en: "Companion with curated answers" },
    status: "implemented",
    detail: {
      nl: "Antwoorden zijn vooraf geschreven en deterministisch gekoppeld aan het bewijspakket: geen netwerk, geen model. Het gesprek blijft op de pagina en wordt niet bewaard.",
      en: "Answers are pre-written and deterministically linked to the evidence package: no network, no model. The conversation stays on the page and is not stored.",
    },
  },
  {
    id: "companion-ai",
    name: { nl: "Optionele AI-antwoorden (experimenteel)", en: "Optional AI answers (experimental)" },
    status: "unavailable",
    detail: {
      nl: "Standaard uit. Alleen actief als een beheerder GREENPT_API_KEY (GreenPT chat-completions) of BESLUITLENS_AI_ENDPOINT instelt (zie README); zonder configuratie geeft de API 503 en blijven de gecontroleerde antwoorden staan. De sleutel blijft op de server; prompts worden niet gelogd of bewaard.",
      en: "Off by default. Active only when an administrator sets GREENPT_API_KEY (GreenPT chat completions) or BESLUITLENS_AI_ENDPOINT (see the README); without configuration the API returns 503 and curated answers remain. The key stays on the server; prompts are never logged or stored.",
    },
  },
  {
    id: "cloud-speech",
    name: { nl: "Optionele spraak in de cloud (STT + TTS)", en: "Optional cloud speech (STT + TTS)" },
    status: "unavailable",
    detail: {
      nl: "Standaard uit. Opnemen gaat naar GreenPT op het EU-eindpunt (spraak-tot-tekst); zonder GreenPT-sleutel via OpenRouter met Fish Audio Transcribe 2 Pro (free) — niet gegarandeerd in de EU. Voorlezen gaat via OpenRouter met Fish Audio S3 Pro (free) — niet gegarandeerd in de EU. Chat-vragen gaan naar GreenPT. Pas ná toestemming en met sleutels op de server; het gesproken tekst is exact het getoonde antwoord en bij storing valt de browser terug. Zonder sleutels werkt de demo volledig zonder deze functies.",
      en: "Off by default. Recording goes to GreenPT's EU endpoint (speech-to-text); without a GreenPT key it goes through OpenRouter with Fish Audio Transcribe 2 Pro (free) — not guaranteed to be processed in the EU. Read-aloud goes through OpenRouter with Fish Audio S3 Pro (free) — not guaranteed to be processed in the EU. Chat questions go to GreenPT. Only after consent, with keys server-side; the spoken text is exactly the displayed answer and the browser is the fallback on failure. Without keys the demo works fully without these features.",
    },
  },
  {
    id: "read-aloud",
    name: { nl: "Voorlezen van getoonde tekst", en: "Read-aloud of on-screen text" },
    status: "implemented",
    detail: {
      nl: "Optioneel, geen autoplay en geen microfoon: gebruikt de spraakfunctie van de browser met zichtbare status, pauze en stoppen. Beschikbaarheid wordt eerlijk gemeld.",
      en: "Optional, no autoplay and no microphone: uses the browser's speech function with visible status, pause and stop. Availability is reported honestly.",
    },
  },
  {
    id: "speech-input",
    name: { nl: "Spraaknotatie voor het stellen van een vraag", en: "Speech input for asking a question" },
    status: "implemented",
    detail: {
      nl: "Alleen in browsers met spraakherkenning; het transcript moet worden bewerkt en bevestigd vóór het een vraag wordt. Niets wordt opgeslagen of doorgestuurd door de app.",
      en: "Only in browsers with speech recognition; the transcript must be edited and confirmed before it becomes a question. Nothing is stored or forwarded by the app.",
    },
  },
];
