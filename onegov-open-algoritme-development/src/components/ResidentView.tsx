"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { EvidencePackage, Lang, SourceKind } from "@/lib/evidence/types";
import { factText, groupFacts, resolveTarget } from "@/lib/evidence/labels";
import { dutchRuleQuoted } from "@/lib/evidence/reason";
import { fmt, routes } from "@/lib/i18n";
import { buildTrace } from "@/lib/evidence/trace";
import { plainRuleFor } from "@/lib/plain-rules";
import { RESIDENT_VIEWS, type ResidentViewId } from "@/lib/url-state";
import { companionContextKey } from "@/lib/companion/context";
import { BasisChip, DemoChip, KindChip, ReviewChip } from "./Chips";
import { StartBlock } from "./StartBlock";
import { DutchMark } from "./DutchMark";
import { DecisionCanvas } from "./DecisionCanvas";
import { CompanionPanel } from "./CompanionPanel";
import { Glossary } from "./Glossary";

export type View = ResidentViewId;
const VIEWS: readonly View[] = RESIDENT_VIEWS;

export interface ResidentExtras {
  toelichting: (string | null)[];
  onderzoek: string;
}

/**
 * Which optional cloud features are configured server-side (never the keys).
 * `chat` names the provider the question would go to; null = AI off by
 * default with curated answers only.
 */
export interface CloudFlags {
  chat: "greenpt" | "custom" | null;
  /** Which speech-to-text provider records questions (null = no cloud recording). */
  stt: "greenpt" | "openrouter" | null;
  tts: boolean;
  /** GreenPT Metis checks the question and answer (only set when active). */
  metis?: boolean;
}

export function ResidentView({
  pkg,
  lang,
  t,
  extras,
  initialView,
  cloud = { chat: null, stt: null, tts: false },
  demo = false,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  extras: ResidentExtras;
  initialView: View;
  /** Optional AI/voice configuration (see README); safe defaults: all off. */
  cloud?: CloudFlags;
  /**
   * Demonstration annotations (?demo=1): chips, the FICTIEF stamp, the scenario
   * id, the fixture kicker and the start-fact counts. Off by default — they are
   * meta-labels about this prototype, not part of the resident's reading path.
   * The global shell banner and the "example letter" label stay in both modes.
   */
  demo?: boolean;
}) {
  const [view, setView] = useState<View>(initialView);
  const tabRefs = useRef<Record<View, HTMLButtonElement | null>>({
    overview: null,
    why: null,
    evidence: null,
    ask: null,
  });
  const r = t.resident;
  const child = pkg.outcomes[0]?.about ?? "";

  // Canvas → companion hand-off without setState-in-effect: the parent keeps
  // the submit function the panel exposes, and queues a question asked before
  // the panel was ever mounted.
  const companionSubmit = useRef<((q: string) => void) | null>(null);
  const pendingAsk = useRef<string | null>(null);
  const handleAsk = (q: string) => {
    select("ask");
    if (companionSubmit.current) companionSubmit.current(q);
    else pendingAsk.current = q;
  };
  const handleReady = (submit: (q: string) => void) => {
    companionSubmit.current = submit;
    if (pendingAsk.current) {
      submit(pendingAsk.current);
      pendingAsk.current = null;
    }
  };

  // keep ?view= in the URL so that switching language or sharing the link preserves the disclosure level
  const select = useCallback(
    (v: View, focus = false) => {
      setView(v);
      const url = new URL(window.location.href);
      url.searchParams.set("view", v);
      window.history.replaceState(null, "", url);
      if (focus) tabRefs.current[v]?.focus();
    },
    [],
  );

  const onKey = (e: React.KeyboardEvent) => {
    const i = VIEWS.indexOf(view);
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % VIEWS.length;
    else if (e.key === "ArrowLeft") n = (i + VIEWS.length - 1) % VIEWS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = VIEWS.length - 1;
    else return;
    e.preventDefault();
    select(VIEWS[n], true);
  };

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <p className="kicker">{r.kicker}</p>
        <h1 className="display text-[clamp(2rem,5vw,3.6rem)] measure !max-w-[22ch]"><DutchMark text={pkg.headline[lang]} lang={lang} dutch={[pkg.rules[0]?.scenarioTitle]} /></h1>
        {demo && (
          <div className="flex flex-wrap items-center gap-2" data-testid="demo-annotations">
            <DemoChip>{t.common.demoLabel}</DemoChip>
            <KindChip kind="starter_fixture" t={t} />
            <span className="text-sm text-ink-3">{pkg.scenarioId}</span>
          </div>
        )}
      </header>

      {/* specimen letter */}
      <section aria-labelledby="specimen-h" className="relative">
        <div className="sheet relative overflow-hidden p-6 sm:p-9">
          {demo && (
            <div aria-hidden="true" className="stamp" data-label={lang === "nl" ? "Fictief" : "Fictional"} />
          )}
          <p className="kicker">{r.specimen}</p>
          <div className="mt-4 grid gap-x-10 gap-y-4 lg:grid-cols-[14rem_1fr]">
            <dl className="space-y-1 text-sm text-ink-2">
              <dt className="sr-only">{r.specimenFrom}</dt>
              <dd className="font-semibold text-ink">{r.specimenFrom}</dd>
              <dd className="mono">{r.specimenRef}</dd>
            </dl>
            <div className="space-y-3">
              <h2 id="specimen-h" className="display-sm text-2xl">
                {pkg.decision.applies ? r.specimenTitle : r.specimenNoDecisionTitle}
              </h2>
              <p className="letter measure">
                {pkg.decision.applies ? fmt(r.specimenBody, { child }) : r.specimenNoDecisionBody}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* progressive disclosure */}
      <section aria-label={r.viewsLabel} className="space-y-6">
        <div>
          <div role="tablist" aria-label={r.viewsLabel} className="flex flex-wrap border-b-2 border-ink" onKeyDown={onKey}>
            {VIEWS.map((v, i) => (
              <button
                key={v}
                ref={(el) => {
                  tabRefs.current[v] = el;
                }}
                role="tab"
                id={`tab-${v}`}
                aria-selected={view === v}
                aria-controls={`panel-${v}`}
                tabIndex={view === v ? 0 : -1}
                className="tab"
                onClick={() => select(v)}
              >
                <span className="mono mr-2 text-ink-3">{i + 1}</span>
                {r.views[v]}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-3">{r.viewsHint}</p>
            <button type="button" className="btn btn-ghost btn-sm no-print" onClick={() => window.print()}>
              {t.common.print}
            </button>
          </div>
        </div>

        <div id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" hidden={view !== "overview"} className="print-panel">
          <Overview pkg={pkg} lang={lang} t={t} extras={extras} onWhy={() => select("why")} onSelect={select} demo={demo} />
        </div>
        <div id="panel-why" role="tabpanel" aria-labelledby="tab-why" hidden={view !== "why"} className="print-panel print:mt-10">
          <Why pkg={pkg} lang={lang} t={t} onEvidence={() => select("evidence")} />
        </div>
        <div id="panel-evidence" role="tabpanel" aria-labelledby="tab-evidence" hidden={view !== "evidence"} className="print-panel print:mt-10">
          <ResidentEvidence pkg={pkg} lang={lang} t={t} onAsk={handleAsk} />
        </div>
        <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask" hidden={view !== "ask"} className="print:mt-10">
          <CompanionPanel
            pkg={pkg}
            lang={lang}
            t={t}
            cloud={cloud}
            contextKey={companionContextKey({ mode: "case", lang, slug: pkg.slug })}
            onReady={handleReady}
          />
        </div>
      </section>

      <Glossary t={t} />

      <nav aria-label="Context" className="no-print flex flex-wrap gap-3 border-t border-rule pt-6">
        <Link href={routes.timeline(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          {r.links.timeline}
        </Link>
        <Link href={routes.problem(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          {r.links.problem}
        </Link>
        <Link href={routes.reviewer(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          {r.links.reviewer}
        </Link>
        <Link href={routes.help(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          {r.links.help}
        </Link>
      </nav>
    </div>
  );
}

/* =============================================================================== overview */
function Overview({
  pkg,
  lang,
  t,
  extras,
  onWhy,
  onSelect,
  demo,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  extras: ResidentExtras;
  onWhy: () => void;
  onSelect: (v: View) => void;
  demo: boolean;
}) {
  const o = t.resident.overview;
  const multi = pkg.outcomes.length > 1;
  const lanes: { id: "test" | "algo" | "muni"; s: "solid" | "dashed" | "dotted" }[] = [
    { id: "test", s: "solid" },
    { id: "algo", s: "dashed" },
    { id: "muni", s: "dotted" },
  ];
  return (
    <div className="space-y-14">
      <StartBlock pkg={pkg} lang={lang} t={t} onSelect={onSelect} demo={demo} />
      <section aria-labelledby="outcome-h" className="space-y-6">
        <h2 id="outcome-h" className="display-sm text-[1.9rem]">
          {o.outcomeTitle}
        </h2>
        {multi && <p className="font-semibold">{fmt(o.outcomeCount, { n: pkg.outcomes.length })}</p>}
        <ol className="space-y-6">
          {pkg.outcomes.map((out, i) => (
            <li key={out.id} className="sheet grid gap-6 border-l-[6px] border-l-ink p-6 sm:p-8 lg:grid-cols-[1fr_1.1fr]">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {multi && <span className="mono font-medium">#{i + 1}</span>}
                  {demo && (
                    <span className="chip" data-kind="starter_fixture">
                      {o.testOutput}
                    </span>
                  )}
                </div>
                <p className="display text-[clamp(1.5rem,3vw,2.1rem)] !leading-[1.1]">{out.term[lang]}</p>
                <p className="kicker normal-case !tracking-normal">{o.expected}</p>
                {multi && (
                  <p className="text-sm text-ink-2">
                    <strong>{out.about}</strong>
                  </p>
                )}
              </div>
              <div className="space-y-3">
                <p className="letter">
                  <DutchMark text={out.statement[lang]} lang={lang} dutch={[out.term.nl]} />
                </p>
                <div>
                  <p className="kicker mb-1">{o.meaningLabel}</p>
                  <p className="letter text-ink-2">{out.meaning[lang]}</p>
                </div>
                {extras.toelichting[i] && (
                  <div>
                    <p className="kicker mb-1">{o.toelichtingLabel}</p>
                    <p className="text-ink-2">{extras.toelichting[i]}</p>
                  </div>
                )}
                {out.holdersUnknown && <p className="text-sm font-semibold text-brick">{o.holdersUnknown}</p>}
                {out.underInvestigation && <p className="text-sm font-semibold text-brick">{extras.onderzoek || o.underInvestigation}</p>}
              </div>
              {out.indeterminate && (
                <div className="lg:col-span-2 border-2 border-ink bg-paper p-4" role="note">
                  <p className="font-semibold">{o.indeterminateTitle}</p>
                  <p className="mt-1 text-ink-2">{o.indeterminateText}</p>
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="role-h" className="space-y-6">
        <h2 id="role-h" className="display-sm text-[1.9rem]">
          {o.roleTitle}
        </h2>
        <ol className="grid gap-4 md:grid-cols-3 md:gap-0">
          {lanes.map((l, i) => (
            <li
              key={l.id}
              className="relative space-y-2 border-ink p-5 md:border-y-2 md:border-r-0 md:first:border-l-2 md:last:border-r-2"
              style={{ borderStyle: l.s, borderWidth: 2, background: l.id === "test" ? "var(--color-sheet)" : "transparent" }}
            >
              <span className="mono text-xs text-ink-3">{i + 1}</span>
              <p className="display-sm text-xl">{o.lanes[l.id].title}</p>
              <p className="text-ink-2">{o.lanes[l.id].text}</p>
              <p className="chip" data-kind={l.id === "test" ? "starter_fixture" : l.id === "algo" ? "unavailable" : "future"}>
                {o.laneStatus[l.id]}
              </p>
            </li>
          ))}
        </ol>
        <div className="border-l-4 border-ink pl-5">
          <p className="font-semibold">{o.differenceTitle}</p>
          <p className="measure mt-1 text-ink-2">{o.difference}</p>
        </div>
      </section>

      <section aria-labelledby="conseq-h" className="space-y-4">
        <h2 id="conseq-h" className="display-sm text-[1.9rem]">
          {o.conseqTitle}
        </h2>
        {pkg.decision.applies ? (
          <ul className="space-y-3">
            {pkg.outcomes.map((out) => (
              <li key={out.id} className="letter measure">
                {multi && <strong>{out.about}: </strong>}
                {out.consequence?.[lang]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="measure text-ink-2">{pkg.decision.reasonNotApplicable?.[lang] ?? o.conseqNone}</p>
        )}
        {demo && <KindChip kind="fictional_decision" t={t} />}
      </section>

      <section aria-labelledby="next-h" className="space-y-4">
        <h2 id="next-h" className="display-sm text-[1.9rem]">
          {o.nextTitle}
        </h2>
        <p className="text-ink-2">{o.nextLede}</p>
        <ul className="rule-t">
          {(
            [
              ["agree", null],
              ["wrong", "correct"],
              ["question", "question"],
              ["review", "review"],
              ["objection", "objection"],
            ] as const
          ).map(([k, path]) => (
            <li key={k} className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-4">
              <div className="measure space-y-2">
                <p>{o.next[k]}</p>
                {k === "objection" && (
                  <p className="small text-ink-2">
                    {t.problem.objectionGeneral}
                    {pkg.domain === "gezag" && ` ${t.problem.objectionGezagCaveat}`}
                  </p>
                )}
              </div>
              {path && (
                <Link href={`${routes.problem(lang, pkg.slug)}?path=${path}`} className="font-semibold whitespace-nowrap no-print">
                  {t.problem.paths[path].title} →
                </Link>
              )}
            </li>
          ))}
        </ul>
        <div className="no-print flex flex-wrap gap-3 pt-2">
          <Link href={routes.problem(lang, pkg.slug)} className="btn">
            {o.wrongCta}
          </Link>
          <button type="button" className="btn btn-ghost" onClick={onWhy}>
            {o.deeper} →
          </button>
        </div>
      </section>

      <AwbBlock t={t} onSelect={onSelect} />
    </div>
  );
}

/**
 * The legal framing (W1). The questions behind art. 3:46/3:47 Awb are used as
 * navigation, never as a compliance claim: each one moves to the place on this
 * page where that answer lives. No sentence here says the text satisfies the
 * articles — that wording is deliberate (pinned by tests/awb-framing.test.ts).
 */
export function AwbBlock({ t, onSelect }: { t: Dict; onSelect: (v: View) => void }) {
  const a = t.resident.awb;
  const go = (id: string, view?: View) => {
    if (view) onSelect(view);
    // let the tab paint before scrolling to its heading
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 0);
  };
  const rows: { key: "outcome" | "data" | "rule" | "action"; id: string; view?: View }[] = [
    { key: "outcome", id: "outcome-h" },
    { key: "data", id: "why-step-1", view: "why" },
    { key: "rule", id: "why-step-2", view: "why" },
    { key: "action", id: "next-h" },
  ];
  return (
    <section className="awb-block" aria-labelledby="awb-title" data-testid="awb-block">
      <p className="kicker">{a.kicker}</p>
      <h2 id="awb-title" className="display-sm text-[1.55rem]">
        {a.title}
      </h2>
      <p className="measure text-ink-2">{a.intro}</p>
      <ol className="awb-questions">
        {rows.map((row, i) => {
          const q = a.q[row.key];
          return (
            <li key={row.key}>
              <button
                type="button"
                className="awb-q"
                onClick={() => go(row.id, row.view)}
                data-awb={row.key}
                aria-label={`${q.label} — ${q.target}`}
              >
                <span className="mono awb-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="awb-q-label">{q.label}</span>
                <span className="awb-q-target" aria-hidden="true">
                  {q.target} →
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="awb-notes">
        <div>
          <p className="kicker">{a.positionTitle}</p>
          <p className="measure">{a.position}</p>
        </div>
        <div>
          <p className="kicker">{a.noteTitle}</p>
          <p className="measure text-ink-2">{a.note}</p>
        </div>
      </div>
    </section>
  );
}

/* =============================================================================== why */
function Why({ pkg, lang, t, onEvidence }: { pkg: EvidencePackage; lang: Lang; t: Dict; onEvidence: () => void }) {
  const w = t.resident.why;
  const groups = groupFacts(pkg.facts);
  const untranslated = lang === "en" && pkg.facts.some((f) => !f.translated);
  const rule = pkg.rules[0];
  const plain = rule ? plainRuleFor(rule.textNl) : null;
  const src = pkg.sources.find((s) => s.id === "src-rule");
  return (
    <div className="space-y-12">
      <div className="space-y-2">
        <h2 className="display-sm text-[1.9rem]">{w.title}</h2>
        <p className="measure text-ink-2">{w.lede}</p>
      </div>

      {/*
        The "why" in one generated sentence. Two templates: the curated cases cite
        the rule and the case data; the 290 uncurated cases only name the rule the
        test case is filed under and its expected outcome (src/lib/evidence/reason.ts).
      */}
      <section aria-labelledby="reason-h" className="reason-sentence">
        <p className="kicker" id="reason-h">
          {w.reasonKicker}
        </p>
        <p className="letter measure" data-testid="reason-sentence">
          <DutchMark
            text={pkg.reasonSentence[lang]}
            lang={lang}
            dutch={[dutchRuleQuoted(pkg.rules[0]), pkg.outcomes[0]?.term.nl]}
          />
        </p>
        <p className="small">
          <a href="#glossary">{t.resident.glossary.title} ↓</a>
        </p>
      </section>

      

      <ol className="space-y-0">
        {/* step 1 */}
        <li className="grid gap-4 border-l-2 border-ink pb-10 pl-6 sm:pl-8">
          <div className="space-y-1" id="why-step-1">
            <h3 className="display-sm text-2xl">{w.step1}</h3>
            <p className="max-w-prose text-ink-2">{w.step1Note}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="chip" data-kind="starter_fixture">
                {w.statedBadge}
              </span>
              <span className="chip" data-tone="alert">
                {w.notVerified}
              </span>
              <span className="chip" data-tone="alert">
                {w.notDecisive}
              </span>
            </div>
          </div>
          {untranslated && <p className="text-sm font-semibold">{w.translationNote}</p>}
          <div className="grid gap-5 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g.person ?? "_rel"} className="sheet p-4">
                <p className="kicker mb-2">{g.person ? fmt(w.factsFor, { person: g.person }) : w.factsOther}</p>
                <ul className="space-y-2">
                  {g.facts.map((f) => (
                    <li key={f.id} className="leading-snug">
                      <span className="inline-flex flex-wrap items-baseline gap-2">
                        <span lang={lang === "en" && !f.translated ? "nl" : undefined}>{factText(f, lang)}</span>
                        {lang === "en" && !f.translated && (
                          <span className="chip" data-tone="quiet">
                            {t.common.originalDutch}
                          </span>
                        )}
                      </span>
                      <details className="mt-0.5">
                        <summary className="mono cursor-pointer text-ink-3">
                          {w.sourceFileNote.replace(/:$/, "")} · {fmt(w.factLineRef, { line: String(f.sourceLine ?? "") })}
                        </summary>
                        <p className="mono pre mt-1 border-l-2 border-rule pl-3 text-ink-2" lang={lang === "en" ? "nl" : undefined}>
                          {f.sourceStep}
                        </p>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </li>

        {/* gap */}
        <li className="relative -ml-px border-l-2 border-dashed border-brick py-1 pb-10 pl-6 sm:pl-8" aria-label={w.stepGap}>
          <p className="flex flex-wrap items-center gap-3 font-semibold text-brick">
            <KindChip kind="unavailable" t={t} /> {w.stepGap}
          </p>
        </li>

        {/* step 2 */}
        <li className="grid gap-3 border-l-2 border-ink pb-10 pl-6 sm:pl-8">
          <h3 className="display-sm text-2xl" id="why-step-2">{w.step2}</h3>
          <p className="max-w-prose text-ink-2">{w.step2Note}</p>
          {rule && (
            <blockquote className="sheet space-y-2 p-5">
              {lang === "nl" || rule.translated ? (
                <p className="letter">{lang === "nl" ? rule.textNl : rule.glossEn}</p>
              ) : (
                <>
                  <p lang="nl" className="letter">
                    {rule.textNl}
                  </p>
                  <p className="text-sm font-semibold text-ink-2">{t.common.originalDutch}</p>
                </>
              )}
              {lang === "en" && rule.translated && (
                <>
                  <p className="text-xs text-ink-3">{w.step2Gloss}</p>
                  <p lang="nl" className="mono pre text-ink-3">
                    {rule.textNl}
                  </p>
                </>
              )}
              {plain && (
                <div className="space-y-1 border-t border-rule pt-3" data-plain-rule>
                  <p className="text-xs font-semibold text-ink-2">{t.common.plainRuleLabel}</p>
                  <p lang={lang} className="text-ink-2">
                    {lang === "nl" ? plain.nl : plain.en}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <KindChip kind="public_rule_spec" t={t} />
                <span className="chip" data-tone="alert">
                  {t.common.notExecuted}
                </span>
                {src?.url && (
                  <a href={src.url} target="_blank" rel="noreferrer" className="mono">
                    {src.location} · {src.version} ↗
                  </a>
                )}
              </div>
            </blockquote>
          )}
        </li>

        {/* step 3 */}
        <li className="grid gap-3 border-l-2 border-ink pl-6 sm:pl-8">
          <h3 className="display-sm text-2xl">{w.step3}</h3>
          <p className="max-w-prose text-ink-2">{w.step3Note}</p>
          <ul className="space-y-2">
            {pkg.outcomes.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3">
                <span className="chip" data-kind="starter_fixture">
                  {t.outcomeLabels[o.type]}
                </span>
                <span>
                  <DutchMark text={o.statement[lang]} lang={lang} dutch={[o.term.nl]} />
                </span>
              </li>
            ))}
          </ul>
        </li>
      </ol>

      {pkg.tensions.length > 0 && (
        <section aria-labelledby="tension-h" className="space-y-3 border-2 border-brick bg-sheet p-6">
          <h3 id="tension-h" className="display-sm text-2xl text-brick">
            {w.tensionTitle}
          </h3>
          <p className="text-sm text-ink-2">{w.tensionHint}</p>
          {pkg.tensions.map((x) => (
            <div key={x.id} className="space-y-1">
              <p className="font-semibold">{x.title[lang]}</p>
              <p className="measure">{x.text[lang]}</p>
            </div>
          ))}
        </section>
      )}

      <div className="grid gap-10 md:grid-cols-2">
        <section aria-labelledby="unk-h" className="space-y-3">
          <h3 id="unk-h" className="display-sm text-2xl">
            {w.unknownsTitle}
          </h3>
          <ul className="list-disc space-y-2 pl-5 marker:text-ink-3">
            {pkg.unknowns.map((u, i) => (
              <li key={i}>{u[lang]}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="lim-h" className="space-y-3">
          <h3 id="lim-h" className="display-sm text-2xl">
            {w.limitsTitle}
          </h3>
          <ul className="list-disc space-y-2 pl-5 marker:text-ink-3">
            {pkg.limitations.map((u, i) => (
              <li key={i}>{u[lang]}</li>
            ))}
          </ul>
        </section>
      </div>

      <button type="button" className="btn no-print" onClick={onEvidence}>
        {w.toEvidence} →
      </button>
    </div>
  );
}

/* =============================================================================== evidence */
/** The evidence tab (sources, claims, register section, export). Exported for
 * reuse by other domain views; `lede` lets a domain supply its own wording. */
/**
 * The provenance trace as a table a resident can read, plus the JSON download.
 * The table and the export come from the same builder, so they cannot disagree.
 */
export function TraceTable({ pkg, lang, t }: { pkg: EvidencePackage; lang: Lang; t: Dict }) {
  const e = t.resident.evidence;
  const trace = buildTrace(pkg);
  return (
    <section aria-labelledby="trace-h" className="space-y-4 border-t-2 border-ink pt-6">
      <div className="space-y-2">
        <h2 id="trace-h" className="display-sm text-[1.6rem]">
          {e.traceTitle}
        </h2>
        <p className="measure text-ink-2">{e.traceLede}</p>
      </div>
      <table className="w-full border-collapse text-sm" data-testid="trace-table">
        <thead>
          <tr className="border-b border-ink text-left">
            <th scope="col" className="py-2 pr-3 font-semibold">
              {e.traceColStep}
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              {e.traceColBasis}
            </th>
            <th scope="col" className="py-2 font-semibold">
              {e.traceColWhat}
            </th>
          </tr>
        </thead>
        <tbody>
          {trace.steps.map((step) => (
            <tr key={step.id} className="border-b border-rule align-top" data-basis={step.basis}>
              <th scope="row" className="py-3 pr-3 text-left font-semibold">
                <span className="mono mr-2 text-ink-3">{step.index}</span>
                {step.title[lang]}
              </th>
              <td className="py-3 pr-3">
                <span className="chip" data-tone={step.basis === "absent" ? "alert" : step.basis === "derived_by_besluitlens" ? "warn" : "ok"}>
                  {e.traceBasis[step.basis]}
                </span>
              </td>
              <td className="py-3 text-ink-2">
                <DutchMark text={step.detail[lang]} lang={lang} dutch={[dutchRuleQuoted(pkg.rules[0]), pkg.outcomes[0]?.term.nl]} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-3">
        <a className="btn btn-ghost btn-sm" href={routes.trace(pkg.slug)} download>
          {e.traceDownload}
        </a>
        <span className="text-sm text-ink-3 measure">{e.traceNote}</span>
      </div>
    </section>
  );
}

export function ResidentEvidence({
  pkg,
  lang,
  t,
  onAsk,
  lede,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  onAsk: (question: string) => void;
  lede?: string;
}) {
  const e = t.resident.evidence;
  const linkLabel = (type: keyof typeof e.linkTypes) => e.linkTypes[type];
  return (
    <div className="space-y-14">
      <div className="space-y-2">
        <h2 className="display-sm text-[1.9rem]">{e.title}</h2>
        <p className="measure text-ink-2">{lede ?? e.lede}</p>
        <p className="text-sm text-ink-3">{t.basisHelp}</p>
      </div>

      <DecisionCanvas pkg={pkg} lang={lang} t={t} onAsk={onAsk} />

      {/* Provenance trace (W5): seven steps, each labelled with where it comes from. */}
      <TraceTable pkg={pkg} lang={lang} t={t} />

      <section aria-labelledby="src-h" className="space-y-4">
        <h3 id="src-h" className="display-sm text-2xl">
          {e.sourcesTitle}
        </h3>
        <div className="overflow-x-auto">
          <table className="ledger min-w-[44rem]">
            <thead>
              <tr>
                <th scope="col">{t.common.source}</th>
                <th scope="col">{e.sourceVersionTitle}</th>
              </tr>
            </thead>
            <tbody>
              {pkg.sources.map((s) => (
                <tr key={s.id}>
                  <td className="max-w-[34rem] space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <KindChip kind={s.kind} t={t} />
                    </div>
                    {/* a title that is the same in both languages is untranslated Dutch (e.g. the register name) */}
                    <p className="font-semibold" lang={lang === "en" && s.title.en === s.title.nl ? "nl" : undefined}>
                      {s.title[lang]}
                    </p>
                    <p className="text-sm text-ink-2">{s.note[lang]}</p>
                    {s.url && (
                      <a href={s.url} target="_blank" rel="noreferrer" className="mono break-all text-[0.8rem]">
                        {e.openSource} ↗ <span className="sr-only">({t.common.external})</span>
                      </a>
                    )}
                  </td>
                  <td className="mono space-y-1 text-[0.78rem] text-ink-2">
                    {s.version && <p>{s.version}</p>}
                    {s.location && <p className="break-all">{s.location}</p>}
                    {s.retrieved && (
                      <p>
                        {e.retrieved}: {s.retrieved}
                      </p>
                    )}
                    {s.licence && (
                      <p>
                        {e.licence}: {s.licence}
                      </p>
                    )}
                    {!s.version && !s.location && !s.licence && <p>—</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="claims-h" className="space-y-4">
        <h3 id="claims-h" className="display-sm text-2xl">
          {e.claimsTitle}
        </h3>
        <ol className="rule-t">
          {pkg.claims.map((c) => (
            <li key={c.id} className="border-b border-rule py-4">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-start gap-3">
                  <span className="min-w-0 flex-1 basis-80 font-semibold leading-snug">
                    <DutchMark text={c.text[lang]} lang={lang} dutch={pkg.outcomes.map((o) => o.term.nl)} />
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <BasisChip basis={c.basis} t={t} />
                    <ReviewChip status={c.reviewStatus} t={t} />
                  </span>
                </summary>
                <div className="mt-4 grid gap-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <p className="kicker">{e.linksLabel}</p>
                    <ul className="space-y-2 text-sm">
                      {c.links.map((l, i) => {
                        const tg = resolveTarget(pkg, l.to, lang);
                        return (
                          <li key={i} className="flex flex-wrap items-baseline gap-2">
                            <span className="mono text-ink-3">{linkLabel(l.type)}</span>
                            {tg.kind !== "claim" && tg.kind !== "fact" ? <KindChip kind={tg.kind as SourceKind} t={t} title={false} /> : null}
                            <span>{tg.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div className="space-y-3 text-sm">
                    {c.missing.length > 0 && (
                      <div>
                        <p className="kicker">{e.missingLabel}</p>
                        <ul className="list-disc pl-5">
                          {c.missing.map((m, i) => (
                            <li key={i}>{m[lang]}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {c.limitations.length > 0 && (
                      <div>
                        <p className="kicker">{e.limitLabel}</p>
                        <ul className="list-disc pl-5">
                          {c.limitations.map((m, i) => (
                            <li key={i}>{m[lang]}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="reg-h" className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h3 id="reg-h" className="display-sm text-2xl">
            {e.registerTitle}
          </h3>
          <p className="text-sm text-ink-2">{e.registerNote}</p>
        </div>
        <div className="space-y-4 text-sm">
          <div>
            <p className="kicker mb-1">{e.registerJust}</p>
            <ul className="list-disc pl-5">
              {pkg.algorithmRole.registerLinkJustifiedFor.map((x) => (
                <li key={x.nl}>{x[lang]}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="kicker mb-1 text-brick">{e.registerNot}</p>
            <ul className="list-disc pl-5">
              {pkg.algorithmRole.registerLinkNotJustifiedFor.map((x) => (
                <li key={x.nl}>{x[lang]}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="tags-h" className="space-y-2">
        <h3 id="tags-h" className="display-sm text-2xl">
          {e.tagsTitle}
        </h3>
        <p className="text-ink-2">{pkg.fixtureTags.tags.length ? fmt(e.tagsText, { tags: pkg.fixtureTags.tags.join(", ") }) : e.tagsNone}</p>
      </section>

      <section aria-labelledby="exp-h" className="no-print space-y-3 border-t-2 border-ink pt-6">
        <h3 id="exp-h" className="display-sm text-2xl">
          {e.exportTitle}
        </h3>
        <p className="measure text-sm text-ink-2">{e.exportText}</p>
        <p className="mono text-ink-3">{pkg.packageId}</p>
        <div className="flex flex-wrap gap-3">
          <a className="btn btn-ghost btn-sm" href={routes.api(pkg.slug)} target="_blank" rel="noreferrer">
            {e.exportJson} ↗
          </a>
          <a className="btn btn-sm" href={`${routes.api(pkg.slug)}?download=1`} download>
            {e.exportDownload}
          </a>
        </div>
      </section>
    </div>
  );
}
