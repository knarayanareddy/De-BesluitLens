"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { Lang, OutcomeType } from "@/lib/evidence/types";
import { matchesTagFilter } from "@/lib/library";
import { fmt, routes } from "@/lib/i18n";

export interface LibEntry {
  id: string;
  slug: string;
  feature: string;
  title: string;
  tags: string[];
  /** absent for domains without the Gezag perspective rendering */
  perspective?: "minderjarige" | "meerderjarige";
  /** defaults to "gezag" */
  domain?: "gezag" | "zorgtoeslag";
  outcomeTypes: OutcomeType[];
  outcomeCount: number;
  curated: boolean;
}

const PAGE = 40;

export function LibraryView({ entries, lang, t }: { entries: LibEntry[]; lang: Lang; t: Dict }) {
  const l = t.library;
  // The title counts RvIG test cases only; the Zorgtoeslag entry is another domain.
  const rvigCount = entries.filter((e) => (e.domain ?? "gezag") === "gezag").length;
  const [outcome, setOutcome] = useState<string>("");
  const [persp, setPersp] = useState<string>("");
  const [tagged, setTagged] = useState<string>("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (!outcome || e.outcomeTypes.includes(outcome as OutcomeType)) &&
        (!persp || e.perspective === persp) &&
        matchesTagFilter(e.tags, tagged) &&
        (!needle || e.title.toLowerCase().includes(needle) || e.feature.toLowerCase().includes(needle) || e.id.toLowerCase().includes(needle)),
    );
  }, [entries, outcome, persp, tagged, q]);

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setLimit(PAGE);
  };

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <p className="kicker">{l.kicker}</p>
        <h1 className="display text-[clamp(2rem,5vw,3.4rem)] measure !max-w-[22ch]">{fmt(l.title, { n: rvigCount })}</h1>
        <p className="letter measure text-ink-2">{l.lede}</p>
      </header>

      <form role="search" className="grid gap-4 md:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
        <div>
          <label htmlFor="f-out" className="kicker block mb-1">
            {l.filterOutcome}
          </label>
          <select id="f-out" value={outcome} onChange={(e) => reset(setOutcome)(e.target.value)}>
            <option value="">{t.common.all}</option>
            {(Object.keys(t.outcomeLabels) as OutcomeType[]).map((k) => (
              <option key={k} value={k}>
                {t.outcomeLabels[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-per" className="kicker block mb-1">
            {l.filterPerspective}
          </label>
          <select id="f-per" value={persp} onChange={(e) => reset(setPersp)(e.target.value)}>
            <option value="">{t.common.all}</option>
            <option value="minderjarige">{l.perspective.minderjarige}</option>
            <option value="meerderjarige">{l.perspective.meerderjarige}</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-tag" className="kicker block mb-1">
            {l.filterTags}
          </label>
          <select id="f-tag" value={tagged} onChange={(e) => reset(setTagged)(e.target.value)}>
            <option value="">{t.common.all}</option>
            <option value="tagged">skip-verify / to-do</option>
            <option value="untagged">—</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-q" className="kicker block mb-1">
            {l.search}
          </label>
          <input id="f-q" type="search" value={q} onChange={(e) => reset(setQ)(e.target.value)} />
        </div>
      </form>

      <p role="status" aria-live="polite" className="mono text-ink-3">
        {fmt(l.count, { shown: shown.length, n: entries.length })}
      </p>

      {shown.length === 0 ? (
        <p>{l.empty}</p>
      ) : (
        <ol className="rule-t">
          {shown.slice(0, limit).map((e) => (
            <li key={e.id} className="grid gap-x-6 gap-y-2 border-b border-rule py-4 md:grid-cols-[1fr_16rem_9rem]">
              <div className="space-y-1">
                <p lang="nl" className="font-semibold leading-snug">
                  {e.title}
                </p>
                <p lang="nl" className="mono text-[0.75rem] text-ink-3">
                  {e.id} · {e.feature}
                </p>
              </div>
              <div className="flex flex-wrap content-start gap-1.5">
                {e.outcomeTypes.map((o) => (
                  <span key={o} className="chip" data-kind="starter_fixture">
                    {t.outcomeLabels[o]}
                  </span>
                ))}
                {e.outcomeCount > 1 && <span className="chip" data-tone="quiet">{fmt(l.outcomesN, { n: e.outcomeCount })}</span>}
                {e.tags.length > 0 && (
                  <span className="chip" data-tone="alert" title={l.tagWarn}>
                    {e.tags.join(" · ")}
                  </span>
                )}
                {e.domain && <span className="chip" data-tone="quiet">{t.domains[e.domain]}</span>}
                {e.curated && <span className="chip" data-tone="ok">{l.curated}</span>}
              </div>
              <div className="md:text-right">
                <Link href={routes.resident(lang, e.slug)} className="btn btn-ghost btn-sm">
                  {l.openPackage}
                </Link>
              </div>
            </li>
          ))}
        </ol>
      )}

      {shown.length > limit && (
        <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>
          {l.page} ({shown.length - limit})
        </button>
      )}
    </div>
  );
}
