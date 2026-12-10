/**
 * Zorgtoeslag (healthcare allowance) example — second domain.
 *
 * The package below is AUTHORED in this repository from the build brief
 * (Zorgtoeslag-implementation-build-brief-329734a.md). It is deliberately
 * built outside the Gezag fixture pipeline so that nothing from the RvIG /
 * BRP example can leak into it (and vice versa).
 *
 * Evidence boundaries (mandatory, from the brief):
 *  - We never execute Dienst Toeslagen' production algorithm ("Berekenen
 *    Zorgtoeslag"); the register link is metadata only.
 *  - We never calculate entitlement or an allowance amount; the fictional
 *    notice's € 32.000 is STATED content, not a calculated outcome.
 *  - We never access, request or submit a real case or personal data.
 *  - The register entry describes the algorithm in general; it is not a
 *    case trace. Public sources describe general information, not Sam's
 *    rules or outcome.
 *  - No local engine reproduces the calculation: the model of this domain
 *    is deliberately `registered_not_executed`.
 *
 * All copy exists in NL and EN, including the mandatory fictional notice.
 */

import {
  SCHEMA_ID,
  SCHEMA_VERSION,
  type Capability,
  type Claim,
  type Domain,
  type EvidenceBasis,
  type EvidencePackage,
  type Fact,
  type L10n,
  type ReviewStatus,
  type Source,
} from "../../types";
import type { LibraryEntry } from "../../build";
import { reasonSentence } from "../../reason";
import registerSnapshot from "@/data/generated/register-snapshot-zorgtoeslag.json";

export const ZORG_SLUG = "zorgtoeslag-voorschot-2026";
const ZORG_DOMAIN: Domain = "zorgtoeslag";

const L = (nl: string, en: string): L10n => ({ nl, en });

/* ---- sources ---- */

const SOURCES: Source[] = [
  {
    id: "src-notice",
    kind: "fictional_decision",
    title: L(
      "Voorbeeldbrief voorschot zorgtoeslag 2026 (fictief)",
      "Fictional example notice: healthcare allowance advance 2026",
    ),
    note: L(
      "Fictieve, in dit prototype geschreven brief voor ‘Sam’. Geen echt document, geen echte burger, geen echt dossier. Deze bron is het bewijs voor wat ‘in de brief staat’.",
      "Fictional notice written in this prototype for ‘Sam’. Not a real document, not a real citizen, not a real case. This source evidences only what the notice states.",
    ),
    version: "geschreven voor dit prototype (build brief 329734a)",
    accessClass: "local_generated",
  },
  {
    id: "src-register",
    kind: "public_register_metadata",
    title: L("Algoritmeregister: ‘Berekenen Zorgtoeslag’", "Algorithm register: ‘Berekenen Zorgtoeslag’"),
    note: L(
      `Openbare registerbeschrijving van het algoritme in het algemeen: doel, gegevens, grondslag. Dit is géén dossierspoor van een besluit en zegt niets over Sam. Het register-record is opgehaald van ${registerSnapshot.source} op ${registerSnapshot.retrieved} en ongewijzigd opgeslagen (sha256 van het record ${registerSnapshot.sha256}).`,
      `Public register description of the algorithm in general: purpose, data, legal basis. This is not a case trace of any decision and says nothing about Sam. The register record was fetched from ${registerSnapshot.source} on ${registerSnapshot.retrieved} and stored unmodified (record sha256 ${registerSnapshot.sha256}).`,
    ),
    url: "https://algoritmes.overheid.nl/nl/algoritme/39548375",
    version: `momentopname / snapshot ${registerSnapshot.retrieved}`,
    accessClass: "public",
  },
  {
    id: "src-final",
    kind: "public_guidance",
    title: L(
      "Belastingdienst: definitieve berekening zorgtoeslag (uitleg)",
      "Tax Administration: definitive healthcare allowance calculation (explanation)",
    ),
    note: L(
      "Openbare uitleg van de Belastingdienst over de definitieve berekening. Bestemming gecontroleerd door de onafhankelijke review; in deze omgeving niet opnieuw opgehaald. Algemene informatie — geen uitkomst, regel of berekening voor Sam.",
      "Public explanation by the Tax Administration about the definitive calculation. Destination checked by the independent review; not re-fetched in this environment. General information — not an outcome, rule or calculation for Sam.",
    ),
    url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/toeslagen/hoe_werken_toeslagen/uitbetaling_toeslagen/berekening/definitieve-berekening/wat-is-een-definitieve-berekening",
    accessClass: "public",
  },
  {
    id: "src-handboek",
    kind: "public_guidance",
    title: L("Handboek Toeslagen: bezwaar maken", "Handbook Toeslagen: lodging an objection"),
    note: L(
      "Openbaar handboek over bezwaar bij toeslagen. Bestemming gecontroleerd door de onafhankelijke review; in deze omgeving niet opnieuw opgehaald. Algemene procedure-informatie; niet beoordeeld of die routes in dit fictieve geval zouden gelden.",
      "Public handbook on lodging an objection for allowances. Destination checked by the independent review; not re-fetched in this environment. General procedural information; not assessed whether those routes would apply in this fictional case.",
    ),
    url: "https://handboek.toeslagen.nl/htsn/24-bezwaar-bezwaar/",
    accessClass: "public",
  },
  {
    id: "src-infoblad",
    kind: "public_guidance",
    title: L("Informatieblad Zorgtoeslag 2026", "Healthcare allowance 2026 information sheet"),
    note: L(
      "Openbaar informatieblad Zorgtoeslag 2026 (PDF). Bestemming gecontroleerd door de onafhankelijke review; het PDF is in deze omgeving niet opgehaald. Algemene informatie — geen regels voor Sam en geen berekening.",
      "Public healthcare-allowance 2026 information sheet (PDF). Destination checked by the independent review; the PDF was not fetched in this environment. General information — not rules for Sam and not a calculation.",
    ),
    url: "https://download.belastingdienst.nl/toeslagen/docs/informatieblad_zorgtoeslag_tg7211z61pl.pdf",
    accessClass: "public",
  },
  {
    id: "src-catalog",
    kind: "public_register_metadata",
    title: L("Gegevens bij Besluiten (catalogus)", "Data by Decisions (catalogue)"),
    note: L(
      "Openbare pagina in het registersysteem Gegevens bij Besluiten (besluit 61720422). Bestemming gecontroleerd door de onafhankelijke review; in deze omgeving niet opnieuw opgehaald. Geen bron voor Sam's gegevens of uitkomst.",
      "Public page in the Gegevens bij Besluiten register system (decision 61720422). Destination checked by the independent review; not re-fetched in this environment. Not a source for Sam's data or outcome.",
    ),
    url: "https://gegevensbijbesluiten.overheid.nl/besluit/61720422",
    accessClass: "public",
  },
  {
    id: "src-trace",
    kind: "unavailable",
    title: L(
      "Uitvoeringsspoor van Dienst Toeslagen",
      "Dienst Toeslagen execution trace",
    ),
    note: L(
      "Bestaat niet in dit prototype. Er is geen productie-algoritme uitgevoerd, geen dossier opgevraagd en niets nagebootst dat op een echt spoor zou lijken.",
      "Does not exist in this prototype. No production algorithm was executed, no case was requested and nothing was simulated that could pass for a real trace.",
    ),
    accessClass: "none",
  },
  {
    id: "src-timing",
    kind: "public_guidance",
    title: L(
      "Wanneer krijg ik de definitieve berekening van mijn toeslag?",
      "When do I receive the final calculation of my allowance?",
    ),
    note: L(
      "Officiële uitleg over het moment van de definitieve berekening. Inhoud gecontroleerd via webzoekopdracht naar de officiële pagina (7 december 2026): voor 2026 na 1 juli 2027, en de feitelijke datum hangt af van de situatie en kan later zijn. Direct ophalen vanuit deze omgeving is niet mogelijk. Algemene informatie — geen datum voor Sam.",
      "Official explanation of when the final calculation arrives. Content checked via a web search of the official page (7 December 2026): after 1 July 2027 for 2026, and the actual date depends on the situation and may be later. Direct fetching is not possible from this environment. General information — not a date for Sam.",
    ),
    url: "https://www.belastingdienst.nl/wps/wcm/connect/nl/toeslagen/content/wanneer-krijg-ik-de-definitieve-berekening-van-mijn-toeslag",
    accessClass: "public",
  },
  {
    id: "src-income-change",
    kind: "public_guidance",
    title: L(
      "Ik wil een wijziging doorgeven voor mijn toeslag",
      "I want to report a change for my allowance",
    ),
    note: L(
      "Officiële instructie van Dienst Toeslagen: geef wijzigingen — ook in uw inkomen — door met Mijn toeslagen of de app Toeslagen (DigiD), tot u de definitieve berekening over het jaar hebt gekregen. Inhoud gecontroleerd via webzoekopdracht (7 december 2026); direct ophalen vanuit deze omgeving niet mogelijk. Algemene instructie — geen advies voor dit fictieve voorbeeld.",
      "Official Dienst Toeslagen instruction: report changes — including your income — via Mijn toeslagen or the Toeslagen app (DigiD), until you have received the final calculation for that year. Content checked via a web search (7 December 2026); direct fetching is not possible from this environment. General instruction — not advice for this fictional example.",
    ),
    url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/toeslagen/wijzigingen_doorgeven/ik_wil_een_wijziging_doorgeven/ik-wil-een-wijziging-doorgeven",
    accessClass: "public",
  },
  {
    id: "src-income-folder",
    kind: "public_guidance",
    title: L(
      "Check of uw inkomen nog klopt (folder, maart 2024)",
      "Check whether your income is still correct (folder, March 2024)",
    ),
    note: L(
      "Officiële folder van Dienst Toeslagen met de stappen om uw geschatte inkomen te controleren en te wijzigen (Mijn toeslagen / app). Inhoud gecontroleerd via webzoekopdracht (7 december 2026); de PDF is in deze omgeving niet opgehaald. Algemene informatie — geen berekening en geen gegevens van Sam.",
      "Official Dienst Toeslagen folder with the steps to check and change your estimated income (Mijn toeslagen / app). Content checked via a web search (7 December 2026); the PDF was not fetched in this environment. General information — no calculation and no data about Sam.",
    ),
    url: "https://download.belastingdienst.nl/knw/assets/bestanden/Folder_DT_inkomensaanpassing_2024.pdf",
    accessClass: "public",
  },
];

/* ---- facts (stated in the fictional notice; never verified) ---- */

const FACTS: Fact[] = [
  {
    id: "zt.fact.income",
    textNl: "In de voorbeeldbrief staat een geschat jaarinkomen van € 32.000 voor 2026.",
    textEn: "The fictional notice states an estimated annual income of € 32,000 for 2026.",
    translated: true,
    sourceStep: "staat een geschat jaarinkomen van € 32.000 voor 2026",
    person: "Sam (fictief)",
    status: "stated_in_fictional_notice",
    verified: false,
    causalRole: "not_established",
    sourceId: "src-notice",
  },
  {
    id: "zt.fact.stage",
    textNl: "De brief noemt een voorschot voor 2026; er is nog geen definitieve berekening.",
    textEn: "The notice mentions an advance for 2026; there is no definitive calculation yet.",
    translated: true,
    sourceStep: "noemt een voorschot voor 2026",
    person: "Sam (fictief)",
    status: "stated_in_fictional_notice",
    verified: false,
    causalRole: "not_established",
    sourceId: "src-notice",
  },
];

/* ---- claims (claim IDs are stable anchors for the companion) ---- */

function claim(
  id: string,
  type: Claim["type"],
  text: L10n,
  basis: EvidenceBasis,
  links: Claim["links"],
  reviewStatus: ReviewStatus = "not_reviewed",
): Claim {
  return { id, type, text, basis, reviewStatus, reviewer: null, links, missing: [], limitations: [] };
}

const CLAIMS: Claim[] = [
  claim(
    "zt.notice.income",
    "facts",
    L(
      "De fictieve brief noemt een geschat jaarinkomen van € 32.000 voor 2026. Dit is wat de brief stelt — geen gecontroleerde gegevens en geen berekend bedrag.",
      "The fictional notice states an estimated annual income of € 32,000 for 2026. This is what the notice states — not verified data and not a calculated amount.",
    ),
    "fictional_example",
    [{ type: "documents", to: "src-notice" }],
  ),
  claim(
    "zt.notice.stage",
    "facts",
    L(
      "De brief beschrijft een voorschot voor 2026. Dit is geen definitieve berekening: een eventuele definitieve berekening komt later en wordt hier niet uitgevoerd.",
      "The notice describes an advance for 2026. This is not a definitive calculation: any definitive calculation comes later and is not performed here.",
    ),
    "fictional_example",
    [{ type: "documents", to: "src-notice" }],
  ),
  claim(
    "zt.general.calculation",
    "register",
    L(
      "Volgens het openbare algoritmeregister beschrijft ‘Berekenen Zorgtoeslag’ de berekening van de zorgtoeslag in het algemeen. Dat is algemene registermetadata — geen uitvoering hier en geen spoor van een besluit.",
      "According to the public algorithm register, ‘Berekenen Zorgtoeslag’ describes the healthcare allowance calculation in general. That is general register metadata — not an execution here and not a trace of any decision.",
    ),
    "public_statement",
    [{ type: "documents", to: "src-register" }],
  ),
  claim(
    "zt.general.final",
    "public_guidance",
    L(
      "De Belastingdienst beschrijft openbaar dat na het jaar een definitieve berekening volgt. Dit is algemene informatie — geen uitkomst, geen regel en geen bedrag voor Sam.",
      "The Tax Administration publicly explains that a definitive calculation follows after the year. This is general information — not an outcome, rule or amount for Sam.",
    ),
    "public_statement",
    [{ type: "documents", to: "src-final" }],
  ),
  claim(
    "zt.boundary.trace",
    "boundary",
    L(
      "Hier is geen uitvoeringsspoor van Dienst Toeslagen: deze demo heeft het productie-algoritme ‘Berekenen Zorgtoeslag’ niet uitgevoerd, heeft geen dossier benaderd en berekent geen bedrag.",
      "There is no Dienst Toeslagen execution trace here: this demo did not run the ‘Berekenen Zorgtoeslag’ production algorithm, did not access any case and calculates no amount.",
    ),
    "boundary",
    [{ type: "unknown", to: "src-trace" }],
  ),
  claim(
    "zt.action.rights",
    "public_guidance",
    L(
      "Het handboek Toeslagen beschrijft bezwaar en beroep als algemene routes. Of die routes in dit fictieve geval zouden gelden en met welke termijn, is hier niet vastgesteld.",
      "The Toeslagen handbook describes objection and appeal as general routes. Whether those routes would apply in this fictional case, and with what deadline, is not established here.",
    ),
    "public_statement",
    [{ type: "documents", to: "src-handboek" }],
  ),
  claim(
    "zt.general.timing",
    "public_guidance",
    L(
      "De definitieve berekening over 2026 volgt na 1 juli 2027; wanneer u die krijgt, hangt af van uw situatie en kan later zijn.",
      "The final calculation for 2026 follows after 1 July 2027; when you receive it depends on your situation and may be later.",
    ),
    "public_statement",
    [
      { type: "documents", to: "src-final" },
      { type: "documents", to: "src-timing" },
    ],
  ),
  claim(
    "zt.income.change",
    "public_guidance",
    L(
      "Wijzigingen in uw gegevens — ook uw geschatte inkomen — geeft u door via Mijn toeslagen of de app Toeslagen, tot u de definitieve berekening over het jaar hebt gekregen.",
      "Changes to your data — including your estimated income — are reported via Mijn toeslagen or the Toeslagen app, until you have received the final calculation for that year.",
    ),
    "public_statement",
    // the folder (March 2024) is demoted: it stays in the package evidence
    // but the current instruction page carries this claim
    [{ type: "documents", to: "src-income-change" }],
  ),
];

/* ---- static library entry (discoverability) ---- */

export const ZORG_PACKAGE: LibraryEntry = {
  id: "zorgtoeslag-voorschot-2026",
  slug: ZORG_SLUG,
  feature: "zorgtoeslag-voorschot",
  title: "Zorgtoeslag: voorschot 2026 (fictief voorbeeld)",
  tags: [],
  domain: ZORG_DOMAIN,
  outcomeTypes: [],
  outcomeCount: 0,
  curated: true,
};

const CAPABILITIES: Capability[] = [
  {
    id: "capability-trace",
    name: L("Uitvoeringsspoor van Dienst Toeslagen", "Dienst Toeslagen execution trace"),
    status: "unavailable",
    detail: L(
      "Niet aanwezig: geen productie-algoritme uitgevoerd, geen dossier benaderd. Er wordt niets nagebootst.",
      "Not present: no production algorithm executed, no case accessed. Nothing is simulated.",
    ),
  },
  {
    id: "capability-owner-check",
    name: L(
      "Eigenaar: veld-aanwezigheidscheck in het register",
      "Owner: register field-presence check",
    ),
    // Same status the Gezag package uses for its owner check (registration-check):
    // the check really runs locally on the stored public snapshot. It reports
    // field presence only — not a quality judgement of the algorithm.
    status: "actual_local_execution",
    detail: L(
      `Draait echt, lokaal, op de opgeslagen registratie-momentopname van dit algoritme (opgehaald op ${registerSnapshot.retrieved}): elf veld-aanwezigheidschecks op het register-record. Dit meet alleen of velden zijn ingevuld, geen kwaliteit van het algoritme.`,
      `Really runs, locally, on the stored public register snapshot of this algorithm (retrieved on ${registerSnapshot.retrieved}): eleven field-presence checks on the register record. This measures only whether fields are filled in, not the quality of the algorithm.`,
    ),
  },
  {
    id: "capability-gap-draft",
    name: L(
      "Eigenaar: lokale terugkoppeling op pakketlacunes (concept)",
      "Owner: local package-gap feedback draft",
    ),
    status: "implemented",
    detail: L(
      "Lokaal, niet-verzonden concept dat alleen beschrijft wat in dit pakket niet is geleverd. Geen registercontrole, geen audit en geen goedkeuring door een eigenaar.",
      "Local, unsent draft that only describes what this package does not supply. No register check, no audit and no approval by any owner.",
    ),
  },
];

/** Build the Zorgtoeslag evidence package (pure, deterministic, no I/O). */
export function buildZorgPackage(): EvidencePackage {
  return {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    domain: ZORG_DOMAIN,
    packageId: `bl-${ZORG_SLUG}-v1`,
    slug: ZORG_SLUG,
    scenarioId: ZORG_SLUG,
    curated: true,
    simulation: {
      label: L(
        "Demonstratie met fictieve gegevens — geen echt besluit en geen berekening",
        "Demonstration with fictional data — not a real decision and not a calculation",
      ),
      decisionStatus: "fictional_example_no_real_decision",
    },
    algorithmRole: {
      mode: "registered_not_executed",
      executed: false,
      statement: L(
        "Het algoritmeregister beschrijft dat ‘Berekenen Zorgtoeslag’ de berekening uitvoert. In deze demo is dat algoritme niet uitgevoerd: er draait geen productie-algoritme van Dienst Toeslagen en er is geen uitvoeringsspoor.",
        "The algorithm register states that ‘Berekenen Zorgtoeslag’ performs the calculation. In this demo that algorithm was not executed: no Dienst Toeslagen production algorithm runs and there is no execution trace.",
      ),
      registerLinkJustifiedFor: [
        L("het doel van het algoritme", "the purpose of the algorithm"),
        L("de gebruikte gegevens en de wettelijke grondslag", "the data used and the legal basis"),
        L("de beschreven menselijke tussenkomst", "the described human intervention"),
        L("de plek van de openbare registratie", "the location of the public registration"),
      ],
      registerLinkNotJustifiedFor: [
        L("dat de berekening hier echt is uitgevoerd", "that the calculation was actually executed here"),
        L("welk bedrag voor Sam zou gelden", "which amount would apply to Sam"),
        L("dat deze demo een echt dossier van Dienst Toeslagen heeft benaderd", "that this demo accessed a real Dienst Toeslagen case"),
        L("een spoor van stappen in een individuele beslissing", "a trace of steps in an individual decision"),
      ],
    },
    decision: {
      // The scenario contains an illustrative ADVANCE decision (a
      // voorschotbeschikking). `applies` says the scenario represents a
      // decision; `simulation.decisionStatus` and the limitations state that
      // no real decision was ever issued. An advance is a decision — it is
      // simply not the later definitive calculation of the whole year.
      applies: true,
      id: ZORG_SLUG,
      title: L(
        "Voorschotbeschikking zorgtoeslag 2026 (fictief voorbeeld)",
        "Healthcare allowance advance decision 2026 (fictional example)",
      ),
      reasonNotApplicable: null,
    },
    headline: L(
      "Zorgtoeslag: voorschot 2026 (fictief voorbeeld)",
      "Healthcare allowance: advance 2026 (fictional example)",
    ),
    summary: L(
      "Uw zorgtoeslag-voorschot voor 2026: dit voorbeeld toont hoe een brief, algemene regels en een eventuele definitieve berekening samenhangen. Er is geen bedrag berekend.",
      "Your healthcare allowance advance for 2026: this example shows how a notice, general rules and a possible definitive calculation relate. No amount has been calculated.",
    ),
    // Generic template (src/lib/evidence/reason.ts): the stated data and what the
    // example expects — with the decisive data item and the amount explicitly not
    // established. No rule is quoted: this package has no public rule text (rules: []).
    reasonSentence: reasonSentence({
      ruleNl: null,
      facts: FACTS.map((f) => ({ nl: f.textNl, en: f.textEn })),
      outcome: { nl: "een voorschot; de definitieve berekening volgt later", en: "an advance; the final calculation follows later" },
      actor: { nl: "Dienst Toeslagen", en: "the Tax Administration" },
    }),
    outcomes: [],
    facts: FACTS,
    rules: [],
    sources: SOURCES,
    claims: CLAIMS,
    tensions: [],
    unknowns: [
      L(
        "De definitieve uitkomst van dit fictieve geval: die zou pas na het jaar volgen en wordt hier niet berekend.",
        "The definitive outcome of this fictional case: that would only follow after the year and is not calculated here.",
      ),
      L(
        "Of de bedragen in de brief in een echt proces zouden worden gecontroleerd of gecorrigeerd.",
        "Whether the amounts in the notice would be checked or corrected in a real process.",
      ),
      L(
        "Welke regels en parameters Dienst Toeslagen daadwerkelijk op Sam zou toepassen.",
        "Which rules and parameters Dienst Toeslagen would actually apply to Sam.",
      ),
      L(
        "Termijnen voor dit fictieve geval: niet berekend. Raadpleeg de officiële bronnen voor echte termijnen.",
        "Deadlines for this fictional case: not computed. Consult the official sources for real deadlines.",
      ),
    ],
    limitations: [
      L(
        "De brief, ‘Sam’ en de procedure zijn fictief: de brief representeert een voorschotbeschikking ín het voorbeeld. Er is geen echt document, geen echte burger, geen echt dossier benaderd en geen echt besluit genomen.",
        "The notice, ‘Sam’ and the procedure are fictional: the notice represents an advance decision WITHIN the example. No real document, no real citizen, no real case was accessed and no real decision was issued.",
      ),
      L(
        "Het productie-algoritme ‘Berekenen Zorgtoeslag’ is niet uitgevoerd. Er is geen aanspraak berekend en geen bedrag vastgesteld.",
        "The ‘Berekenen Zorgtoeslag’ production algorithm was not executed. No entitlement was calculated and no amount determined.",
      ),
      L(
        "De registervermelding is algemene metadata, geen dossierspoor van een besluit en geen bewijs voor dit geval.",
        "The register entry is general metadata, not a case trace of a decision and not evidence for this case.",
      ),
      L(
        "Openbare bronnen beschrijven algemene informatie — niet de regels of de uitkomst voor Sam.",
        "Public sources describe general information — not the rules or the outcome for Sam.",
      ),
      L(
        "Onderzoek, geen juridisch advies. Voor echt gebruik is beoordeling door een domein- en juridisch expert nodig.",
        "Research, not legal advice. Real use requires review by a domain and legal expert.",
      ),
    ],
    events: [],
    fixtureTags: { tags: [], skipVerify: false, todo: false },
    review: {
      status: "not_reviewed",
      realReviewer: null,
      note: L(
        "Er heeft geen echte beoordeling plaatsgevonden. Elke beoordeling in de werkruimte is lokale demo-activiteit.",
        "No real review has taken place. Any review in the workspace is local demo activity.",
      ),
    },
    capabilities: CAPABILITIES,
  };
}
