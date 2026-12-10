import type { Claim, EvidencePackage, L10n } from "./types";

/**
 * The motivering trace (W5).
 *
 * One ordered, machine-readable chain from a register field to the sentence a
 * resident reads — with every step saying where it comes from:
 *
 *   read_from_upstream_artefact — a published artefact (register record, rule
 *                                 spec, test case) we read but did not produce;
 *                                 reading it is NOT observing an execution
 *   derived_by_besluitlens      — produced by this codebase from those artefacts
 *   absent                      — not available here at all
 *
 * The last step is deliberately the break: there is no execution trace and no
 * link to an organisation's audit trail. That absence is the honest end of the
 * chain, not a gap to be papered over.
 *
 * This is NOT an audit trail, NOT a trusted log and NOT LDV-conformant. The
 * export carries its own content hash so a reader can tell whether two copies
 * differ; that is the whole promise of it.
 */

export const TRACE_SCHEMA_ID = "besluitlens.motivering-trace";
// 0.2.0: (1) the basis value `observed_upstream_artefact` is renamed to
// `read_from_upstream_artefact`, because "observed" read as "execution observed";
// (2) the sentence step's evidenceIds now hold source ids (as every other step),
// not claim ids.
export const TRACE_VERSION = "0.2.0";

export type TraceBasis = "read_from_upstream_artefact" | "derived_by_besluitlens" | "absent";

export type TraceStepKind =
  | "register_field"
  | "rule"
  | "data"
  | "outcome"
  | "template"
  | "sentence"
  | "break";

export interface TraceStep {
  index: number;
  id: TraceStepKind;
  title: L10n;
  /** Where this step's content comes from. */
  basis: TraceBasis;
  /** One sentence a reader can check against the artefacts. */
  detail: L10n;
  /** Source ids from the package, or an explicit empty list when absent. */
  evidenceIds: string[];
  /** Machine-readable pointers, kept small and stable. */
  /** Machine-readable pointers. Arrays are lists of ids/lines, never prose. */
  refs: Record<string, string | number | boolean | null | (string | number | null)[]>;
}

export interface MotiveringTrace {
  schema: typeof TRACE_SCHEMA_ID;
  schemaVersion: typeof TRACE_VERSION;
  slug: string;
  domain: string;
  note: L10n;
  steps: TraceStep[];
}

const L = (nl: string, en: string): L10n => ({ nl, en });

/**
 * Distinct source ids the given claims rest on. A claim has no sourceId of its
 * own: its `links` point at sources, facts, rules or other claims. Links of type
 * `unknown` name the missing execution source, i.e. the absence of evidence, so
 * they are not counted as evidence.
 */
function sourceIdsOfClaims(pkg: EvidencePackage, claims: Claim[]): string[] {
  const sourceIds = new Set(pkg.sources.map((s) => s.id));
  const sourceOfNode = new Map<string, string>([
    ...pkg.facts.map((f) => [f.id, f.sourceId] as const),
    ...pkg.rules.map((r) => [r.id, r.sourceId] as const),
  ]);
  const claimById = new Map(pkg.claims.map((c) => [c.id, c] as const));
  const found = new Set<string>();
  const visit = (claim: Claim, seen: Set<string>) => {
    if (seen.has(claim.id)) return;
    seen.add(claim.id);
    for (const link of claim.links) {
      if (link.type === "unknown") continue;
      if (sourceIds.has(link.to)) found.add(link.to);
      else if (sourceOfNode.has(link.to)) found.add(sourceOfNode.get(link.to)!);
      else {
        const next = claimById.get(link.to);
        if (next) visit(next, seen);
      }
    }
  };
  for (const claim of claims) visit(claim, new Set());
  return [...found];
}

export function buildTrace(pkg: EvidencePackage): MotiveringTrace {
  const register = pkg.sources.find((s) => s.kind === "public_register_metadata");
  const ruleSource = pkg.sources.find((s) => s.kind === "public_rule_spec");
  const fixture = pkg.sources.find((s) => s.kind === "starter_fixture" || s.kind === "fictional_decision");
  const absentSource = pkg.sources.find((s) => s.kind === "unavailable");
  const rules = pkg.rules;
  const rule = rules[0];
  const outcome = pkg.outcomes[0];
  const outcomeTypes = [...new Set(pkg.outcomes.map((o) => o.type))].join(", ");
  const facts = pkg.facts;
  // One rule step lists every rule (keeps the seven-step chain); the singular refs stay as the first rule.
  const manyRules = rules.length > 1;
  const ruleLabelsNl = rules.map((r) => `«${r.textNl}»`).join(", ");
  const ruleLabelsEn = rules.map((r) => `“${r.glossEn}”`).join(", ");

  const steps: Omit<TraceStep, "index">[] = [
    {
      id: "register_field",
      title: L("Registerveld", "Register field"),
      basis: "read_from_upstream_artefact",
      detail: register
        ? L(
            `De registratie van ${pkg.algorithmRole.mode === "expected_fixture_output" ? "RvIG" : "Dienst Toeslagen"} is als momentopname opgeslagen${
              register.retrieved ? ` (${register.retrieved})` : ""
            }. De elf veldaanwezigheidscontroles draaien op die momentopname; ze stellen vast óf een veld gevuld is, niet of de inhoud klopt.`,
            `The registration is stored as a snapshot${register.retrieved ? ` (${register.retrieved})` : ""}. The eleven presence checks run on that snapshot; they establish whether a field is filled, not whether what it says is right.`,
          )
        : L("Geen registervermelding in dit pakket.", "No register entry in this package."),
      evidenceIds: register ? [register.id] : [],
      refs: { sourceId: register?.id ?? null, url: register?.url ?? null, retrieved: register?.retrieved ?? null, checks: "R01–R11" },
    },
    {
      id: "rule",
      title: L("Regel", "Rule"),
      basis: rule ? "read_from_upstream_artefact" : "absent",
      detail: rule
        ? L(
            `${manyRules ? `De ${rules.length} regels zijn gepubliceerde spec-labels` : "De regel is een gepubliceerd spec-label"}: ${ruleLabelsNl}${ruleSource?.location ? ` (${ruleSource.location})` : ""}. Of ${manyRules ? "die regels" : "die regel"} in een echt systeem is toegepast, staat hier niet — ${manyRules ? "de labels zijn" : "het label is"} gelezen, niet uitgevoerd.`,
            `${manyRules ? `The ${rules.length} rules are published spec labels` : "The rule is a published spec label"}: ${ruleLabelsEn}${ruleSource?.location ? ` (${ruleSource.location})` : ""}. Whether ${manyRules ? "those rules were" : "that rule was"} applied in a real system is not stated — ${manyRules ? "the labels were" : "the label was"} read, not executed.`,
          )
        : L(
            "Voor dit domein bevat het pakket geen gepubliceerd regel-label; de brief noemt alleen algemene regels.",
            "For this domain the package holds no published rule label; the notice only names general rules.",
          ),
      evidenceIds: [...new Set(rules.map((r) => r.sourceId))],
      refs: {
        ruleId: rule?.id ?? null,
        ruleIds: rules.map((r) => r.id),
        feature: rule?.feature ?? null,
        location: ruleSource?.location ?? null,
        executed: false,
      },
    },
    {
      id: "data",
      title: L("Gegevens", "Data"),
      basis: "read_from_upstream_artefact",
      detail: L(
        `${facts.length} gegevens zoals het bronartefact ze stelt. Ze zijn nooit geverifieerd en nooit als doorslaggevend aangemerkt: welk gegeven de uitkomst bepaalde, is hier niet vastgesteld.`,
        `${facts.length} data items as the source artefact states them. They are never verified and never marked as decisive: which item determined the outcome is not established here.`,
      ),
      evidenceIds: [...new Set(facts.map((f) => f.sourceId))],
      refs: {
        factIds: facts.map((f) => f.id),
        verified: false,
        causalRole: "not_established",
        sourceLines: facts.map((f) => f.sourceLine ?? null),
      },
    },
    {
      id: "outcome",
      title: L("Uitkomst", "Outcome"),
      basis: outcome ? "read_from_upstream_artefact" : "derived_by_besluitlens",
      detail: outcome
        ? L(
            `${pkg.outcomes.length > 1 ? `De ${pkg.outcomes.length} uitkomsten zijn de verwachte uitkomsten` : "De uitkomst is de verwachte uitkomst"} van het testgeval (${outcomeTypes}), geen resultaat van een uitvoering.`,
            `${pkg.outcomes.length > 1 ? `The ${pkg.outcomes.length} outcomes are the test case's expected outcomes` : "The outcome is the test case's expected outcome"} (${outcomeTypes}), not the result of an execution.`,
          )
        : L(
            "Dit pakket noemt geen berekende uitkomst: er is geen bedrag en geen recht vastgesteld.",
            "This package names no calculated outcome: no amount and no entitlement were established.",
          ),
      evidenceIds: fixture ? [fixture.id] : [],
      refs: {
        outcomeId: outcome?.id ?? null,
        outcomeIds: pkg.outcomes.map((o) => o.id),
        outcomeType: outcome?.type ?? null,
        basis: outcome ? "fixture_expectation" : "none",
      },
    },
    {
      id: "template",
      title: L("Zin", "Sentence"),
      basis: "derived_by_besluitlens",
      detail: L(
        "De uitlegzin komt uit een template over regel, gegevens en uitkomst (src/lib/evidence/reason.ts). Er zijn twee templates: voor de uitgewerkte casussen en Zorgtoeslag noemt de zin de regel en de gegevens waar die over gaan; voor de overige testgevallen noemt hij alleen de regel waaronder het testgeval staat en de verwachte uitkomst. Er is geen per casus geschreven motivering.",
        "The explanation sentence comes from a template over rule, data and outcome (src/lib/evidence/reason.ts). There are two templates: for the worked-out cases and Zorgtoeslag the sentence names the rule and the data it concerns; for the other test cases it names only the rule the test case is filed under and the expected outcome. No motivation is written per case.",
      ),
      evidenceIds: [ruleSource?.id ?? "", fixture?.id ?? ""].filter(Boolean),
      refs: { template: "reason.ts", perCaseMotivation: false },
    },
    {
      id: "sentence",
      title: L("Wat de inwoner leest", "What the resident reads"),
      basis: "derived_by_besluitlens",
      detail: pkg.reasonSentence,
      // evidenceIds are source ids, like every other step; the claims themselves are in refs.claimIds.
      evidenceIds: sourceIdsOfClaims(pkg, pkg.claims),
      refs: { claimIds: pkg.claims.map((c) => c.id), token: "reasonSentence" },
    },
    {
      id: "break",
      title: L("Hier stopt het spoor", "The chain ends here"),
      basis: "absent",
      detail: L(
        "Er is geen uitvoeringsspoor en geen koppeling met het auditspoor van een organisatie; deze demonstratie kan die stap niet laten zien. Wat een echt spoor zou moeten bevatten, staat in de auditcontract-tabel op de methodepagina.",
        "There is no execution trace and no link to an organisation's audit trail; this demonstration cannot show that step. What a real trace would have to contain is in the audit-contract table on the method page.",
      ),
      evidenceIds: absentSource ? [absentSource.id] : [],
      refs: { executionTrace: "absent", auditTrailLink: "absent", ldvConformant: false },
    },
  ];

  return {
    schema: TRACE_SCHEMA_ID,
    schemaVersion: TRACE_VERSION,
    slug: pkg.slug,
    domain: pkg.domain,
    note: L(
      "Dit spoor laat zien waar elke stap vandaan komt. Het is geen audit trail, geen ondertekend logboek en niet LDV-conform; de hash erbij maakt alleen zichtbaar of twee kopieën verschillen.",
      "This trace shows where each step comes from. It is not an audit trail, not a signed log and not LDV-conformant; the hash alongside only makes visible whether two copies differ.",
    ),
    steps: steps.map((s, i) => ({ index: i + 1, ...s })),
  };
}
