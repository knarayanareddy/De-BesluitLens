"use client";

import { useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { EvidencePackage, Lang, TimelineState } from "@/lib/evidence/types";
import { TIMELINE_STATES } from "@/lib/url-state";
import { routes } from "@/lib/i18n";
import { DemoChip } from "./Chips";
import { DutchMark } from "./DutchMark";

const STATES: readonly TimelineState[] = TIMELINE_STATES;
const BORDER: Record<TimelineState, string> = {
  events: "solid",
  none: "solid",
  disconnected: "dashed",
  unavailable: "dotted",
  unknown: "double",
};

export function TimelineView({ pkg, lang, t, initialState = "events" }: { pkg: EvidencePackage; lang: Lang; t: Dict; initialState?: TimelineState }) {
  const [state, setState] = useState<TimelineState>(initialState);
  const tl = t.timeline;

  const choose = (s: TimelineState) => {
    setState(s);
    const url = new URL(window.location.href);
    url.searchParams.set("state", s);
    window.history.replaceState(null, "", url);
  };

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <p className="kicker"><DutchMark text={pkg.headline[lang]} lang={lang} dutch={[pkg.rules[0]?.scenarioTitle]} /></p>
        <h1 className="display text-[clamp(2rem,5vw,3.4rem)]">{tl.title}</h1>
        <p className="letter measure text-ink-2">{tl.lede}</p>
        <div className="flex flex-wrap gap-2">
          <DemoChip>{tl.banner}</DemoChip>
          <span className="chip" data-kind="synthetic_event">
            {t.kinds.synthetic_event.label}
          </span>
        </div>
      </header>

      <fieldset className="fieldset-reset space-y-3 no-print">
        <legend className="kicker mb-1">{tl.stateLabel}</legend>
        <p className="text-sm text-ink-2">{tl.stateHint}</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {STATES.map((s) => (
            <label key={s} className="choice !p-3">
              <input type="radio" name="tl-state" value={s} checked={state === s} onChange={() => choose(s)} />
              <span className="font-semibold leading-tight">{tl.states[s].label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div role="status" aria-live="polite" className="sr-only">
        {tl.states[state].label}: {tl.states[state].help}
      </div>

      {state === "events" ? (
        <section aria-label={tl.title} className="space-y-4">
          <p className="mono text-ink-3">{tl.period}</p>
          <ol className="rule-t">
            {pkg.events.map((ev) => (
              <li key={ev.id} className="grid gap-x-6 gap-y-2 border-b border-rule py-5 md:grid-cols-[8.5rem_1fr]">
                <div className="space-y-1.5">
                  <p className="mono text-base font-medium">{ev.at}</p>
                  <span className="chip" data-kind="synthetic_event">
                    {tl.simulated}
                  </span>
                </div>
                <div className="space-y-2">
                  <h2 className="display-sm text-[1.3rem]">{ev.title[lang]}</h2>
                  <p className="text-ink-2">{ev.detail[lang]}</p>
                  <p className="text-sm text-ink-3">
                    {tl.actor}: {ev.actor[lang]}
                  </p>
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold">
                      {tl.canShow} / {tl.cannotShow}
                    </summary>
                    <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div className="border-l-4 border-pine pl-3">
                        <dt className="kicker">{tl.canShow}</dt>
                        <dd>{ev.canShow[lang]}</dd>
                      </div>
                      <div className="border-l-4 border-brick pl-3">
                        <dt className="kicker">{tl.cannotShow}</dt>
                        <dd>{ev.cannotShow[lang]}</dd>
                      </div>
                    </dl>
                  </details>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section
          aria-label={tl.states[state].label}
          className="space-y-4 p-8"
          style={{ border: `3px ${BORDER[state]} var(--color-ink)`, background: "var(--color-sheet)" }}
        >
          <p className="kicker">{tl.states[state].label}</p>
          <p className="display-sm text-2xl measure">{tl.states[state].help}</p>
          {state === "unavailable" && (
            <div className="space-y-1">
              <button type="button" className="btn" onClick={() => choose("events")}>
                {tl.retry}
              </button>
              <p className="text-sm text-ink-3">{tl.retryNote}</p>
            </div>
          )}
          {state === "disconnected" && (
            <div className="space-y-1">
              <button type="button" className="btn" aria-disabled="true" disabled>
                {lang === "nl" ? "Koppelen" : "Connect"}
              </button>
              <p className="text-sm text-ink-3">{tl.connectUnavailable}</p>
            </div>
          )}
        </section>
      )}

      <section className="border-l-4 border-ink pl-5" aria-labelledby="np-h">
        <h2 id="np-h" className="font-semibold">
          {tl.notProofTitle}
        </h2>
        <p className="measure mt-1 text-ink-2">{tl.notProof}</p>
        <p className="mt-2 text-sm text-ink-3">{tl.future}</p>
      </section>

      <nav className="no-print flex flex-wrap gap-3">
        <Link href={routes.resident(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          ← {t.common.roles.resident}
        </Link>
        <Link href={routes.platform(lang)} className="btn btn-ghost btn-sm">
          {t.common.nav.platform}
        </Link>
      </nav>
    </div>
  );
}
