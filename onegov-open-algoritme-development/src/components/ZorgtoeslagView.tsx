"use client";

/**
 * Resident journey for the Zorgtoeslag (healthcare allowance) example.
 *
 * A domain-specific shell around the shared tab machinery, the shared evidence
 * tab (ResidentEvidence) and the shared companion. Everything Gezag-specific
 * (specimen RvIG letter, outcome lanes, wizard links) is deliberately absent:
 * unsupported parts are simply not offered here, and the notice section states
 * the mandatory fictional disclaimer.
 */

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { EvidencePackage, Lang } from "@/lib/evidence/types";
import { routes } from "@/lib/i18n";
import { RESIDENT_VIEWS, type ResidentViewId } from "@/lib/url-state";
import { companionContextKey } from "@/lib/companion/context";
import { DemoChip, KindChip } from "./Chips";
import { ResidentEvidence, type CloudFlags, type View } from "./ResidentView";
import { CompanionPanel } from "./CompanionPanel";

const VIEWS: readonly View[] = RESIDENT_VIEWS;

export function ZorgtoeslagView({
  pkg,
  lang,
  t,
  initialView,
  cloud = { chat: null, stt: null, tts: false },
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  initialView: View;
  /** Optional AI/voice configuration (see README); safe defaults: all off. */
  cloud?: CloudFlags;
}) {
  const [view, setView] = useState<View>(initialView);
  const tabRefs = useRef<Record<View, HTMLButtonElement | null>>({
    overview: null,
    why: null,
    evidence: null,
    ask: null,
  });
  const r = t.resident;
  const z = t.zorg;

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

  const select = useCallback((v: View, focus = false) => {
    setView(v);
    const url = new URL(window.location.href);
    url.searchParams.set("view", v);
    window.history.replaceState(null, "", url);
    if (focus) tabRefs.current[v]?.focus();
  }, []);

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
        <p className="kicker">{z.kicker}</p>
        <h1 className="display text-[clamp(2rem,5vw,3.6rem)] measure !max-w-[22ch]">{pkg.headline[lang]}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <DemoChip>{t.common.demoLabel}</DemoChip>
          <KindChip kind="fictional_decision" t={t} />
          <span className="text-sm text-ink-3">{pkg.slug}</span>
        </div>
      </header>

      {/* fictional notice — the specimen for this domain */}
      <section aria-labelledby="notice-h" className="relative">
        <div className="sheet relative overflow-hidden p-6 sm:p-9">
          <div aria-hidden="true" className="stamp" data-label={lang === "nl" ? "Fictief" : "Fictional"} />
          <p className="kicker">{z.notice.kicker}</p>
          <div className="mt-4 space-y-4">
            <h2 id="notice-h" className="display-sm text-2xl">
              {pkg.decision.title[lang]}
            </h2>
            <p className="letter measure">{pkg.summary[lang]}</p>
            <ul className="space-y-2">
              {pkg.facts.map((f) => (
                <li key={f.id} className="flex flex-wrap items-baseline gap-3">
                  <KindChip kind="fictional_decision" t={t} title={false} />
                  <span className="letter">{lang === "nl" ? f.textNl : f.textEn}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-ink-3">{z.notice.note}</p>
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

        <div id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" hidden={view !== "overview"} className="print:block">
          <ZorgOverview pkg={pkg} lang={lang} t={t} onWhy={() => select("why")} onEvidence={() => select("evidence")} />
        </div>
        <div id="panel-why" role="tabpanel" aria-labelledby="tab-why" hidden={view !== "why"} className="print:mt-10 print:block">
          <ZorgWhy pkg={pkg} lang={lang} t={t} onEvidence={() => select("evidence")} />
        </div>
        <div id="panel-evidence" role="tabpanel" aria-labelledby="tab-evidence" hidden={view !== "evidence"} className="print:mt-10 print:block">
          <ResidentEvidence pkg={pkg} lang={lang} t={t} onAsk={handleAsk} lede={z.evidenceLede} />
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

      {/* No timeline (no events) and no Gezag objection wizard for this domain:
       * those parts are not offered rather than faked. */}
      <nav aria-label="Context" className="no-print flex flex-wrap gap-3 border-t border-rule pt-6">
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

function ZorgOverview({
  pkg,
  lang,
  t,
  onWhy,
  onEvidence,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  onWhy: () => void;
  onEvidence: () => void;
}) {
  const z = t.zorg.overview;
  return (
    <div className="space-y-10">
      <p className="start-boundary" role="note">
        {z.banner}
      </p>

      <section aria-labelledby="stated-h" className="space-y-4">
        <h2 id="stated-h" className="display-sm text-[1.9rem]">
          {z.statedTitle}
        </h2>
        <ul className="space-y-3">
          {pkg.facts.map((f) => (
            <li key={f.id} className="sheet p-5">
              <p className="letter">{lang === "nl" ? f.textNl : f.textEn}</p>
              <p className="mt-2 text-sm text-ink-3">
                {t.common.source}: {pkg.sources.find((s) => s.id === f.sourceId)?.title[lang] ?? "—"}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="stage-h" className="space-y-3">
        <h2 id="stage-h" className="display-sm text-[1.9rem]">
          {z.stageTitle}
        </h2>
        <p className="measure text-ink-2">{z.stage}</p>
      </section>

      <section aria-labelledby="noamount-h" className="border-2 border-ink bg-sheet p-5" role="note">
        <h2 id="noamount-h" className="display-sm text-xl">
          {z.noAmountTitle}
        </h2>
        <p className="mt-2 measure text-ink-2">{z.noAmount}</p>
      </section>

      <section aria-labelledby="check-h" className="space-y-3 border-t-2 border-ink pt-6">
        <h2 id="check-h" className="display-sm text-[1.9rem]">
          {z.checkTitle}
        </h2>
        <p className="measure text-ink-2">{z.checkNote}</p>
        <div className="flex flex-wrap gap-3">
          <a className="btn btn-ghost btn-sm" href="https://www.toeslagen.nl/" target="_blank" rel="noopener noreferrer">
            toeslagen.nl ↗
          </a>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onEvidence}>
            {z.toEvidence}
          </button>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn" onClick={onWhy}>
          {z.toWhy}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onEvidence}>
          {z.toEvidence}
        </button>
      </div>
    </div>
  );
}

/* =============================================================================== why */

function ZorgWhy({
  pkg,
  lang,
  t,
  onEvidence,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  onEvidence: () => void;
}) {
  const z = t.zorg.why;
  const finalSrc = pkg.sources.find((s) => s.id === "src-final");
  const handbookSrc = pkg.sources.find((s) => s.id === "src-handboek");
  const registerSrc = pkg.sources.find((s) => s.id === "src-register");
  return (
    <div className="space-y-10">
      <h2 className="display-sm text-[1.9rem]">{z.title}</h2>

      <section aria-labelledby="adv-h" className="space-y-3">
        <h3 id="adv-h" className="display-sm text-2xl">
          {z.advanceTitle}
        </h3>
        <p className="measure text-ink-2">{z.advance}</p>
        {finalSrc?.url && (
          <a href={finalSrc.url} target="_blank" rel="noreferrer" className="mono break-all text-[0.85rem]">
            {finalSrc.title[lang]} ↗ <span className="sr-only">({t.common.external})</span>
          </a>
        )}
      </section>

      <section aria-labelledby="reg-h" className="space-y-3">
        <h3 id="reg-h" className="display-sm text-2xl">
          {z.registerTitle}
        </h3>
        <p className="measure text-ink-2">{z.registerNote}</p>
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <p className="kicker mb-1">{t.resident.evidence.registerJust}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {pkg.algorithmRole.registerLinkJustifiedFor.map((x) => (
                <li key={x.nl}>{x[lang]}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="kicker mb-1 text-brick">{t.resident.evidence.registerNot}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {pkg.algorithmRole.registerLinkNotJustifiedFor.map((x) => (
                <li key={x.nl}>{x[lang]}</li>
              ))}
            </ul>
          </div>
        </div>
        {registerSrc?.url && (
          <a href={registerSrc.url} target="_blank" rel="noreferrer" className="mono break-all text-[0.85rem]">
            {registerSrc.title[lang]} ↗ <span className="sr-only">({t.common.external})</span>
          </a>
        )}
      </section>

      <section aria-labelledby="trace-h" className="space-y-3 border-l-4 border-brick pl-5">
        <h3 id="trace-h" className="display-sm text-2xl">
          {z.traceTitle}
        </h3>
        <p className="measure text-ink-2">{z.traceNote}</p>
        <p className="text-sm text-ink-3">{pkg.algorithmRole.statement[lang]}</p>
      </section>

      <section aria-labelledby="rights-h" className="space-y-3">
        <h3 id="rights-h" className="display-sm text-2xl">
          {z.rightsTitle}
        </h3>
        <p className="measure text-ink-2">{z.rightsNote}</p>
        {handbookSrc?.url && (
          <a href={handbookSrc.url} target="_blank" rel="noreferrer" className="mono break-all text-[0.85rem]">
            {handbookSrc.title[lang]} ↗ <span className="sr-only">({t.common.external})</span>
          </a>
        )}
      </section>

      <div className="grid gap-10 md:grid-cols-2">
        <section aria-labelledby="unk-h" className="space-y-3">
          <h3 id="unk-h" className="display-sm text-2xl">
            {z.unknownsTitle}
          </h3>
          <ul className="list-disc space-y-2 pl-5 marker:text-ink-3">
            {pkg.unknowns.map((u, i) => (
              <li key={i}>{u[lang]}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="lim-h" className="space-y-3">
          <h3 id="lim-h" className="display-sm text-2xl">
            {z.limitsTitle}
          </h3>
          <ul className="list-disc space-y-2 pl-5 marker:text-ink-3">
            {pkg.limitations.map((u, i) => (
              <li key={i}>{u[lang]}</li>
            ))}
          </ul>
        </section>
      </div>

      <button type="button" className="btn no-print" onClick={onEvidence}>
        {z.toEvidence}
      </button>
    </div>
  );
}
