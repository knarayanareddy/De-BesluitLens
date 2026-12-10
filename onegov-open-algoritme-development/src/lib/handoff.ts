/**
 * Demo handoff sheet: a user-selected summary the resident can preview,
 * print or download. It is built locally, always carries a DEMO stamp, and
 * there is no send step anywhere in the app (asserted by tests).
 *
 * Pure text builder so tests can verify section selection, the stamp, and
 * that no fabricated case numbers / recipients / deadlines appear.
 */
import type { Dict } from "@/lib/dict/nl";
import type { EvidencePackage, Lang } from "@/lib/evidence/types";

export interface HandoffSelection {
  summary: boolean;
  question: boolean;
  evidence: boolean;
  unknowns: boolean;
}

export const EMPTY_SELECTION: HandoffSelection = {
  summary: false,
  question: false,
  evidence: false,
  unknowns: false,
};

export function selectionCount(sel: HandoffSelection): number {
  return Object.values(sel).filter(Boolean).length;
}

export interface HandoffInput {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  sel: HandoffSelection;
  /** The resident's prepared question text, if any. */
  question?: string;
  /** Override for deterministic tests; defaults to today's date. */
  date?: string;
}

const RULE = "=".repeat(56);

export function buildHandoff({ pkg, lang, t, sel, question, date }: HandoffInput): string {
  const h = t.help.handoff;
  const today = date ?? new Date().toISOString().slice(0, 10);
  const lines: string[] = [];
  lines.push(h.stamp);
  lines.push(RULE);
  lines.push(h.generated.replace("{date}", today));
  lines.push("");
  lines.push(h.intro);
  lines.push("");

  if (sel.summary) {
    lines.push(`## ${h.sections.summary}`);
    lines.push(pkg.headline[lang]);
    lines.push(pkg.summary[lang]);
    lines.push("");
    lines.push(
      pkg.outcomes.map((o) => `- ${o.term[lang]}`).join("\n") || t.compare.noOutcomes,
    );
    lines.push("");
  }

  if (sel.question) {
    lines.push(`## ${h.sections.question}`);
    const questionEmpty = pkg.domain === "zorgtoeslag" ? t.zorg.handoffQuestionEmpty : h.questionEmpty;
    lines.push(question && question.trim() ? question.trim() : questionEmpty);
    lines.push("");
  }

  if (sel.evidence) {
    lines.push(`## ${h.sections.evidence}`);
    const sources = pkg.sources;
    if (sources.length === 0) {
      lines.push(h.noSources);
    } else {
      for (const s of sources) lines.push(`- ${s.title[lang]} · ${s.version} · ${s.url}`);
    }
    lines.push("");
    lines.push(t.resident.evidence.claimsTitle);
    for (const c of pkg.claims.slice(0, 6)) lines.push(`- ${c.text[lang]}`);
    lines.push("");
  }

  if (sel.unknowns) {
    lines.push(`## ${h.sections.unknowns}`);
    if (pkg.unknowns.length === 0) {
      lines.push(h.noUnknowns);
    } else {
      for (const u of pkg.unknowns) lines.push(`- ${u[lang]}`);
    }
    lines.push("");
  }

  lines.push(RULE);
  lines.push(h.stamp);
  return lines.filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
}
