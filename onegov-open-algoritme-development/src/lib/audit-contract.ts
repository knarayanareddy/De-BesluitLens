import type { L10n } from "./evidence/types";

/**
 * The audit contract (W5): what a real execution trace would have to contain for
 * an explanation like this to be checkable against what actually happened — and,
 * honestly, which of those things exist anywhere in this demonstration.
 *
 * The table is the answer to "so where is the audit trail?". It is not a claim
 * about any organisation's logging, and it is not LDV-conformant: nothing here
 * implements or validates against the standard.
 *
 * Provenance of the standard, checked 10 December 2026 (the specification is
 * public, the claim is not ours): Logboek Dataverwerkingen (LDV), Logius —
 * normative standard, published version 1.0.0, adopted in the PGDI on 9 April
 * 2026, built on OpenTelemetry and W3C Trace Context. Its read/extension
 * documents were still working versions at that date, so "LDV-shaped" is the
 * strongest word we use.
 * https://gitdocumentatie.logius.nl/publicatie/logboek/dataverwerkingen/1.0.0/
 */

export type Present = "derived" | "absent";

export interface AuditContractRow {
  id: string;
  item: L10n;
  /** Where such a fact would live in a real system. */
  where: L10n;
  present: Present;
  /** What this demonstration actually has, in the same fields. */
  here: L10n;
}

const L = (nl: string, en: string): L10n => ({ nl, en });

export const AUDIT_CONTRACT: AuditContractRow[] = [
  {
    id: "rule",
    item: L("Regel-id en -versie", "Rule id and version"),
    where: L("Registervermelding, of een uitbreiding daarop", "A register entry, or an extension of it"),
    present: "derived",
    here: L(
      "Het regel-label en de RvIG-commit staan in het pakket; een versioned regel-id buiten het register bestaat hier niet.",
      "The rule label and the RvIG commit are in the package; a versioned rule id outside the register does not exist here.",
    ),
  },
  {
    id: "data",
    item: L("Gegevenselement en herkomst", "Data element and provenance"),
    where: L("Brondregistratie plus een logregel per bevraging", "Source register plus one log line per consultation"),
    present: "derived",
    here: L(
      "Elk gegeven noemt zijn bron en regelnummer in het bronartefact; er is geen logregel per bevraging en niets is bevraagd.",
      "Each data item names its source and line in the source artefact; there is no log line per consultation and nothing was consulted.",
    ),
  },
  {
    id: "timestamp",
    item: L("Tijdstip van de bevraging", "Timestamp of the consultation"),
    where: L("Logregel in een verwerkingslog (LDV-vormig)", "A log line in a processing log (LDV-shaped)"),
    present: "absent",
    here: L(
      "Bestaat niet: er is geen uitvoering en dus geen tijdstip. De momentopnames van het register hebben een ophaaldatum, geen uitvoertijd.",
      "Does not exist: there is no execution and therefore no timestamp. The register snapshots have a retrieval date, not an execution time.",
    ),
  },
  {
    id: "organisation",
    item: L("Handelende organisatie", "Acting organisation"),
    where: L("Logregel, met de verwerkingsverantwoordelijke", "A log line, with the controller"),
    present: "derived",
    here: L(
      "De registratie noemt RvIG of Dienst Toeslagen als eigenaar; wie in een concreet geval handelde, staat nergens.",
      "The registration names RvIG or Dienst Toeslagen as owner; who acted in a concrete case is nowhere.",
    ),
  },
  {
    id: "official",
    item: L("Beslissende ambtenaar", "Deciding official"),
    where: L("Apart auditspoor, niet in het verwerkingslog", "A separate audit log, not the processing log"),
    present: "absent",
    here: L(
      "Bestaat niet: deze demo kent geen dossier, geen behandelaar en geen besluit.",
      "Does not exist: this demo has no case file, no caseworker and no decision.",
    ),
  },
  {
    id: "trace_id",
    item: L("Trace-id dat logregel en besluit verbindt", "Trace id linking log line and decision"),
    where: L(
      "Logregel plus het besluit zelf (een trace-id in de zin van W3C Trace Context)",
      "The log line plus the decision itself (a trace id in the W3C Trace Context sense)",
    ),
    present: "absent",
    here: L(
      "Bestaat niet. Wat er wél is: een contenthash over dit spoor, die alleen laat zien of twee kopieën verschillen.",
      "Does not exist. What there is: a content hash over this trace, which only shows whether two copies differ.",
    ),
  },
];
