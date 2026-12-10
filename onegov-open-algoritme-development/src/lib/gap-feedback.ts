/**
 * Package-level gap feedback: a LOCAL, UNSENT draft derived only from what a
 * demo package demonstrably does NOT supply.
 *
 * Hard rules (independent review of PR #13):
 * - wording says "not supplied in this package", never "the agency/register
 *   lacks this" — we have no evidence about what an agency holds;
 * - derived structurally from package absences (no local execution, unverified
 *   facts, no outcome, open unknowns), not from any register content;
 * - explicitly separate from register field-presence checks and from
 *   substantive human audit;
 * - nothing is ever sent; no owner has seen or approved anything.
 */
import type { EvidencePackage, L10n } from "@/lib/evidence/types";

export interface PackageGap {
  id: string;
  title: L10n;
  /** package evidence for the absence: ids that exist in THIS package */
  evidence: L10n;
  evidenceIds: string[];
  unknown: L10n;
  /** suggested question the package's owner could answer */
  question: L10n;
}

const L = (nl: string, en: string): L10n => ({ nl, en });

/** Derive the gaps from structural absences in the package itself. */
export function buildPackageGaps(pkg: EvidencePackage): PackageGap[] {
  const gaps: PackageGap[] = [];

  const hasLocalExecution = pkg.sources.some((s) => s.kind === "local_execution");
  const traceSource = pkg.sources.find((s) => s.kind === "unavailable");
  if (!hasLocalExecution && traceSource) {
    gaps.push({
      id: "gap-execution-trace",
      title: L(
        "Individueel uitvoeringsspoor",
        "Individual execution trace",
      ),
      evidence: L(
        `Niet geleverd in dit pakket: de bron ‘${traceSource.id}’ staat op ‘niet beschikbaar’ en er is geen bron van soort local_execution. Er is dus geen waargenomen stappenverloop om te tonen — dit zegt niets over wat een organisatie wél bewaart.`,
        `Not supplied in this package: source ‘${traceSource.id}’ is marked unavailable and there is no source of kind local_execution. There is no observed step sequence to show — this says nothing about what an organisation does retain.`,
      ),
      evidenceIds: [traceSource.id, ...pkg.capabilities.filter((c) => c.status === "unavailable").map((c) => c.id)],
      unknown: L(
        "Welke stappen een echte uitvoering zou doorlopen, en of die ergens zijn vastgelegd.",
        "Which steps a real execution would pass through, and whether those are recorded anywhere.",
      ),
      question: L(
        "Kunt u voor dit algoritme beschrijven waar een individueel uitvoeringsspoor zou bestaan en wat daarin staat — zonder dit pakket te wijzigen?",
        "Can you describe, for this algorithm, where an individual execution trace would exist and what it contains — without changing this package?",
      ),
    });
  }

  const unverified = pkg.facts.filter((f) => !f.verified);
  if (unverified.length > 0) {
    gaps.push({
      id: "gap-verified-inputs",
      title: L("Geverifieerde gegevens voor het geval", "Verified inputs for the case"),
      evidence: L(
        `Niet geleverd in dit pakket: ${unverified.length} gegeven/feiten staan op verified=false (status ${unverified[0].status}). Ze zijn gesteld in de bron, niet gecontroleerd.`,
        `Not supplied in this package: ${unverified.length} facts carry verified=false (status ${unverified[0].status}). They are stated in the source, not checked.`,
      ),
      evidenceIds: unverified.map((f) => f.id),
      unknown: L(
        "Of de gestelde gegevens in een echt proces kloppen of zouden worden gecorrigeerd.",
        "Whether the stated inputs are correct in a real process or would be corrected.",
      ),
      question: L(
        "Welke controle op invoergegevens bestaat er in het echte proces, en hoe zou een correctie daar zichtbaar worden?",
        "What input verification exists in the real process, and how would a correction become visible there?",
      ),
    });
  }

  if (pkg.outcomes.length === 0) {
    const claim = pkg.claims.find((c) => c.type === "boundary") ?? pkg.claims[0];
    gaps.push({
      id: "gap-determination",
      title: L("Definitieve vaststelling of bedrag", "Definitive determination or amount"),
      evidence: L(
        `Niet geleverd in dit pakket: outcomes is leeg en er is geen enkele berekening. Het pakket stelt alleen wat de voorbeeldbron zegt; de grens staat bij claim ${claim?.id ?? "—"}.`,
        `Not supplied in this package: outcomes is empty and no calculation exists. The package only states what the fictional source says; the boundary is stated in claim ${claim?.id ?? "—"}.`,
      ),
      evidenceIds: claim ? [claim.id] : [],
      unknown: L(
        "Wat een definitieve berekening voor dit geval zou opleveren — en of die klopt.",
        "What a definitive calculation would produce for this case — and whether it is correct.",
      ),
      question: L(
        "Welke uitkomst zou een definitieve berekening in het echte proces tonen, en welke gegevens bepalen die?",
        "What outcome would a definitive calculation show in the real process, and which inputs determine it?",
      ),
    });
  }

  if (pkg.unknowns.length > 0) {
    gaps.push({
      id: "gap-open-unknowns",
      title: L("Open vragen in dit pakket", "Open questions in this package"),
      evidence: L(
        `Niet geleverd in dit pakket: ${pkg.unknowns.length} expliciete ‘wat niet vaststaat’-items staan in het pakket (onbekenden). Ze zijn hier benoemd, niet beantwoord.`,
        `Not supplied in this package: ${pkg.unknowns.length} explicit “what is not established” items sit in the package (unknowns). They are named here, not answered.`,
      ),
      evidenceIds: [],
      unknown: pkg.unknowns.map((u) => u.nl).join(" · ") ? L(
        pkg.unknowns.map((u) => u.nl).join(" · "),
        pkg.unknowns.map((u) => u.en).join(" · "),
      ) : L("—", "—"),
      question: L(
        "Welke van deze onzekerheden kunt u met openbare, controleerbare informatie dichtten — zonder dit pakket als casus te behandelen?",
        "Which of these uncertainties can you close with public, verifiable information — without treating this package as a case?",
      ),
    });
  }

  return gaps;
}

/** Render the editable, unsent draft text (bilingual headings come from the dict). */
export function renderGapDraft(
  pkg: EvidencePackage,
  lang: "nl" | "en",
  chrome: { stamp: string; evidenceLabel: string; unknownLabel: string; questionLabel: string; footer: string; notSent: string },
): string {
  const gaps = buildPackageGaps(pkg);
  const lines: string[] = [];
  lines.push(chrome.stamp);
  lines.push("=".repeat(56));
  lines.push(`Package: ${pkg.slug} (${pkg.domain})`);
  lines.push("");
  lines.push(
    lang === "nl"
      ? "Dit concept beschrijft wat IN DIT PAKKET niet is geleverd. Het beweert niet dat een organisatie of registratie iets mist."
      : "This draft describes what IS NOT SUPPLIED IN THIS PACKAGE. It does not claim that an organisation or registration lacks anything.",
  );
  lines.push("");
  for (const g of gaps) {
    lines.push(`## ${g.title[lang]}`);
    lines.push(`${chrome.evidenceLabel}: ${g.evidence[lang]}`);
    if (g.evidenceIds.length) lines.push(`IDs: ${g.evidenceIds.join(", ")}`);
    lines.push(`${chrome.unknownLabel}: ${g.unknown[lang]}`);
    lines.push(`${chrome.questionLabel}: ${g.question[lang]}`);
    lines.push("");
  }
  lines.push(chrome.footer);
  lines.push(chrome.notSent);
  return lines.join("\n");
}
