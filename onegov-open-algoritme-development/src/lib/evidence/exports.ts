import gezagSnapshot from "@/data/generated/register-snapshot.json";
import zorgSnapshot from "@/data/generated/register-snapshot-zorgtoeslag.json";
import type { Domain, EvidencePackage, L10n } from "./types";

/**
 * Two optional exports (W11), both derived from the same package:
 *
 *  - the explanation envelope: the answer to "what would you hand to a
 *    decision-maker?" in one JSON — case reference, organisation, algorithm and
 *    LARS number, rule provenance, data with their source, what is *not*
 *    established, and the objection route;
 *  - LDV-shaped log lines for the simulated events. LDV-SHAPED means exactly
 *    that: the shape of a Logboek Dataverwerkingen line (Logius, 1.0.0), not a
 *    conformant, signed or submitted log. Nothing here was logged anywhere.
 *
 * Both carry `synthetic: true`-style markers and no personal data.
 */

const L = (nl: string, en: string): L10n => ({ nl, en });

export const ENVELOPE_SCHEMA = "besluitlens.explanation-envelope";
export const ENVELOPE_VERSION = "0.1.0";
export const LDV_SCHEMA = "besluitlens.ldv-shaped-log";
export const LDV_VERSION = "0.1.0";

export interface ExplanationEnvelope {
  schema: typeof ENVELOPE_SCHEMA;
  schemaVersion: typeof ENVELOPE_VERSION;
  caseRef: { slug: string; packageId: string; domain: string; headline: L10n };
  organisation: { name: L10n; role: L10n; registerUrl: string | null; lars: string | null };
  algorithm: { name: L10n; role: L10n; executed: false; mode: string };
  rule: { textNl: string; glossEn: string | null; feature: string | null; sourceUrl: string | null; version: string | null } | null;
  data: { statement: L10n; source: string; verified: false; causalRole: "not_established" }[];
  notEstablished: L10n[];
  objectionRoute: { text: L10n; establishedHere: false };
  limitations: L10n[];
  provenance: { packageHashNote: string; traceApi: string };
}

/** The register snapshot each domain's package is built from (its record carries the LARS number). */
const SNAPSHOT_BY_DOMAIN: Partial<Record<Domain, { record: { lars?: unknown } }>> = {
  gezag: gezagSnapshot,
  zorgtoeslag: zorgSnapshot,
};

/**
 * LARS number: the register snapshot's own `lars` field for the package's domain.
 * Only if that is absent does it fall back to reading an 8-digit number from the
 * source urls/versions the package carries.
 */
function larsFrom(pkg: EvidencePackage): string | null {
  const lars = SNAPSHOT_BY_DOMAIN[pkg.domain]?.record.lars;
  if (typeof lars === "string" && /^\d{8}$/.test(lars)) return lars;
  const hit = pkg.sources
    .map((s) => `${s.url ?? ""} ${s.version ?? ""}`)
    .join(" ")
    .match(/\b(\d{8})\b/);
  return hit ? hit[1] : null;
}

export function buildEnvelope(pkg: EvidencePackage): ExplanationEnvelope {
  const register = pkg.sources.find((s) => s.kind === "public_register_metadata");
  const ruleSource = pkg.sources.find((s) => s.kind === "public_rule_spec");
  const rule = pkg.rules[0] ?? null;
  const zorg = pkg.domain === "zorgtoeslag";

  return {
    schema: ENVELOPE_SCHEMA,
    schemaVersion: ENVELOPE_VERSION,
    caseRef: { slug: pkg.slug, packageId: pkg.packageId, domain: pkg.domain, headline: pkg.headline },
    organisation: {
      name: zorg
        ? L("Dienst Toeslagen", "Tax Administration")
        : L("Rijksdienst voor Identiteitsgegevens (RvIG)", "National Office for Identity Data (RvIG)"),
      role: L(
        "Bron van de registervermelding en van de regel of de brief; niet de beslisser in dit voorbeeld.",
        "Source of the register entry and of the rule or the notice; not the decision-maker in this example.",
      ),
      registerUrl: register?.url ?? null,
      lars: larsFrom(pkg),
    },
    algorithm: {
      name: zie(pkg),
      role: pkg.algorithmRole.statement,
      executed: false,
      mode: pkg.algorithmRole.mode,
    },
    rule: rule
      ? {
          textNl: rule.textNl,
          glossEn: rule.glossEn || null,
          feature: rule.feature ?? null,
          sourceUrl: ruleSource?.url ?? null,
          version: ruleSource?.version ?? null,
        }
      : null,
    data: pkg.facts.map((f) => ({
      statement: { nl: f.textNl, en: f.textEn },
      source: `${f.sourceId}${f.sourceLine ? `:${f.sourceLine}` : ""}`,
      verified: false as const,
      causalRole: "not_established" as const,
    })),
    notEstablished: pkg.unknowns,
    objectionRoute: {
      text: L(
        "De route voor bezwaar en correctie is hier niet vastgesteld. Lees in het besluit zelf hoe en binnen welke termijn u bezwaar kunt maken.",
        "The route for objection and correction is not established here. Read in the decision itself how and within which time limit you can object.",
      ),
      establishedHere: false,
    },
    limitations: pkg.limitations,
    provenance: {
      packageHashNote:
        "The package's own content hash is served next to /api/evidence/<slug>. It identifies content, not truth, and is not a signature.",
      traceApi: `/api/trace/${pkg.slug}`,
    },
  };
}

function zie(pkg: EvidencePackage): L10n {
  return pkg.domain === "zorgtoeslag"
    ? L("Berekenen Zorgtoeslag (niet uitgevoerd)", "Calculating healthcare allowance (not executed)")
    : L("De informatievraag Gezag in de BRP API Personen (niet uitgevoerd)", "The gezag information question in the BRP API (not executed)");
}

export interface LdvLine {
  /** Shaped after an LDV log line, not validated against the standard. */
  trace_id: string;
  span_id: string;
  processing_activity_id: string;
  timestamp: string;
  data_subject: "synthetic";
  organisation: L10n;
  action: L10n;
  simulated: true;
  note: L10n;
}

export interface LdvExport {
  schema: typeof LDV_SCHEMA;
  schemaVersion: typeof LDV_VERSION;
  slug: string;
  /** Said once, at the top, in both languages. */
  label: L10n;
  standard: { name: string; publisher: string; version: string; conformant: false; url: string };
  lines: LdvLine[];
}

export function buildLdvLines(pkg: EvidencePackage): LdvExport {
  return {
    schema: LDV_SCHEMA,
    schemaVersion: LDV_VERSION,
    slug: pkg.slug,
    label: L(
      "LDV-vormig, niet LDV-conform. Deze regels zijn verzonnen voor een demonstratie; ze zijn nooit geschreven naar een logboek, nooit ondertekend en horen bij geen enkele verwerking van persoonsgegevens.",
      "LDV-shaped, not LDV-conformant. These lines are invented for a demonstration; they were never written to a log, never signed, and belong to no processing of personal data.",
    ),
    standard: {
      name: "Logboek Dataverwerkingen (LDV)",
      publisher: "Logius",
      version: "1.0.0",
      conformant: false,
      url: "https://gitdocumentatie.logius.nl/publicatie/logboek/dataverwerkingen/1.0.0/",
    },
    lines: pkg.events.map((e, i) => ({
      // Deterministic ids: no clock, no randomness — the export is reproducible.
      trace_id: `${pkg.packageId}-trace`,
      span_id: `${pkg.packageId}-${String(i + 1).padStart(2, "0")}`,
      processing_activity_id: pkg.packageId,
      timestamp: e.at,
      data_subject: "synthetic",
      organisation: e.actor,
      action: e.title,
      simulated: true,
      note: L(
        "Gebeurtenis uit de gesimuleerde tijdlijn. Geen echte verwerking, geen echt persoon, geen echt besluit.",
        "Event from the simulated timeline. No real processing, no real person, no real decision.",
      ),
    })),
  };
}
