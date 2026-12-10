"use client";
/**
 * Help & next steps: three distinct real-world paths (digital-service help,
 * asking the responsible organisation, legal assistance), verified official
 * links, and a selective demo handoff sheet — previewed locally, printable,
 * downloadable. There is no send step anywhere in this component.
 */
import { useState } from "react";
import Link from "next/link";
import type { EvidencePackage, Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { routes } from "@/lib/i18n";
import { OFFICIAL_LINKS } from "@/lib/help-links";
import { downloadText, loadLocal } from "@/lib/browser";
import { buildHandoff, EMPTY_SELECTION, selectionCount, type HandoffSelection } from "@/lib/handoff";
import type { Saved } from "@/components/ProblemWizard";

const SECTION_KEYS: (keyof HandoffSelection)[] = ["summary", "question", "evidence", "unknowns"];

export function HelpView({ pkg, lang, t }: { pkg: EvidencePackage; lang: Lang; t: Dict }) {
  const h = t.help;
  const [sel, setSel] = useState<HandoffSelection>({ ...EMPTY_SELECTION, summary: true, unknowns: true });
  const [date] = useState(() => new Date().toISOString().slice(0, 10));
  const saved = typeof window !== "undefined" ? loadLocal<Saved>(`problem:${pkg.slug}`) : null;
  const question = saved?.draft || saved?.text || "";

  const sheet = selectionCount(sel) > 0 ? buildHandoff({ pkg, lang, t, sel, question, date }) : null;

  return (
    <div className="help-page">
      <p className="kicker">{h.kicker}</p>
      <h1 className="display text-[clamp(1.8rem,4vw,3rem)] measure">{h.title}</h1>
      <p className="measure">{h.lede}</p>

      <ol className="help-paths">
        {h.paths.map((path, i) => (
          <li className="sheet help-path" key={path.title}>
            <p className="kicker">{h.pathLabels[i]}</p>
            <h2 className="display-sm text-2xl">{path.title}</h2>
            <p className="measure">{path.text}</p>
            <p className="small">{pkg.domain === "zorgtoeslag" && i === 1 ? t.zorg.helpOrganisationNote : path.note}</p>
            {i === 2 && (
              <p className="small">
                {t.problem.objectionGeneral}
                {pkg.domain === "gezag" && ` ${t.problem.objectionGezagCaveat}`}
              </p>
            )}
          </li>
        ))}
      </ol>

      <section aria-labelledby="official-title" className="space-y-2">
        <h2 id="official-title" className="display-sm text-2xl">
          {h.officialTitle}
        </h2>
        <p className="small">{h.officialNote}</p>
        <ul className="start-ctas">
          {OFFICIAL_LINKS.filter((link) => !link.domain || link.domain === pkg.domain).map((link) => (
            <li key={link.id}>
              <a className="btn btn-ghost btn-sm" href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label[lang]}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="handoff-title" className="handoff">
        <h2 id="handoff-title" className="display-sm text-2xl">
          {h.handoff.title}
        </h2>
        <p className="measure">{h.handoff.lede}</p>
        <fieldset className="handoff-pick">
          <legend className="kicker">{h.handoff.include}</legend>
          {SECTION_KEYS.map((key) => (
            <label key={key} className="handoff-check">
              <input
                type="checkbox"
                checked={sel[key]}
                onChange={(e) => setSel((prev) => ({ ...prev, [key]: e.target.checked }))}
              />
              <span>{h.handoff.sections[key]}</span>
            </label>
          ))}
        </fieldset>

        {sheet === null ? (
          <p className="small" role="status">
            {h.handoff.empty}
          </p>
        ) : (
          <>
            <p className="kicker">{h.handoff.preview}</p>
            {/* date + locally stored question differ from the server render on purpose */}
            <pre className="pre handoff-sheet" tabIndex={0} suppressHydrationWarning>
              {sheet}
            </pre>
            <div className="start-ctas">
              <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
                {h.handoff.print}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => downloadText(`besluitlens-handoff-${pkg.slug}.txt`, sheet)}
              >
                {h.handoff.download}
              </button>
            </div>
          </>
        )}
      </section>

      <p className="start-ctas">
        <Link className="btn" href={routes.resident(lang, pkg.slug)}>
          {h.close}
        </Link>
      </p>
    </div>
  );
}
