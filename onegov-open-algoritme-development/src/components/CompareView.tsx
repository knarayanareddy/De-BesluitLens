"use client";
/**
 * Side-by-side comparison of two existing fixtures, always labelled as two
 * separate examples: no counterfactual wording, no implication that the RvIG
 * algorithm was run or that data was changed.
 */
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { EvidencePackage, Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { fmt, routes } from "@/lib/i18n";

export interface CompareEntry {
  slug: string;
  title: string;
  curated: boolean;
  /** absent for domains without the Gezag perspective rendering */
  perspective?: string;
}

export function CompareView({
  lang,
  t,
  a,
  b,
  entries,
}: {
  lang: Lang;
  t: Dict;
  a: EvidencePackage;
  b: EvidencePackage | null;
  entries: CompareEntry[];
}) {
  const router = useRouter();
  const c = t.compare;
  const entryFor = (slug: string) => entries.find((e) => e.slug === slug);

  const select = (which: "a" | "b", value: string) => {
    const nextA = which === "a" ? value : a.slug;
    const nextB = which === "b" ? value : (b?.slug ?? "");
    router.push(routes.compare(lang, nextA, nextB));
  };

  return (
    <div className="compare-page">
      <p className="kicker">{c.kicker}</p>
      <h1 className="display text-[clamp(1.8rem,4vw,3rem)] measure">{c.title}</h1>
      <p className="measure">{c.lede}</p>
      <p className="start-boundary" role="note">
        {c.disclaimer}
      </p>

      <div className="compare-picks">
        <p>
          <label className="kicker" htmlFor="compare-a">
            {c.pickA}
          </label>
          <select id="compare-a" className="companion-input" value={a.slug} onChange={(e) => select("a", e.target.value)}>
            {entries.map((e) => (
              <option key={e.slug} value={e.slug} lang={lang === "en" ? "nl" : undefined}>
                {e.title}
              </option>
            ))}
          </select>
        </p>
        <p>
          <label className="kicker" htmlFor="compare-b">
            {c.pickB}
          </label>
          <select
            id="compare-b"
            className="companion-input"
            value={b?.slug ?? ""}
            onChange={(e) => select("b", e.target.value)}
          >
            <option value="">{c.same}</option>
            {entries.map((e) => (
              <option key={e.slug} value={e.slug} lang={lang === "en" ? "nl" : undefined}>
                {e.title}
              </option>
            ))}
          </select>
        </p>
      </div>

      {!b ? (
        <p role="status">{c.same}</p>
      ) : (
        <>
          {a.slug === b.slug && (
            <p role="status" className="small">
              {c.same}
            </p>
          )}
          <div className="compare-grid">
            <CompareColumn lang={lang} t={t} pkg={a} entry={entryFor(a.slug)} />
            <CompareColumn lang={lang} t={t} pkg={b} entry={entryFor(b.slug)} />
          </div>
          {a.domain !== b.domain && (
            <p className="small" role="note">
              {c.crossDomain}
            </p>
          )}
          <p className="small">{c.notComparable}</p>
        </>
      )}
    </div>
  );
}

function CompareColumn({
  lang,
  t,
  pkg,
  entry,
}: {
  lang: Lang;
  t: Dict;
  pkg: EvidencePackage;
  entry?: CompareEntry;
}) {
  const c = t.compare;
  const rule = pkg.rules[0];
  const sourceKinds = Array.from(new Set(pkg.sources.map((s) => s.kind))).join(", ");
  const rows: [string, string][] = [
    [c.rows.headline, pkg.headline[lang]],
    [c.rows.domain, t.domains[pkg.domain]],
    [
      c.rows.outcomes,
      pkg.outcomes.map((o) => o.term[lang]).join(", ") || c.noOutcomes,
    ],
    [c.rows.facts, fmt(c.factsN, { n: String(pkg.facts.length) })],
    [c.rows.unknowns, fmt(c.unknownsN, { n: String(pkg.unknowns.length) })],
    [c.rows.rule, rule ? (lang === "nl" ? rule.textNl : rule.glossEn) : "—"],
    [c.rows.sourceKinds, sourceKinds || "—"],
    [c.rows.algorithmRole, c.modes[pkg.algorithmRole.mode]],
    [c.rows.perspective, entry?.perspective ?? "—"],
    [c.rows.curated, entry?.curated ? "✓" : "—"],
  ];
  return (
    <section className="sheet compare-col" aria-label={pkg.headline[lang]}>
      <h2 className="display-sm text-2xl">{pkg.headline[lang]}</h2>
      <p className="small">{pkg.summary[lang]}</p>
      <dl className="canvas-meta">
        {rows.map(([label, value]) => (
          <div key={label} className="compare-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="start-ctas">
        <Link className="btn btn-ghost btn-sm" href={routes.resident(lang, pkg.slug)}>
          {c.open}
        </Link>
      </p>
    </section>
  );
}
