/**
 * Curated companion answers for the resident case view.
 *
 * Every answer is pre-written, bilingual and grounded in the evidence package
 * of the example it is shown for. Answers never claim an execution of the
 * algorithm, never give a legal deadline, and always separate example facts
 * from observed execution (the boundary statements live in the evidence
 * package itself; these answers must not contradict them).
 *
 * `evidenceIds` are NOT hard-coded per case: each card declares which claim
 * types / source ids it cites, and `resolveEvidence` maps them onto the real
 * ids of the package they are rendered for. Tests assert that every resolved
 * id exists in every package the card applies to.
 */
import type { Claim, Domain, EvidencePackage, Lang, L10n, OutcomeType } from "@/lib/evidence/types";

export type AnswerStatus = "answered" | "partial" | "clarification" | "cannot_answer" | "help";

export type AnswerActionKind = "open_evidence" | "start_draft" | "help";

export interface AnswerAction {
  kind: AnswerActionKind;
  /** for start_draft: the wizard path id */
  target?: "correct" | "question" | "review" | "objection";
}

export interface AnswerCard {
  id: string;
  /** The suggested question shown as a button (bilingual). */
  question: L10n;
  /** The answer body (bilingual). May use {term} {facts} {unknowns} {rule}. */
  answer: L10n;
  /** Deterministic routing keywords, matched against the normalised question. */
  match: { nl: string[]; en: string[] };
  status: AnswerStatus;
  /** Chip: curated (default), none = "no matching answer", privacy reminder. */
  chip?: "curated" | "none" | "privacy" | "handoff";
  /** Hidden from the suggested list (router fallbacks). */
  hidden?: boolean;
  /** Offered as a suggested question. */
  suggest?: boolean;
  /** Domain isolation: which example-domains this card may answer for.
   * Absent = Gezag only (existing cards were all written for the Gezag
   * example); cards offered in more than one domain list them explicitly. */
  domains?: Domain[];
  /** Case isolation: only these slugs. */
  slugs?: string[];
  /** Case isolation: only packages containing one of these outcome types. */
  outcomeTypes?: OutcomeType[];
  /** Only packages with more than one outcome. */
  multiOnly?: boolean;
  /** Claim types cited from the package (resolved to concrete ids). Prefer
   * `claimIds` for new cards: type-wide matching can cite unrelated claims. */
  claimTypes?: Claim["type"][];
  /** Explicit, relevant claim ids of the package this card cites (resolved;
   * ids absent from the package are dropped, never invented). */
  claimIds?: string[];
  /** Stable source ids cited from the package (resolved, missing ones dropped). */
  sourceIds?: string[];
  actions?: AnswerAction[];
}

export interface ResolvedEvidence {
  claimIds: string[];
  sourceIds: string[];
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

export const CARDS: AnswerCard[] = [
  /* --- misconception-first, as recommended by the research memo --- */
  {
    id: "meaning",
    question: { nl: "Wat betekent deze uitkomst?", en: "What does this outcome mean?" },
    answer: {
      nl: "In dit testgeval is dit de verwachte uitkomst: {term}. Het komt uit de openbare testspecificatie — wat er in een echt geval zou gelden, kunnen we hier niet vaststellen.",
      en: "In this test case this is the expected outcome: {term}. It comes from the public specification — what would apply in a real case, we cannot establish here.",
    },
    match: {
      nl: ["wat betekent", "wat is de uitkomst", "uitkomst betekenen", "verwacht als uitkomst", "verwacht"],
      en: [
        "what does this mean",
        "what does it mean",
        "what does this outcome mean",
        "meaning of",
        "what is the outcome",
        "expects",
        "expected outcome",
      ],
    },
    status: "answered",
    claimTypes: ["outcome"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "nobody-gezag",
    question: {
      nl: "Betekent dit dat niemand gezag heeft?",
      en: "Does this mean nobody has authority?",
    },
    answer: {
      nl: "Nee. ‘Niet te bepalen’ betekent niet dat niemand gezag heeft. Het betekent dat dit testgeval geen gezag kon vaststellen op basis van de beschikbare gegevens — bijvoorbeeld omdat een registratie ontbreekt. Ook dan kan gezag wél bestaan, maar blijkt het niet uit deze gegevens.",
      en: "No. ‘Cannot be determined’ does not mean that nobody has authority. It means this test case could not establish authority from the available facts — for example because a registration is missing. Authority may well exist but not follow from these facts.",
    },
    match: {
      nl: ["niemand gezag", "geen gezag heeft", "niemand heeft gezag", "betekent dit dat niemand"],
      en: ["nobody has authority", "no one has authority", "nobody holds authority", "does that mean nobody"],
    },
    status: "answered",
    outcomeTypes: ["niet_te_bepalen"],
    claimTypes: ["outcome"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "why-indeterminate",
    question: {
      nl: "Waarom kan dit niet worden bepaald?",
      en: "Why can this not be determined?",
    },
    answer: {
      nl: "Omdat het testgeval een gegeven mist dat de regel nodig heeft — bijvoorbeeld een registratie van gezag. Zie de onzekerheidsregels en de regel hierboven. In een echt geval zou een mens kunnen navragen welk gegeven ontbreekt; hier tonen we alleen wat het testgeval bevat.",
      en: "Because the test case lacks a fact the rule needs — for example a registration of authority. See the uncertainty statements and the rule above. In a real case a person could ask which fact is missing; here we only show what the test case contains.",
    },
    match: {
      nl: ["waarom kan dit niet", "waarom niet te bepalen", "waarom kan het niet", "niet te bepalen", "niet vaststellen"],
      en: ["why can this not", "why not determined", "cannot be determined means", "why cannot", "cannot establish"],
    },
    status: "partial",
    outcomeTypes: ["niet_te_bepalen"],
    claimTypes: ["uncertainty", "rule"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "which-data",
    question: {
      nl: "Welke gegevens zijn hier gebruikt?",
      en: "Which data was used here?",
    },
    answer: {
      nl: "In dit testgeval staan bepaalde gegevens vermeld — zie de feitenlijst. Dat zijn gegevens in een fictief testgeval, geen waargenomen gegevens uit een echt dossier. Welk gegeven bij een echte beoordeling zou doorslaan, weten we niet: er is geen uitvoering geweest.",
      en: "The test case states certain facts — see the fact list. Those are facts in a fictional test case, not observed data from a real file. Which fact would tip a real assessment, we do not know: there was no execution.",
    },
    match: {
      nl: ["welke gegevens", "gegevens gebruikt", "welke data", "welke feiten", "gegevens van mij"],
      en: ["which data", "what data", "data used", "which facts", "facts used"],
    },
    status: "partial",
    claimTypes: ["facts"],
    sourceIds: ["src-fixture", "src-execution"],
    suggest: true,
    actions: [{ kind: "open_evidence" }, { kind: "start_draft", target: "question" }],
  },
  {
    id: "not-real",
    question: { nl: "Is dit een echt besluit?", en: "Is this a real decision?" },
    answer: {
      nl: "Nee. Dit is een testvoorbeeld: de aanvraag, de gemeente en de brief zijn fictief. Het RvIG-algoritme is hier niet uitgevoerd en er is geen koppeling met echte gegevens. U kunt het gebruiken om te oefenen met lezen — niet als bewijs van een echt besluit.",
      en: "No. This is a test example: the application, the municipality and the letter are fictional. The RvIG algorithm was not executed here and there is no connection to real data. You can use it to practise reading — not as proof of a real decision.",
    },
    match: {
      nl: ["echt besluit", "echte besluit", "is dit echt", "nepbesluit", "fictief", "fictieve", "geen besluit"],
      en: ["real decision", "is this real", "fictional", "fake decision", "no decision", "not a decision"],
    },
    status: "answered",
    claimTypes: ["boundary"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "algorithm-ran",
    question: {
      nl: "Is het algoritme hier uitgevoerd?",
      en: "Was the algorithm executed here?",
    },
    answer: {
      nl: "Nee — het algoritme is hier niet uitgevoerd. Dit pakket toont wat een openbaar testgeval verwacht en welke regel daarvoor beschreven is. Wat er bij een echte uitvoering zou gebeuren, is niet waargenomen; er is geen uitvoeringslog.",
      en: "No — the algorithm was not executed here. This package shows what a public test case expects and which rule is described for it. What would happen in a real execution was not observed; there is no execution log.",
    },
    match: {
      nl: ["algoritme uitgevoerd", "is dit uitgevoerd", "uitvoering van het algoritme", "draait het algoritme", "uitgevoerd", "algoritme"],
      en: ["algorithm executed", "was the algorithm", "algorithm run", "did it run", "executed here", "algorithm"],
    },
    status: "answered",
    claimTypes: ["algorithm_role", "boundary"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "which-rule",
    question: { nl: "Welke regel hoort hierbij?", en: "Which rule belongs here?" },
    answer: {
      nl: "Bij dit voorbeeld hoort een openbare regel uit RvIG’s specificaties: {rule}. De regel beschrijft hoe de verwachte uitkomst wordt afgeleid. Dat de regel hier ‘gebruikt’ is in de zin van een uitvoering — dat is niet vast te stellen.",
      en: "This example belongs to a public rule from RvIG’s specifications: {rule}. The rule describes how the expected outcome is derived. That the rule was ‘used’ here in the sense of an execution — that cannot be established.",
    },
    match: {
      nl: ["welke regel", "regel gebruikt", "welke wettelijke regel", "welk artikel"],
      en: ["which rule", "what rule", "rule applied", "which law"],
    },
    status: "partial",
    claimTypes: ["rule"],
    sourceIds: ["src-rule"],
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "object",
    question: { nl: "Kan ik bezwaar maken?", en: "Can I object?" },
    answer: {
      nl: "In dit voorbeeld niet: er is geen echt besluit, dus niets om bezwaar tegen te maken. Bij een echt besluit leest u in uw eigen besluitbrief hoe en binnen welke termijn u bezwaar kunt maken. Die termijn verschilt per besluit — wij noemen hier geen datum en geven geen juridisch advies. Bereid uw vraag voor of zoek juridische hulp.",
      en: "Not in this example: there is no real decision, so nothing to object to. For a real decision, your own decision letter states how and within which deadline you can object. That deadline differs per decision — we name no date here and give no legal advice. Prepare your question or seek legal help.",
    },
    match: {
      nl: ["bezwaar", "beroep aantekenen", "oneens met het besluit", "klacht indienen"],
      en: ["object", "objection", "appeal against", "disagree with the decision", "complaint"],
    },
    status: "partial",
    suggest: true,
    actions: [{ kind: "help" }, { kind: "start_draft", target: "objection" }],
  },
  {
    id: "human",
    question: {
      nl: "Hoe krijg ik een mens te spreken?",
      en: "How do I get a person involved?",
    },
    answer: {
      nl: "Drie routes, afhankelijk van wat u nodig heeft: hulp bij digitaal gebruik (bijvoorbeeld een Informatiepunt Digitale Overheid), een vraag aan de organisatie die uw besluit heeft genomen, of juridische hulp. In deze demo bestaat de gemeente niet en wordt er niets verstuurd.",
      en: "Three routes, depending on what you need: help with digital services (for example an Information Point for Digital Government), a question to the organisation that made your decision, or legal help. In this demo the municipality does not exist and nothing is sent.",
    },
    match: {
      nl: ["mens spreken", "mens te spreken", "iemand spreken", "hulp van een mens", "contact met de gemeente"],
      en: [
        "speak to a person",
        "talk to someone",
        "help from a person",
        "contact the municipality",
        "person involved",
        "get a person",
      ],
    },
    status: "help",
    suggest: true,
    actions: [{ kind: "help" }, { kind: "start_draft", target: "question" }],
  },
  {
    id: "next",
    question: { nl: "Wat kan ik nu doen?", en: "What can I do now?" },
    answer: {
      nl: "U kunt: deze uitleg lezen, de bewijzen bekijken, een vraag stellen over dit voorbeeld, of een vraag voorbereiden voor een mens (lokaal bewaard in deze browser, niets verstuurd). Er is geen automatische stap die iets naar een organisatie stuurt.",
      en: "You can: read this explanation, look at the evidence, ask a question about this example, or prepare a question for a person (kept locally in this browser, nothing sent). There is no automatic step that sends anything to an organisation.",
    },
    match: {
      nl: ["wat kan ik nu", "volgende stap", "wat moet ik doen", "wat nu"],
      en: ["what can i do now", "next step", "what should i do", "what now"],
    },
    status: "answered",
    actions: [{ kind: "start_draft", target: "question" }, { kind: "help" }, { kind: "open_evidence" }],
  },
  {
    id: "guaranteed",
    question: {
      nl: "Krijg ik dit ook in het echt?",
      en: "Will I get this in real life?",
    },
    answer: {
      nl: "Dat kan ik niet vaststellen. Ik ken uw situatie niet en dit voorbeeld gaat niet over u. Wat ik wél kan laten zien: wat dit testgeval verwacht, op welk bewijs die verwachting rust, en wat er niet vaststaat.",
      en: "I cannot establish that. I do not know your situation and this example is not about you. What I can show: what this test case expects, what evidence that expectation rests on, and what is not established.",
    },
    match: {
      nl: ["krijg ik ook", "garantie", "geldt dit voor mij", "in het echt ook"],
      en: ["will i get", "guarantee", "does this apply to me", "in real life"],
    },
    status: "cannot_answer",
    actions: [{ kind: "open_evidence" }, { kind: "help" }],
  },
  {
    id: "wrong-data",
    question: { nl: "Een gegeven klopt niet.", en: "A fact about me is wrong." },
    answer: {
      nl: "In een echt geval lijkt een verkeerd gegeven via de gemeente te worden gecorrigeerd — dat staat zo in de starter. U kunt uw eigen woorden gebruiken om dat te oefenen: stap 1 ‘Gegeven klopt niet’. Controleer daarna altijd of de correctie ook echt is doorgevoerd. In dit voorbeeld is niets gecorrigeerd of verstuurd.",
      en: "In a real case a wrong fact is corrected via the municipality — that is what the starter states. You can use your own words to practise: step 1 ‘A fact is wrong’. Then always check whether the correction was actually applied. In this example nothing was corrected or sent.",
    },
    match: {
      nl: ["gegeven klopt niet", "gegevens kloppen niet", "onjuiste gegevens", "foute gegevens", "gegevens wijzigen"],
      en: ["fact is wrong", "data is wrong", "incorrect data", "wrong data", "correct my data"],
    },
    status: "partial",
    actions: [{ kind: "start_draft", target: "correct" }, { kind: "help" }],
  },
  {
    id: "who-decides",
    question: { nl: "Wie beslist er uiteindelijk?", en: "Who actually decides?" },
    answer: {
      nl: "Niet dit algoritme. Het algoritme draagt een verwachting aan; over een echt besluit beslist de bevoegde organisatie — in de praktijk met een mens die de uitkomst leest en de gegevens toetst. In dit voorbeeld is er geen organisatie en geen besluit.",
      en: "Not this algorithm. The algorithm supplies an expectation; for a real decision the competent organisation decides — in practice with a person who reads the outcome and checks the data. In this example there is no organisation and no decision.",
    },
    match: {
      nl: ["wie beslist", "wie bepaalt", "wie neemt het besluit", "beslist"],
      en: ["who decides", "who determines", "who makes the decision", "decides"],
    },
    status: "answered",
    claimTypes: ["algorithm_role"],
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "is-this-about-me",
    question: { nl: "Gaat dit over mijn eigen situatie?", en: "Is this about my own situation?" },
    answer: {
      nl: "Nee. Dit gaat over een fictief testgeval met verzonnen personen en instellingen. Over uw eigen situatie kunnen we niets vaststellen — dat kan alleen een organisatie met toegang tot uw gegevens.",
      en: "No. This is about a fictional test case with invented people and institutions. We cannot establish anything about your own situation — only an organisation with access to your data can do that.",
    },
    match: {
      nl: ["gaat dit over mij", "mijn situatie", "over mijzelf", "is dit van mij"],
      en: ["about me", "my situation", "about myself", "is this mine"],
    },
    status: "answered",
    actions: [{ kind: "help" }],
  },
  {
    id: "explain-unknowns",
    question: { nl: "Wat weten jullie niet?", en: "What do you not know?" },
    answer: {
      nl: "Per voorbeeld tonen we een lijst ‘wat niet vaststaat’: gegevens die ontbreken, vragen die het testgeval niet beantwoordt, en dingen die we simpelweg niet kunnen afleiden. Die lijst staat ook bij het bewijs. Een onbekende is geen antwoord — we vullen niets in.",
      en: "Per example we show a list of ‘what is not established’: missing facts, questions the test case does not answer, and things we simply cannot derive. That list is also in the evidence. An unknown is not an answer — we do not fill things in.",
    },
    match: {
      nl: ["wat weten jullie niet", "wat is niet vastgesteld", "wat ontbreekt"],
      en: ["what do you not know", "what is not established", "what is missing"],
    },
    status: "answered",
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "multiple-outcomes",
    question: {
      nl: "Waarom staan hier meerdere uitkomsten?",
      en: "Why are there several outcomes?",
    },
    answer: {
      nl: "Dit testgeval laat zien dat uit dezelfde gegevens meer dan één uitkomst kan volgen — afhankelijk van de vraag die wordt gesteld en van welke gegevens beschikbaar zijn. Elk resultaat hier is een aparte verwachting uit de testset, geen reeks besluiten.",
      en: "This test case shows that the same facts can lead to more than one outcome — depending on the question asked and which facts are available. Each result here is a separate expectation from the test set, not a series of decisions.",
    },
    match: {
      nl: ["meerdere uitkomsten", "waarom meerdere", "twee uitkomsten", "verschillende uitkomsten"],
      en: ["multiple outcomes", "several outcomes", "two outcomes", "different outcomes"],
    },
    status: "answered",
    multiOnly: true,
    claimTypes: ["outcome"],
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "gezag-holder",
    question: { nl: "Waarom heeft een voogd gezag?", en: "Why does a guardian hold authority?" },
    answer: {
      nl: "In dit voorbeeld eindigt het gezag bij een voogd, omdat de ouders niet als gezaghebbend in de gegevens staan. Dat is de verwachting van dit testgeval — niet een uitspraak over een echt kind.",
      en: "In this example authority ends with a guardian, because the parents are not recorded as holding authority in the data. That is the expectation of this test case — not a ruling about a real child.",
    },
    match: {
      nl: ["waarom een voogd", "voogd gezag", "waarom geen ouders"],
      en: ["why a guardian", "why does a guardian hold authority", "guardian authority", "why not the parents"],
    },
    status: "answered",
    slugs: ["voogdij-derde"],
    claimTypes: ["outcome"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },

  /* --- Zorgtoeslag (second domain): curated answers for the fictional
   * advance-notice example. Same boundaries: no execution, no calculation,
   * no amount, no deadline for this case. --- */
  {
    id: "zt-why-change",
    question: {
      nl: "Waarom kan mijn toeslag later veranderen?",
      en: "Why can my allowance change later?",
    },
    answer: {
      nl: "Een voorschot gaat uit van de gegevens die op dat moment bekend zijn; de definitieve berekening na afloop van het jaar gebruikt de gegevens van het jaar zelf. Daardoor kan een voorschot later afwijken — bijvoorbeeld door gewijzigde of gecorrigeerde gegevens. Welke oorzaak in dit fictieve geval zou spelen, is hier niet vastgesteld; de algemene uitleg staat bij de officiële bron.",
      en: "An advance uses the data known at the time; the definitive calculation after the year uses that year's data. An advance can therefore differ later — for example because data changed or were corrected. Which cause would apply in this fictional case is not established here; the general explanation is in the official source.",
    },
    match: {
      nl: ["waarom kan mijn toeslag", "toeslag veranderen", "toeslag wijzigen", "later veranderen", "waarom verandert", "wijziging toeslag", "waarom wijzigt", "toeslag later", "wijzigt mijn toeslag"],
      en: ["why can my allowance", "allowance change", "allowance change later", "why does my allowance", "change later", "allowance differ"],
    },
    status: "answered",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.general.final"],
    sourceIds: ["src-final"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-income",
    question: { nl: "Wat staat er over mijn inkomen?", en: "What does it say about my income?" },
    answer: {
      nl: "De fictieve voorbeeldbrief noemt een geschat jaarinkomen van € 32.000 voor 2026. Dat is wat de brief stelt — geen gecontroleerde gegevens en geen bedrag dat wij berekenen. De bron staat bij het bewijs.",
      en: "The fictional notice states an estimated annual income of € 32,000 for 2026. That is what the notice states — not verified data and not an amount we calculate. The source is shown in the evidence.",
    },
    match: {
      nl: ["inkomen", "32.000", "jaarinkomen", "salaris", "verdien"],
      en: ["income", "32,000", "annual income", "salary", "earn"],
    },
    status: "answered",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.notice.income"],
    sourceIds: ["src-notice"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-correct-income",
    question: { nl: "Hoe kan ik mijn inkomen corrigeren?", en: "How can I correct my income?" },
    answer: {
      nl: "Geef een wijziging van uw inkomen door via Mijn toeslagen of de app Toeslagen (DigiD) — de directe stappen staan in de bronnen hieronder; dat kan tot u de definitieve berekening over het jaar hebt gekregen. In dit fictieve voorbeeld is er niets te corrigeren voor u: de € 32.000 is wat de voorbeeldbrief stelt, geen gecontroleerde gegevens van een echte persoon. Dit is algemene informatie, geen advies over uw situatie.",
      en: "Report an income change via Mijn toeslagen or the Toeslagen app (DigiD) — the direct steps are in the sources below; you can do this until you have received the final calculation for that year. In this fictional example there is nothing for you to correct: the € 32,000 is what the fictional notice states, not verified data about a real person. This is general guidance, not advice about your situation.",
    },
    match: {
      nl: ["inkomen corrigeren", "corrigeren", "gegevens controleren", "gegevens wijzigen", "inkomen controleren", "wijzigen"],
      en: ["correct my income", "correct income", "check my income", "change my income", "update my income", "correct"],
    },
    status: "partial",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.notice.income", "zt.income.change"],
    sourceIds: ["src-income-change", "src-notice"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-stage",
    question: { nl: "Is dit een definitief besluit?", en: "Is this a definitive decision?" },
    answer: {
      nl: "Dit voorbeeld toont een voorschotbeschikking: een besluit over een voorschot voor 2026 — geen definitieve berekening over het hele jaar, en geen echt besluit, want de brief, Sam en de bedragen zijn verzonnen. Na afloop van het jaar volgt de definitieve berekening; of en wat die in een echt geval oplevert, is hier niet vastgesteld.",
      en: "This example shows an advance decision: a decision about an advance for 2026 — not a definitive calculation for the whole year, and not a real decision, because the notice, Sam and the amounts are made up. The definitive calculation follows after the year; whether and what it would produce in a real case is not established here.",
    },
    match: {
      nl: ["voorschot", "definitief besluit", "is dit een besluit", "beschikking"],
      en: ["advance decision", "definitive decision", "is this a decision", "what kind of decision"],
    },
    status: "answered",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.notice.stage"],
    sourceIds: ["src-notice", "src-final"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-calculation",
    question: { nl: "Hoe wordt mijn toeslag berekend?", en: "How is my allowance calculated?" },
    answer: {
      nl: "Dat kunnen we hier niet doen. Het algoritmeregister beschrijft ‘Berekenen Zorgtoeslag’ in het algemeen; dit prototype voert dat productie-algoritme niet uit en berekent geen aanspraak of bedrag. Wat het register wél en niet zegt, staat bij het bewijs.",
      en: "We cannot do that here. The algorithm register describes ‘Berekenen Zorgtoeslag’ in general; this prototype does not run that production algorithm and calculates no entitlement or amount. What the register does and does not say is in the evidence.",
    },
    match: {
      nl: ["berekenen", "hoe wordt", "berekening", "hoeveel toeslag", "uitgerekend"],
      en: ["calculated", "how is", "calculation", "how much allowance", "computed"],
    },
    status: "cannot_answer",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.general.calculation", "zt.boundary.trace"],
    sourceIds: ["src-register", "src-trace"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-final",
    question: { nl: "Wanneer komt de definitieve berekening?", en: "When does the definitive calculation follow?" },
    answer: {
      nl: "De openbare uitleg van de Belastingdienst zegt: de definitieve berekening over 2026 volgt na 1 juli 2027. Wanneer u die krijgt, hangt af van uw situatie en kan later zijn — en wat die oplevert, staat niet vast in dit voorbeeld. Raadpleeg de officiële uitleg over wanneer u de definitieve berekening krijgt (bron hieronder). Een datum hier garanderen zou misleidend zijn.",
      en: "The Tax Administration's public explanation says: the final calculation for 2026 follows after 1 July 2027. When you receive it depends on your situation and may be later — and what it produces is not fixed in this example. Consult the official explanation of when you receive the final calculation (source below). Guaranteeing a date here would be misleading.",
    },
    match: {
      nl: ["wanneer definitieve berekening", "definitieve berekening", "wanneer komt de", "termijn", "eindafrekening"],
      en: ["when definitive", "definitive calculation", "when is the final", "deadline", "final calculation"],
    },
    status: "partial",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.general.timing"],
    sourceIds: ["src-final", "src-timing"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-rights",
    question: { nl: "Kan ik bezwaar maken?", en: "Can I object?" },
    answer: {
      nl: "Het handboek Toeslagen beschrijft bezwaar en beroep als algemene routes. Of en wanneer die in dit fictieve geval zouden gelden, is hier niet vastgesteld — en dit is geen juridisch advies. Zie hulp voor echte routes.",
      en: "The Toeslagen handbook describes objection and appeal as general routes. Whether and when they would apply in this fictional case is not established here — and this is not legal advice. See help for real routes.",
    },
    match: {
      nl: ["bezwaar", "beroep", "tegenspreken", "in beroep"],
      en: ["object", "appeal", "objection", "dispute"],
    },
    status: "partial",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.action.rights"],
    sourceIds: ["src-handboek"],
    suggest: true,
    actions: [{ kind: "help" }],
  },
  {
    id: "zt-fictional",
    question: { nl: "Is dit een echt besluit?", en: "Is this a real decision?" },
    answer: {
      nl: "Nee. De brief, ‘Sam’ en de bedragen zijn verzonnen voor deze demo. Er is geen echt dossier van Dienst Toeslagen geraadpleegd en geen echt besluit genomen.",
      en: "No. The notice, ‘Sam’ and the amounts are made up for this demo. No real Dienst Toeslagen case was accessed and no real decision was taken.",
    },
    match: {
      nl: ["echt besluit", "is dit echt", "fictief", "nep", "verzonnen"],
      en: ["real decision", "is this real", "fictional", "fake", "made up"],
    },
    status: "answered",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.boundary.trace"],
    sourceIds: ["src-notice"],
    suggest: false,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "zt-no-execution",
    question: { nl: "Is het algoritme hier uitgevoerd?", en: "Was the algorithm executed here?" },
    answer: {
      nl: "Nee. ‘Berekenen Zorgtoeslag’ is in deze demo niet uitgevoerd: er draait geen productie-algoritme en er is geen uitvoeringsspoor. De registervermelding is metadata, geen bewijs van een uitvoering.",
      en: "No. ‘Berekenen Zorgtoeslag’ was not executed in this demo: no production algorithm runs and there is no execution trace. The register entry is metadata, not evidence of an execution.",
    },
    match: {
      nl: ["algoritme uitgevoerd", "uitgevoerd", "draait het algoritme", "uitvoering"],
      en: ["algorithm executed", "was the algorithm", "executed here", "algorithm run"],
    },
    status: "answered",
    domains: ["gezag", "zorgtoeslag"],
    slugs: ["zorgtoeslag-voorschot-2026"],
    claimIds: ["zt.boundary.trace", "zt.general.calculation"],
    sourceIds: ["src-register", "src-trace"],
    suggest: true,
    actions: [{ kind: "open_evidence" }],
  },
  /* --- router fallbacks (hidden from suggestions) --- */
  {
    id: "privacy",
    domains: ["gezag", "zorgtoeslag"],
    question: { nl: "Privacy: geen persoonsgegevens.", en: "Privacy: no personal data." },
    answer: {
      nl: "Stop — vul hier geen persoonlijke gegevens in, zoals een burgerservicenummer (BSN), adres, telefoonnummer of IBAN. Deze invoer wordt niet doorgestuurd, maar deel persoonsgegevens alleen met een organisatie die u vertrouwt en via een veilig kanaal. Uw invoer in deze demo blijft in deze browser.",
      en: "Stop — do not enter personal data here, such as a citizen service number (BSN), address, phone number or IBAN. This input is not forwarded, but only share personal data with an organisation you trust and through a safe channel. Your input in this demo stays in this browser.",
    },
    match: {
      nl: ["bsn", "burgerservicenummer", "mijn adres", "mijn geboortedatum"],
      en: ["citizen service number", "my address", "my date of birth"],
    },
    status: "answered",
    chip: "privacy",
    hidden: true,
    actions: [{ kind: "help" }],
  },
  {
    id: "clarification",
    domains: ["gezag", "zorgtoeslag"],
    question: { nl: "Meer specifieke vraag.", en: "A more specific question." },
    answer: {
      nl: "Dat weet ik niet zeker. Kies een van de voorgestelde vragen, of vraag anders — bijvoorbeeld over de uitkomst, de gegevens, de regel, of de volgende stap. Gaat het niet goed met u? Bel 113 of 0800-0113 (gratis, dag en nacht).",
      en: "I am not sure about that. Pick one of the suggested questions, or ask differently — for example about the outcome, the facts, the rule, or the next step. If you are not doing well, call 113 or 0800-0113 (free, day and night; Dutch suicide prevention line).",
    },
    match: { nl: [], en: [] },
    status: "clarification",
    chip: "none",
    hidden: true,
    actions: [{ kind: "open_evidence" }],
  },
  {
    id: "no-match",
    domains: ["gezag", "zorgtoeslag"],
    question: { nl: "Geen passend antwoord.", en: "No matching answer." },
    answer: {
      nl: "Daarvoor heb ik in dit bewijspakket geen gecontroleerd antwoord. Ik kan niet zeggen wat in uw situatie geldt. Bekijk de bronnen, stel een meer specifieke vraag, of bereid een vraag voor aan een mens. Gaat het niet goed met u? Bel 113 of 0800-0113 (gratis, dag en nacht).",
      en: "For that I have no curated answer in this evidence package. I cannot say what applies in your situation. Look at the sources, ask a more specific question, or prepare a question for a person. If you are not doing well, call 113 or 0800-0113 (free, day and night; Dutch suicide prevention line).",
    },
    match: { nl: [], en: [] },
    status: "cannot_answer",
    chip: "none",
    hidden: true,
    actions: [{ kind: "help" }, { kind: "open_evidence" }],
  },
];

/* ------------------------------------------------------------------ */
/* Applicability, resolution, rendering                                */
/* ------------------------------------------------------------------ */

export function applicable(card: AnswerCard, pkg: EvidencePackage): boolean {
  // Default isolation: a card without an explicit `domains` list only answers
  // for the Gezag example, so Gezag copy can never leak into another domain.
  if (!(card.domains ?? ["gezag"]).includes(pkg.domain)) return false;
  if (card.slugs && !card.slugs.includes(pkg.slug)) return false;
  if (card.outcomeTypes) {
    const types = pkg.outcomes.map((o) => o.type);
    if (!card.outcomeTypes.some((t) => types.includes(t))) return false;
  }
  if (card.multiOnly && pkg.outcomes.length < 2) return false;
  return true;
}

/** Suggested question cards for a package, in curated order (capped for the UI). */
export function suggestFor(pkg: EvidencePackage): AnswerCard[] {
  return CARDS.filter((c) => c.suggest && !c.hidden && applicable(c, pkg)).slice(0, 7);
}

export function cardById(id: string): AnswerCard | undefined {
  return CARDS.find((c) => c.id === id);
}

/**
 * Map a card's declared claim types / source ids onto the concrete ids of
 * `pkg`. Ids that do not exist in the package are dropped (never invented).
 */
export function resolveEvidence(card: AnswerCard, pkg: EvidencePackage): ResolvedEvidence {
  // Relevance first: explicit claim ids are the card's authored, relevant
  // citations. Type-wide matching stays as the legacy path for cards that
  // only declare claimTypes (the original Gezag deck).
  const claimIds = card.claimIds
    ? card.claimIds.filter((id) => pkg.claims.some((c) => c.id === id))
    : (card.claimTypes ?? []).flatMap((type) => pkg.claims.filter((c) => c.type === type).map((c) => c.id));
  const sourceIds = (card.sourceIds ?? []).filter((s) => pkg.sources.some((x) => x.id === s));
  return { claimIds: [...new Set(claimIds)], sourceIds };
}

/** Fill the small template vocabulary used by answer bodies. */
export function fillAnswer(card: AnswerCard, pkg: EvidencePackage, lang: Lang): string {
  const terms = pkg.outcomes.map((o) => o.term[lang]).join(" / ");
  const first = pkg.rules[0];
  const rule = first ? (lang === "nl" ? first.textNl : first.glossEn) : "—";
  return card.answer[lang]
    .replaceAll("{term}", terms || "—")
    .replaceAll("{facts}", String(pkg.facts.length))
    .replaceAll("{unknowns}", String(pkg.unknowns.length))
    .replaceAll("{rule}", rule);
}

/** Case-insensitive regex fragment: each letter becomes a [xX] class. */
function CI(words: string): string {
  return words.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
}

const MONTH =
  "jan(?:uari)?|feb(?:ruari)?|mrt|maart|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|aug(?:ustus)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?|january|february|march|april|june|july|august|september|october|november|december";

/*
 * Privacy guard: true when a question contains obvious personal data. This is
 * a deliberate over-approximation (a refusal is cheap, a leaked BSN is not),
 * tuned to avoid common non-identifiers: years ("2026"), short amounts
 * ("€ 32.000"), durations ("18 jaar", "6 weken") and article numbers
 * ("artikel 3:46").
 */
const IDENTIFIER_PATTERNS: RegExp[] = [
  // email address
  /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i,
  // Dutch IBAN, spaces allowed between groups
  /(?<![A-Z0-9])NL\d{2}\s?[A-Z]{4}(?:\s?\d){10}(?!\d)/i,
  // Dutch phone number: 06-xxxxxxxx, 0xx-xxxxxxx, +31 / 0031 prefixes
  /(?<!\d)(?:\+31|0031|0)(?:[\s.-]?\d){8,9}(?!\d)/,
  // house number, then postcode (street + number + postcode)
  /(?<!\d)\d{1,5}[a-zA-Z]?,?\s+[1-9]\d{3}\s?[A-Z]{2}(?![A-Za-z])/,
  // 7 or more digits in one run (BSN, phone, account numbers)
  /(?<!\d)\d{7,}(?!\d)/,
  // street name ending in a Dutch street suffix, then a house number (+ optional place)
  /\b[a-z]{2,}(?:straat|laan|weg|plein|singel|gracht|kade|dijk|hof|park|steeg|pad|dreef|ring|baan|veld|markt)\s+\d{1,5}[a-z]?(?!\d)/i,
  // street name ending in an English street suffix, number first: "12 High Street" (any case)
  new RegExp(
    `(?<![\\d.,])\\d{1,5}[a-zA-Z]?,?\\s+[a-zA-Z]+(?:\\s+[a-zA-Z]+)?\\s+(?:${CI("street|road|avenue|lane|drive|way|close|square")})(?![a-zA-Z])`,
  ),
  // date of birth: birth context word, then a date (dd-mm-yyyy, dd/mm/yyyy, yyyy-mm-dd, "12 maart 1985", "March 12 1985")
  new RegExp(
    `\\b(?:geboren|geboortedatum|geboortedag|geb|born|dob|date of birth)\\b[^\\d\\n]{0,20}?(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{1,2}\\s+(?:${MONTH})\\s+\\d{4}|(?:${MONTH})\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})(?!\\d)`,
    "i",
  ),
];

/**
 * Postcode (case-insensitive: "2511cv 12", "2511 CV 12") followed by a number.
 * Two-letter Dutch function words are excluded, so "in 2026 en 3 weken" is not
 * read as a postcode.
 */
const POSTCODE_THEN_NUMBER = /(?<!\d)[1-9]\d{3}\s?([A-Za-z]{2})(?![A-Za-z])\s*\d{1,5}(?!\d)/g;
/** A postcode named as such ("postcode 2511 CV", "postcode is 2511cv") is personal data on its own. */
const POSTCODE_LABELLED = /\bpostcode\b\s*(?:is|:)?\s*[1-9]\d{3}\s?[A-Za-z]{2}(?![A-Za-z])/i;
/** Postcode and house number given in separate clauses ("postcode is … en mijn huisnummer is 12"). */
const POSTCODE_AND_HOUSE_NUMBER = /\bpostcode\b[^\n]{0,40}?\bhuisnummer\b[^\d\n]{0,10}\d/i;
const NOT_POSTCODE_LETTERS = new Set(["en", "of", "na", "in", "op", "de", "te", "om", "is", "er", "ik", "je", "ze", "me", "we", "al"]);
/**
 * A bare postcode is personal data too (it narrows to a handful of addresses).
 * Written together in any case ("2613ZG", "2613zg"), or spaced with capitals
 * ("2613 ZG"). A spaced lowercase pair ("2026 en") is usually a year and a word,
 * so it is not flagged unless named as a postcode (POSTCODE_LABELLED).
 */
const POSTCODE_COMPACT = /(?<![\dA-Za-z])[1-9]\d{3}([A-Za-z]{2})(?![A-Za-z\d])/g;
const POSTCODE_SPACED_CAPS = /(?<![\dA-Za-z])[1-9]\d{3} ([A-Z]{2})(?![A-Za-z\d])/g;

/** Digit groups separated by single spaces or dots, e.g. "123 456 789". */
const GROUPED_DIGITS = /(?<![\d.,])(?<!(?:€|euro|eur)\s?)\d{1,4}(?:[ .]\d{1,4}){2,}(?!\d)(?!\s?(?:euro|eur)\b)/gi;

export function looksLikeIdentifier(text: string): boolean {
  if (IDENTIFIER_PATTERNS.some((re) => re.test(text))) return true;
  if (POSTCODE_LABELLED.test(text) || POSTCODE_AND_HOUSE_NUMBER.test(text)) return true;
  for (const re of [POSTCODE_THEN_NUMBER, POSTCODE_COMPACT, POSTCODE_SPACED_CAPS]) {
    for (const match of text.matchAll(re)) {
      if (!NOT_POSTCODE_LETTERS.has(match[1].toLowerCase())) return true;
    }
  }
  // Grouped digits count only when they add up to a BSN-sized run; amounts
  // written with a euro sign ("€ 1.250.000", "1.250.000 euro") are excluded.
  for (const match of text.matchAll(GROUPED_DIGITS)) {
    if (match[0].replace(/\D/g, "").length >= 7) return true;
  }
  return false;
}
