import library from "@/data/generated/scenario-library.json";
import readableSteps from "@/data/generated/readable-steps.json";
import templates from "@/data/generated/templates.json";
import decisionFile from "@/data/generated/decision.json";
import registerSnapshot from "@/data/generated/register-snapshot.json";
import provenance from "@/data/generated/provenance.json";
import ruleLines from "@/data/generated/rule-lines.json";
import {
  CAPABILITIES,
  CURATED,
  DEFAULT_SLUG,
  EN_IN_ONDERZOEK,
  EN_TOELICHTING,
  OUTCOME_EN,
  TOELICHTING_CONFLICT,
  TOELICHTING_EN,
  fill,
  joinNames,
  syntheticEvents,
  type CuratedCase,
} from "./content";
import { buildZorgPackage, ZORG_PACKAGE, ZORG_SLUG } from "./domains/zorgtoeslag";
import { reasonSentence } from "./reason";
import {
  SCHEMA_ID,
  SCHEMA_VERSION,
  type Claim,
  type Domain,
  type EvidencePackage,
  type Fact,
  type L10n,
  type OutcomeItem,
  type OutcomeType,
  type Rule,
  type Source,
} from "./types";

/* ---- raw fixture shapes (as in the starter's scenarios.json) ---- */
export interface RawStep {
  keyword: string;
  text: string;
  line: number;
  subject?: string | null;
  table?: Record<string, string>[];
}
export interface RawOutcome {
  about: string | null;
  type: OutcomeType;
  parents: string[];
  third_parties: string[];
  unknown_third_party: boolean;
  explanation: string | null;
  under_investigation: boolean;
  text: string;
}
export interface RawScenario {
  id: string;
  source: { file: string; line: number };
  feature: string;
  rule: string | null;
  title: string;
  tags: string[];
  given: RawStep[];
  when: { field: string; person: string } | null;
  perspective: "minderjarige" | "meerderjarige";
  outcomes: RawOutcome[];
}

export const SCENARIOS = (library as unknown as { scenarios: RawScenario[] }).scenarios;
export const RVIG = (library as unknown as { source: { commit: string; repository: string; licence: string; copyright: string } }).source;
const READABLE = readableSteps as unknown as Record<string, (string | null)[]>;
const BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));

export const PINNED_COMMIT = provenance.upstream.pinnedCommit;
const STARTER_REPO = provenance.upstream.repository;

export function scenarioSlug(id: string): string {
  return id.replace(/\//g, "--").replace(/:/g, "-");
}
const SLUG_TO_ID = new Map(SCENARIOS.map((s) => [scenarioSlug(s.id), s.id]));
for (const c of CURATED) SLUG_TO_ID.set(c.slug, c.scenarioId);

export function scenarioIdForSlug(slug: string): string | null {
  return SLUG_TO_ID.get(slug) ?? null;
}
export function slugForScenarioId(id: string): string {
  return CURATED.find((c) => c.scenarioId === id)?.slug ?? scenarioSlug(id);
}

export interface LibraryEntry {
  id: string;
  slug: string;
  feature: string;
  title: string;
  tags: string[];
  /** absent for domains that do not use the Gezag resident-perspective rendering */
  perspective?: "minderjarige" | "meerderjarige";
  /** defaults to "gezag" for entries from the fixture library */
  domain?: Domain;
  outcomeTypes: OutcomeType[];
  outcomeCount: number;
  curated: boolean;
}

export function listLibrary(): LibraryEntry[] {
  return [
    ...SCENARIOS.map((s) => ({
      id: s.id,
      slug: slugForScenarioId(s.id),
      feature: s.feature,
      title: s.title,
      tags: s.tags,
      perspective: s.perspective,
      domain: "gezag" as const,
      outcomeTypes: Array.from(new Set(s.outcomes.map((o) => o.type))),
      outcomeCount: s.outcomes.length,
      curated: CURATED.some((c) => c.scenarioId === s.id),
    })),
    ZORG_PACKAGE,
  ];
}

export function curatedSlugs(): string[] {
  return [...CURATED.map((c) => c.slug), ZORG_SLUG];
}

/* ---- helpers ---- */
const redact = (t: string) => t.replace(/'\d{9}'/g, "'[testnummer]'");
/** Line of the `Regel:` heading above a scenario (scripts/generate-rule-lines.py), or null when there is none. */
const regelLineOf = (s: RawScenario): number | null =>
  (ruleLines as Record<string, Record<string, number | null>>)[s.source.file]?.[String(s.source.line)] ?? null;

function holdersFor(o: RawOutcome, lang: "nl" | "en"): { names: string[]; text: string; unknown: boolean } {
  const names = [...o.parents, ...o.third_parties];
  if (o.unknown_third_party) names.push(lang === "nl" ? "iemand van wie de naam niet bekend is" : "someone whose name is not known");
  let unknown = o.unknown_third_party;
  if (!names.length && o.type === "voogdij") {
    names.push(lang === "nl" ? "een voogd" : "a guardian");
    unknown = true;
  }
  return { names, text: joinNames(names, lang), unknown };
}

const T = templates as unknown as {
  uitkomsten: Record<string, { term: string; uitleg: string; betekenis: string }>;
  toelichting: string;
  in_onderzoek: string;
  algoritme: { rol: string };
};
const D = decisionFile as unknown as {
  id: string;
  naam: string;
  bestuursorgaan: string;
  gevolg: Record<string, string>;
};
const REG = (registerSnapshot as unknown as { record: { name: string; organization: string; lars: string }; page: string; retrieved: string; sha256: string }).record;
const REG_META = registerSnapshot as unknown as { page: string; retrieved: string; sha256: string };

function buildOutcome(sc: RawScenario, o: RawOutcome, i: number, decisionApplies: boolean): OutcomeItem {
  const nl = holdersFor(o, "nl");
  const en = holdersFor(o, "en");
  const kind = o.about ?? sc.when?.person ?? "";
  const persoon = sc.when?.person ?? "";
  const tNl = T.uitkomsten[o.type];
  const tEn = OUTCOME_EN[o.type];
  const vNl = { kind, persoon, houders: nl.text };
  const vEn = { kind, persoon, houders: en.text };
  const nlStatement = fill(tNl.uitleg, vNl);
  const enStatement = fill(tEn.statement, vEn);
  const conseqNl = decisionApplies && D.gevolg[o.type] ? fill(D.gevolg[o.type], vNl) : null;
  const conseqEn = decisionApplies && tEn.consequence ? fill(tEn.consequence, vEn) : null;
  return {
    id: `outcome-${i}`,
    type: o.type,
    about: kind,
    holders: nl.names,
    holdersUnknown: nl.unknown,
    explanationNl: o.explanation,
    underInvestigation: o.under_investigation,
    term: { nl: tNl.term, en: tEn.term },
    statement: { nl: nlStatement, en: enStatement },
    meaning: { nl: fill(tNl.betekenis, vNl), en: fill(tEn.meaning, vEn) },
    consequence: conseqNl && conseqEn ? { nl: conseqNl, en: conseqEn } : null,
    indeterminate: o.type === "niet_te_bepalen",
    sourceText: o.text,
  };
}

export function toelichtingEn(nl: string): { text: string; translated: boolean } {
  const known = TOELICHTING_EN[nl];
  return known ? { text: known, translated: true } : { text: nl, translated: false };
}
export function toelichtingSentence(o: OutcomeItem, lang: "nl" | "en"): string | null {
  if (!o.explanationNl) return null;
  const conflict = TOELICHTING_CONFLICT[o.explanationNl];
  if (conflict) return conflict[lang];
  if (lang === "nl") return fill(T.toelichting, { toelichting: o.explanationNl });
  return fill(EN_TOELICHTING, { toelichting: toelichtingEn(o.explanationNl).text });
}
export function inOnderzoekSentence(lang: "nl" | "en"): string {
  return lang === "nl" ? fill(T.in_onderzoek, {}) : EN_IN_ONDERZOEK;
}

const L = (nl: string, en: string): L10n => ({ nl, en });

/**
 * Facts to cite in the "why" sentence, in order. Curated cases name theirs
 * (`reasonFactIds`). Otherwise scenario-local facts come first: the fixture gives
 * each scenario's own line (`sc.source.line`), and steps at or after it are that
 * scenario's data; earlier steps are the Achtergrond background about persons
 * set up for the whole feature.
 */
function selectReasonFacts(facts: Fact[], cur: CuratedCase | undefined, scenarioLine: number): Fact[] {
  if (cur?.reasonFactIds) {
    const byId = new Map(facts.map((f) => [f.id, f]));
    return cur.reasonFactIds.flatMap((id) => byId.get(id) ?? []);
  }
  const local = facts.filter((f) => (f.sourceLine ?? 0) >= scenarioLine);
  const background = facts.filter((f) => (f.sourceLine ?? 0) < scenarioLine);
  return [...local, ...background];
}

/** Build the evidence package for any scenario in the library (curated cases get authored EN content). */
export function buildPackage(slug: string): EvidencePackage | null {
  // Single resolver for every slug the platform knows: the Zorgtoeslag example is
  // built by its own module (never from Gezag fixture data), and unknown slugs
  // stay null — there is no fallback to an unrelated case.
  if (typeof slug === "string" && slug.trim().toLowerCase() === ZORG_SLUG) return buildZorgPackage();
  const scenarioId = scenarioIdForSlug(slug);
  if (!scenarioId) return null;
  const sc = BY_ID.get(scenarioId);
  if (!sc) return null;
  const cur: CuratedCase | undefined = CURATED.find((c) => c.scenarioId === scenarioId);
  const canonicalSlug = slugForScenarioId(scenarioId);
  const decisionApplies = sc.perspective === "minderjarige";
  const skipVerify = sc.tags.includes("skip-verify");
  const todo = sc.tags.includes("to-do");

  const outcomes = sc.outcomes.map((o, i) => buildOutcome(sc, o, i, decisionApplies));
  const multi = outcomes.length > 1;
  const indeterminate = outcomes.some((o) => o.indeterminate);

  const regelLine = regelLineOf(sc);

  /* sources */
  const sources: Source[] = [
    {
      id: "src-fixture",
      kind: "starter_fixture",
      title: L("Testgeval uit de OneGov-starter (verwachte uitkomst)", "Test case from the OneGov starter (expected outcome)"),
      note: L(
        "Een verwachte uitkomst uit RvIG's openbare specificaties, omgezet naar JSON. Dit is geen uitvoering van het algoritme en geen waarneming van een echt geval.",
        "An expected outcome from RvIG's public specifications, converted to JSON. This is not an execution of the algorithm and not an observation of a real case.",
      ),
      url: `${STARTER_REPO}/blob/${PINNED_COMMIT}/data/rvig-gezag/scenarios.json`,
      version: `starter ${PINNED_COMMIT.slice(0, 7)} · RvIG ${RVIG.commit.slice(0, 7)}`,
      location: sc.id,
      licence: "EUPL-1.2 (© RvIG 2022)",
      accessClass: "public",
    },
    {
      id: "src-rule",
      kind: "public_rule_spec",
      // The link anchors the Regel heading, which is the rule text shown. The scenario's own line
      // (Voorbeeld/Scenario) stays in `location`. Without a Regel heading, the link falls back to the
      // scenario line and is labelled as such.
      title: regelLine !== null
        ? L(
            `Afleidingsregel: ${sc.source.file.replace("features/specs/", "")}, regel ${regelLine} (Regel-kop)`,
            `Derivation rule: ${sc.source.file.replace("features/specs/", "")}, line ${regelLine} (rule heading)`,
          )
        : L(
            `Afleidingsregel: ${sc.source.file.replace("features/specs/", "")}, voorbeeld op regel ${sc.source.line}`,
            `Derivation rule: ${sc.source.file.replace("features/specs/", "")}, example on line ${sc.source.line}`,
          ),
      note: regelLine !== null
        ? L(
            "De openbare regel (Gherkin) waaronder RvIG dit voorbeeld heeft opgenomen. De link wijst naar de Regel-kop van die regel; het voorbeeld staat op de regel die bij de locatie is vermeld. Het regellabel en de ‘gegeven’-stappen zijn geen waargenomen uitvoeringspad.",
            "The public rule (Gherkin) under which RvIG filed this example. The link points to that rule’s Regel heading; the example is on the line given under location. The rule label and the ‘given’ steps are not an observed execution path.",
          )
        : L(
            "De openbare regel (Gherkin) waaronder RvIG dit voorbeeld heeft opgenomen. De link wijst naar het voorbeeld, omdat er geen Regel-kop boven staat. Het regellabel en de ‘gegeven’-stappen zijn geen waargenomen uitvoeringspad.",
            "The public rule (Gherkin) under which RvIG filed this example. The link points to the example, because no Regel heading is above it. The rule label and the ‘given’ steps are not an observed execution path.",
          ),
      url: `${RVIG.repository}/blob/${RVIG.commit}/${sc.source.file}#L${regelLine ?? sc.source.line}`,
      version: `RvIG ${RVIG.commit.slice(0, 7)}`,
      location: `${sc.source.file}:${sc.source.line}`,
      licence: "EUPL-1.2 (© RvIG 2022)",
      accessClass: "public",
    },
    {
      id: "src-register",
      kind: "public_register_metadata",
      title: L(`Algoritmeregister: ${REG.name} (LARS ${REG.lars})`, `Algoritmeregister: ${REG.name} (LARS ${REG.lars})`),
      note: L(
        "Algemene beschrijving van het algoritme. Een register is geen dossier van een individueel besluit.",
        "A general description of the algorithm. A register is not a record of an individual decision.",
      ),
      url: REG_META.page,
      version: `momentopname / snapshot ${REG_META.retrieved}`,
      retrieved: REG_META.retrieved,
      licence: "https://algoritmes.overheid.nl/nl/footer/copyright",
      accessClass: "public",
    },
    {
      id: "src-check",
      kind: "local_execution",
      title: L("Registratiecheck (R01–R11), lokaal uitgevoerd", "Registration check (R01–R11), executed locally"),
      note: L(
        "Veldaanwezigheidscontrole op de registratie-momentopname; zegt niets over de inhoudelijke juistheid.",
        "Field-presence check on the register snapshot; says nothing about substantive correctness.",
      ),
      version: "TypeScript port, parity-tested against starter Python",
      accessClass: "local_generated",
    },
    {
      id: "src-execution",
      kind: "unavailable",
      title: L("Uitvoeringsspoor van het RvIG-algoritme", "Execution trace of the RvIG algorithm"),
      note: L(
        "Niet beschikbaar in deze demonstratie. Deze prototype voert het algoritme niet uit en kan daarom geen uitvoeringsspoor laten zien en geen koppeling met een auditspoor van een organisatie. Welke regelstappen een echte uitvoering doorloopt, is hier dus niet waargenomen.",
        "Not available in this demonstration. This prototype does not execute the algorithm, so it cannot show an execution trace or link to an organisation's audit trail. Which rule steps a real execution would pass through is therefore not observed here.",
      ),
      accessClass: "none",
    },
    {
      id: "src-events",
      kind: "synthetic_event",
      title: L("Synthetische gebeurtenissen (BesluitLens)", "Synthetic events (BesluitLens)"),
      note: L("Lokaal gegenereerd voor deze demo. Geen organisatie of logboek is geraadpleegd.", "Generated locally for this demo. No organisation or log was accessed."),
      accessClass: "local_generated",
    },
  ];
  if (decisionApplies) {
    sources.push(
      {
        id: "src-decision",
        kind: "fictional_decision",
        title: L("Fictief besluit: paspoort voor een minderjarige", "Fictional decision: passport for a minor"),
        note: L(
          "Gemeente en procedure zijn fictief en door de starter verzonnen; het is niet het beleid van een echte gemeente.",
          "The municipality and procedure are fictional, made up in the starter; they are not the policy of a real municipality.",
        ),
        url: `${STARTER_REPO}/blob/${PINNED_COMMIT}/data/besluiten/reisdocument-minderjarige.yaml`,
        version: `starter ${PINNED_COMMIT.slice(0, 7)}`,
        licence: "CC BY 4.0",
        accessClass: "public",
      },
      {
        id: "src-law",
        kind: "public_legal_text",
        title: L("Paspoortwet, artikel 34 (zoals aangehaald door de starter)", "Paspoortwet, article 34 (as cited by the starter)"),
        note: L(
          "Door de starter aangehaald; hier niet zelfstandig juridisch getoetst. Juridische review is nodig voor echt gebruik.",
          "Cited by the starter; not independently legally verified here. Legal review is needed for real use.",
        ),
        url: "https://wetten.overheid.nl/BWBR0005212",
        accessClass: "public",
      },
    );
    if (indeterminate) {
      sources.push({
        id: "src-gezagsregister",
        kind: "public_legal_text",
        title: L("Uittreksel gezagsregister (Rechtspraak)", "Gezag-register extract (Rechtspraak)"),
        note: L("Pagina die de starter noemt voor het opvragen van een uittreksel.", "Page the starter names for requesting an extract."),
        url: "https://rechtspraak.nl/zelf-regelen/uittreksel-gezagsregister",
        accessClass: "public",
      });
    }
  }

  /* facts */
  const steps = sc.given;
  const readable = READABLE[sc.id] ?? [];
  const facts: Fact[] = [];
  steps.forEach((st, idx) => {
    const nlText = readable[idx];
    if (!nlText) return;
    const enText = cur?.factsEn[idx];
    const first = st.text.match(/'([^']+)'/)?.[1] ?? null;
    facts.push({
      id: `fact-${idx}`,
      textNl: nlText,
      textEn: enText ?? nlText,
      translated: Boolean(enText),
      sourceStep: redact(`${st.keyword === "*" ? "*" : st.keyword} ${st.subject ? `[${st.subject}] ` : ""}${st.text}`.trim()),
      sourceLine: st.line,
      person: st.subject ?? first,
      status: "stated_in_test_case",
      verified: false,
      causalRole: "not_established",
      sourceId: "src-fixture",
    });
  });

  /* rule */
  const rules: Rule[] = sc.rule
    ? [
        {
          id: "rule-0",
          textNl: sc.rule,
          glossEn: cur?.ruleGlossEn ?? sc.rule,
          translated: Boolean(cur),
          feature: sc.feature,
          scenarioTitle: sc.title,
          sourceId: "src-rule",
          executed: false,
          kind: "public_spec_label",
        },
      ]
    : [];

  /* claims */
  const claims: Claim[] = [];
  outcomes.forEach((o, i) => {
    const extraNl = o.indeterminate ? " Dat betekent niet dat niemand gezag heeft." : "";
    const extraEn = o.indeterminate ? " That does not mean nobody holds gezag." : "";
    claims.push({
      id: `claim-outcome-${i}`,
      type: "outcome",
      text: L(
        `Het testgeval verwacht als uitkomst: ${o.term.nl}. ${o.statement.nl}${extraNl}`,
        `The test case expects this outcome: ${o.term.en}. ${o.statement.en}${extraEn}`,
      ),
      basis: "fixture_expectation",
      reviewStatus: "needs_domain_review",
      reviewer: null,
      links: [
        { type: "derived_from", to: "src-fixture" },
        ...(rules.length ? [{ type: "documents" as const, to: "rule-0" }] : []),
        { type: "unknown", to: "src-execution" },
      ],
      missing: [L("Geen uitvoeringsspoor: welke stappen tot deze uitkomst leidden is niet waargenomen.", "No execution trace: which steps led to this outcome was not observed.")],
      limitations: [L("Verwachte uitkomst van een openbaar testgeval, niet het resultaat van een uitvoering en niet de uitkomst voor een echt persoon.", "Expected outcome of a public test case; not the result of an execution and not the outcome for a real person.")],
    });
  });
  if (multi) {
    claims.push({
      id: "claim-multi",
      type: "uncertainty",
      text: L(
        `Dit testgeval heeft ${outcomes.length} uitkomsten. Alle ${outcomes.length} worden getoond; geen enkele is ‘de’ uitkomst.`,
        `This test case has ${outcomes.length} outcomes. All ${outcomes.length} are shown; none of them is ‘the’ outcome.`,
      ),
      basis: "fixture_expectation",
      reviewStatus: "not_reviewed",
      reviewer: null,
      links: outcomes.map((o) => ({ type: "supports" as const, to: `claim-${o.id}` })),
      missing: [],
      limitations: [],
    });
  }
  claims.push({
    id: "claim-facts",
    type: "facts",
    text: L(
      `Het testgeval noemt ${facts.length} gegevens. Dit zijn gegevens zoals ze in het testgeval staan: niet gecontroleerd, en niet vastgesteld als doorslaggevend.`,
      `The test case lists ${facts.length} data items. These are facts as stated in the test case: not verified, and not established as decisive.`,
    ),
    basis: "fixture_expectation",
    reviewStatus: "not_reviewed",
    reviewer: null,
    links: facts.map((f) => ({ type: "supports" as const, to: f.id })),
    missing: [L("Welke gegevens doorslaggevend waren is onbekend.", "Which data items were decisive is unknown.")],
    limitations: [L("Fictieve personen; relatieve datums (‘7 jaar geleden’) zijn zoals geschreven overgenomen.", "Fictional persons; relative dates (‘7 years ago’) are kept as written.")],
  });
  if (rules.length) {
    claims.push({
      id: "claim-rule",
      type: "rule",
      text: L(
        "De openbare specificatie bevat de hieronder getoonde regel bij dit voorbeeld. Een regellabel is geen bewijs dat de regel is uitgevoerd.",
        "The public specification contains the rule shown below for this example. A rule label is not proof that the rule was executed.",
      ),
      basis: "public_statement",
      reviewStatus: "needs_domain_review",
      reviewer: null,
      links: [
        { type: "derived_from", to: "src-rule" },
        { type: "unknown", to: "src-execution" },
      ],
      missing: [L("Of en hoe de regel in een echte uitvoering is toegepast.", "Whether and how the rule was applied in a real execution.")],
      limitations: [L("Regellabel ≠ uitvoeringspad.", "Rule label ≠ execution path.")],
    });
  }
  claims.push({
    id: "claim-role",
    type: "algorithm_role",
    text: L(
      fill(T.algoritme.rol, { naam: REG.name, organisatie: REG.organization }) +
        " Het besluit zelf neemt een bestuursorgaan, zoals een gemeente.",
      `The algorithm ‘${REG.name}’ of the government (${REG.organization}) determines who holds gezag. It does so with fixed, public rules and data from the Basisregistratie Personen (BRP). The algorithm does not take a decision itself. The decision itself is taken by an administrative body, such as a municipality.`,
    ),
    basis: "public_statement",
    reviewStatus: "not_reviewed",
    reviewer: null,
    links: [{ type: "derived_from", to: "src-register" }],
    missing: [],
    limitations: [L("Uit de registratietekst (menselijke tussenkomst); de registratie noemt dit besluit niet.", "From the register text (human intervention); the register does not name this decision.")],
  });
  if (decisionApplies) {
    claims.push({
      id: "claim-consequence",
      type: "consequence",
      text: L(
        `In het fictieve voorbeeld betekent dit voor de aanvraag: ${outcomes.map((o) => o.consequence?.nl ?? "").filter(Boolean).join(" ")}`,
        `In the fictional example this means for the application: ${outcomes.map((o) => o.consequence?.en ?? "").filter(Boolean).join(" ")}`,
      ),
      basis: "fictional_example",
      reviewStatus: "needs_domain_review",
      reviewer: null,
      links: [
        { type: "derived_from", to: "src-decision" },
        { type: "documents", to: "src-law" },
      ],
      missing: [],
      limitations: [L("De procedure van de fictieve gemeente is verzonnen. Controleer met de challenge owners voordat u dit als praktijk presenteert (starter).", "The fictional municipality's procedure is made up. Check with the challenge owners before presenting it as practice (starter).")],
    });
  }
  claims.push({
    id: "claim-register",
    type: "register",
    text: L(
      "De registratie beschrijft dit algoritme in het algemeen. Ze noemt niet voor welke besluiten de uitkomst wordt gebruikt (R06) en beschrijft geen route voor inwoners (R08). De koppeling met deze casus komt uit het voorbeeld, niet uit de registratie.",
      "The register describes this algorithm in general. It does not name the decisions the outcome is used for (R06) and describes no route for residents (R08). The link to this case comes from the example, not from the register.",
    ),
    basis: "local_check",
    reviewStatus: "not_reviewed",
    reviewer: null,
    links: [
      { type: "derived_from", to: "src-check" },
      { type: "documents", to: "src-register" },
    ],
    missing: [L("Welke besluiten de uitkomst gebruiken (R06). Route voor inwoners (R08).", "Which decisions use the outcome (R06). A resident route (R08).")],
    limitations: [L("Veldaanwezigheid is geen inhoudelijke beoordeling.", "Field presence is not a substantive assessment.")],
  });
  claims.push({
    id: "claim-boundary",
    type: "boundary",
    text: L(
      "Dit is een openbare testuitkomst, geen besluit van een gemeente. Er is geen besluit genomen, geen BRP geraadpleegd en geen wettelijke uitkomst berekend.",
      "This is a public test output, not a decision by a municipality. No decision was taken, no BRP was consulted and no legal result was calculated.",
    ),
    basis: "boundary",
    reviewStatus: "not_reviewed",
    reviewer: null,
    links: [{ type: "unknown", to: "src-execution" }],
    missing: [],
    limitations: [],
  });
  for (const t of cur?.tensions ?? []) {
    claims.push({
      id: `claim-${t.id}`,
      type: "tension",
      text: t.text,
      basis: "not_established",
      reviewStatus: "needs_domain_review",
      reviewer: null,
      links: t.between.map((to) => ({ type: "contradicts" as const, to })),
      missing: [],
      limitations: [],
    });
  }

  /* limitations & unknowns */
  const limitations: L10n[] = [
    L("De testgevallen zijn verwachte uitkomsten. Het RvIG-algoritme is niet uitgevoerd, er is geen BRP geraadpleegd en er is geen wettelijke uitkomst berekend.", "The test cases are expected outcomes. RvIG's algorithm was not executed, no BRP was consulted and no legal result was calculated."),
    L("Regellabels en ‘gegeven’-stappen zijn geen waargenomen uitvoeringspad.", "Rule labels and ‘given’ steps are not an observed execution path."),
    L("De gemeente, het besluit en de procedure zijn fictief. Er is geen echt besluit genomen.", "The municipality, the decision and the procedure are fictional. No real decision was taken."),
    L("Gegevens zijn gegevens zoals vermeld in het testgeval — niet gecontroleerd en niet aangetoond als doorslaggevend.", "Data are as stated in the test case — not verified and not shown to be decisive."),
    L("Onderzoek, geen juridisch advies. Voor echt gebruik is beoordeling door een domein- en juridisch expert nodig.", "Research, not legal advice. Real use requires review by a domain and legal expert."),
    ...(cur?.extraLimitations ?? []),
  ];
  if (skipVerify || todo) {
    limitations.push(
      L(
        `RvIG markeert dit testgeval met ${sc.tags.join(", ")}: beschreven bedoeling, niet geverifieerd gedrag van de API.`,
        `RvIG tags this test case ${sc.tags.join(", ")}: described intent, not verified behaviour of the API.`,
      ),
    );
  }
  // Case-specific unknowns first: the resident overview shows only the first one.
  // The two generic demo-meta items stay, last.
  const unknowns: L10n[] = [
    ...(cur?.unknowns ?? []),
    ...(!cur
      ? [L("Deze casus is niet handmatig uitgewerkt: de brontekst van de gegevens blijft Nederlands.", "This case has not been curated by hand: the source text of the facts stays Dutch.")]
      : []),
    L("Of een echte gemeente deze uitkomst ooit voor een echt besluit heeft gebruikt.", "Whether any real municipality ever used this outcome for a real decision."),
    L("Welke regelstappen een echte uitvoering zou doorlopen en welke gegevens daarbij doorslaggevend zijn.", "Which rule steps a real execution would pass through and which data items would be decisive."),
  ];

  const first = outcomes[0];
  const headline: L10n = cur?.headline ?? L(`Testgeval: ${sc.title}`, `Test case: ${sc.title} (title in Dutch, as published)`);
  const summary: L10n = cur?.summary ?? L(
    `Uitkomst volgens het testgeval: ${first?.term.nl ?? "onbekend"}${multi ? ` (en nog ${outcomes.length - 1})` : ""}.`,
    `Outcome according to the test case: ${first?.term.en ?? "unknown"}${multi ? ` (and ${outcomes.length - 1} more)` : ""}.`,
  );

  return {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    domain: "gezag",
    packageId: `bl-${canonicalSlug}-v1`,
    slug: canonicalSlug,
    scenarioId: sc.id,
    curated: Boolean(cur),
    simulation: {
      label: L("Demonstratie met fictieve gegevens — geen echt besluit", "Demonstration with fictional data — not a real decision"),
      decisionStatus: "fictional_example_no_real_decision",
      municipality: L("Gemeente Voorbeeldstad (fictief)", "Example Town municipality (fictional)"),
    },
    starter: { repository: STARTER_REPO, pinnedCommit: PINNED_COMMIT, rvigCommit: RVIG.commit, licence: "Apache-2.0 (code) · CC BY 4.0 (data/docs) · EUPL-1.2 (RvIG cases)" },
    algorithmRole: {
      mode: "expected_fixture_output",
      executed: false,
      statement: L(
        "Het algoritme leidt af wie gezag heeft; het neemt geen besluit. Hier is de uitkomst een verwachte uitkomst uit een openbaar testgeval, niet het resultaat van een uitvoering.",
        "The algorithm derives who holds gezag; it takes no decision. Here the outcome is an expected outcome from a public test case, not the result of an execution.",
      ),
      registerLinkJustifiedFor: [
        L("het doel van het algoritme", "the purpose of the algorithm"),
        L("de gebruikte gegevens (31 genoemd)", "the data elements used (31 named)"),
        L("de wettelijke grondslag", "the legal basis"),
        L("de beschreven menselijke tussenkomst", "the described human intervention"),
        L("de plek van de openbare broncode", "the location of the public source code"),
      ],
      registerLinkNotJustifiedFor: [
        L("dat dit besluit het algoritme gebruikte (R06: de registratie noemt geen besluiten)", "that this decision used the algorithm (R06: the register names no decisions)"),
        L("een route voor inwoners om een uitkomst aan te vechten (R08)", "a resident's route to contest an outcome (R08)"),
        L("enig dossier van een individueel besluit", "any record of an individual decision"),
      ],
    },
    perspective: sc.perspective,
    decision: {
      applies: decisionApplies,
      id: D.id,
      title: L("Aanvraag van een paspoort voor een minderjarige (fictief)", "Application for a passport for a minor (fictional)"),
      reasonNotApplicable: decisionApplies
        ? null
        : L(
            "Dit testgeval stelt de vraag vanuit een meerderjarige. Het reisdocument-voorbeeld vraagt om een vraag over een minderjarige, dus er is hier geen gevolg voor een aanvraag.",
            "This test case asks from an adult's perspective. The travel-document example needs a question about a minor, so there is no consequence for an application here.",
          ),
    },
    headline,
    summary,
    // Generic template over rule + data + outcome (src/lib/evidence/reason.ts).
    reasonSentence: reasonSentence({
      ruleNl: rules[0]?.textNl ?? null,
      ruleEn: rules[0]?.glossEn ?? null,
      facts: selectReasonFacts(facts, cur, sc.source.line).map((f) => ({ nl: f.textNl, en: f.textEn })),
      outcome: outcomes[0]?.term ?? { nl: "", en: "" },
      actor: { nl: "de gemeente", en: "the municipality" },
      extraOutcomes: Math.max(0, outcomes.length - 1),
      outcomeTypes: outcomes.map((o) => o.type),
      uncurated: !cur,
    }),
    outcomes,
    facts,
    rules,
    sources,
    claims,
    tensions: cur?.tensions ?? [],
    unknowns,
    limitations,
    events: syntheticEvents(cur?.closing ?? (decisionApplies ? "none" : "none")),
    fixtureTags: { tags: sc.tags, skipVerify, todo },
    review: {
      status: "not_reviewed",
      realReviewer: null,
      note: L("Er heeft geen echte beoordeling plaatsgevonden. Elke beoordeling in de werkruimte is lokale demo-activiteit.", "No real review has taken place. Any review in the workspace is local demo activity."),
    },
    capabilities: CAPABILITIES,
  };
}

export { DEFAULT_SLUG, ZORG_SLUG };
