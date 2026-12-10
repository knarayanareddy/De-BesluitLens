"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { L10n, Lang } from "@/lib/evidence/types";
import { AS_OF, HUMAN_ASSESSMENT, NO_FIELD_YET, SNAPSHOT, draftMessage, runChecks, summarize, type RegRecord, type RegStatus } from "@/lib/registration";
import { r08ProposalBlock } from "@/lib/gap-delta";
import { GapDelta } from "./GapDelta";
import { copyText, downloadText, loadLocal, saveLocal } from "@/lib/browser";
import { useHydrated } from "@/lib/hydration";
import { fmt, routes } from "@/lib/i18n";
import { DemoChip } from "./Chips";
import { ModelSuggestion, suggestionFor } from "./ModelSuggestion";

type Judgement = "unassessed" | "gap" | "fine";
const GLYPH: Record<RegStatus, string> = { ok: "✓", ontbreekt: "✕", aandacht: "!", handmatig: "?" };

function StatusChip({ s, t }: { s: RegStatus; t: Dict }) {
  const tone = s === "ok" ? "ok" : s === "ontbreekt" ? "alert" : "quiet";
  return (
    <span className="chip" data-tone={tone} style={s === "aandacht" ? { borderStyle: "dashed" } : s === "handmatig" ? { borderStyle: "dotted" } : undefined}>
      <span aria-hidden="true">{GLYPH[s]}</span> {t.owner.status[s]}
    </span>
  );
}

export interface CaseLink {
  slug: string;
  headline: L10n;
  justified: L10n[];
  notJustified: L10n[];
}

export function OwnerView(props: { lang: Lang; t: Dict; caseLink: CaseLink }) {
  const hydrated = useHydrated();
  // Stored judgements become *initial* state of the inner view after hydration
  // (never a setState inside an effect).
  const initialJudge = hydrated ? (loadLocal<Record<string, Judgement>>("owner:judgements") ?? {}) : {};
  return <OwnerViewInner key={hydrated ? "local" : "ssr"} {...props} initialJudge={initialJudge} />;
}

function OwnerViewInner({ lang, t, caseLink, initialJudge }: { lang: Lang; t: Dict; caseLink: CaseLink; initialJudge: Record<string, Judgement> }) {
  const o = t.owner;
  const [objection, setObjection] = useState(false);
  const [decisions, setDecisions] = useState(false);
  const [judge, setJudge] = useState<Record<string, Judgement>>(initialJudge);
  const [override, setOverride] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const setJ = (id: string, v: Judgement) => {
    const n = { ...judge, [id]: v };
    setJudge(n);
    saveLocal("owner:judgements", n);
    setOverride(null);
  };

  const record: RegRecord = useMemo(() => {
    const r: RegRecord = { ...SNAPSHOT.record };
    if (objection) r.objection_procedure = "<p>(what-if)</p>";
    if (decisions) r.decision_making_process = "<p>(what-if)</p>";
    return r;
  }, [objection, decisions]);

  const findings = useMemo(() => {
    const confirmed = HUMAN_ASSESSMENT.filter((h) => h.relatesTo && judge[h.id] === "gap").map((h) => h.relatesTo as string);
    return runChecks(record, AS_OF, confirmed);
  }, [record, judge]);
  const counts = summarize(findings);
  // The "before" sentence for R08: what the resident page tells someone who
  // disagrees with a real decision (art. 6:7 Awb footnote, resident copy).
  const before = t.resident.overview.next.objection;
  const generated = useMemo(() => {
    const base = draftMessage(findings, lang, SNAPSHOT.record);
    // With the objection what-if on, the draft carries the proposal: the same
    // before/after and skeleton the panel shows. Still local, still unsent.
    return objection ? `${base}\n\n${r08ProposalBlock(lang, before)}` : base;
  }, [findings, lang, objection, before]);
  const draft = override ?? generated;
  const whatIf = objection || decisions;

  return (
    <div className="space-y-14">
      <header className="space-y-4">
        <p className="kicker">{o.kicker}</p>
        <h1 className="display text-[clamp(2rem,5vw,3.4rem)] measure !max-w-[24ch]">{o.title}</h1>
        <p className="letter measure text-ink-2">{o.lede}</p>
        <p className="measure border-l-4 border-ink pl-4 text-sm text-ink-2">{o.notStandard}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip" data-kind="public_register_metadata">
            {t.kinds.public_register_metadata.label}
          </span>
          <span className="chip" data-kind="local_execution">
            {t.kinds.local_execution.label}
          </span>
        </div>
      </header>

      <section aria-label={o.registration} className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <dl className="sheet grid gap-x-6 gap-y-2 p-5 text-sm sm:grid-cols-[9rem_1fr]">
          <dt className="kicker">{o.registration}</dt>
          <dd className="font-semibold">
            <span lang={lang === "en" ? "nl" : undefined}>{SNAPSHOT.record.name}</span> ·{" "}
            <span lang={lang === "en" ? "nl" : undefined}>{SNAPSHOT.record.organization}</span> · LARS {SNAPSHOT.record.lars}
          </dd>
          <dt className="kicker">{o.snapshot}</dt>
          <dd className="mono">
            {SNAPSHOT.retrieved} · sha256 {SNAPSHOT.sha256.slice(0, 12)}…
          </dd>
          <dt className="kicker">{o.assessedOn}</dt>
          <dd>
            <span className="mono">{AS_OF}</span> — <span className="text-ink-2">{o.assessedNote}</span>
          </dd>
          <dd className="sm:col-span-2">
            <a href={SNAPSHOT.page} target="_blank" rel="noreferrer">
              {o.registerSource} ↗
            </a>
          </dd>
        </dl>
        <div className="space-y-3">
          <p className="font-semibold" aria-live="polite">
            {fmt(o.summary, { ok: counts.ok.length, ontbreekt: counts.ontbreekt.length, aandacht: counts.aandacht.length, handmatig: counts.handmatig.length })}
          </p>
          <ol className="grid grid-cols-6 gap-1.5 sm:grid-cols-11" aria-label={o.presenceTitle}>
            {findings.map((f) => (
              <li key={f.id}>
                <a
                  href={`#chk-${f.id}`}
                  title={`${f.id}: ${o.statusLong[f.status]}`}
                  className="mono flex h-11 items-center justify-center text-[0.72rem] font-medium no-underline"
                  style={{
                    color: "var(--color-ink)",
                    border: `2px ${f.status === "aandacht" ? "dashed" : f.status === "handmatig" ? "dotted" : "solid"} var(--color-ink)`,
                    background:
                      f.status === "ok"
                        ? "var(--color-paper-3)"
                        : f.status === "ontbreekt"
                          ? "repeating-linear-gradient(45deg, rgb(152 48 25 / .35) 0 3px, transparent 3px 7px)"
                          : "var(--color-sheet)",
                  }}
                >
                  {f.id}
                  <span className="sr-only"> {o.statusLong[f.status]}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* what-if */}
      <section aria-labelledby="wi-h" className="space-y-3 border-2 border-ink bg-paper-2 p-5">
        <h2 id="wi-h" className="display-sm flex flex-wrap items-center gap-3 text-2xl">
          {o.whatIfTitle} <DemoChip>{lang === "nl" ? "simulatie" : "simulation"}</DemoChip>
        </h2>
        <p className="text-sm text-ink-2">{o.whatIfLede}</p>
        <div className="grid gap-2 md:grid-cols-2">
          <label className="choice !p-3">
            <input type="checkbox" checked={objection} onChange={() => setObjection(!objection)} />
            <span>{o.whatIfObjection}</span>
          </label>
          <label className="choice !p-3">
            <input type="checkbox" checked={decisions} onChange={() => setDecisions(!decisions)} />
            <span>{o.whatIfDecisions}</span>
          </label>
        </div>
        {whatIf && (
          <p className="flex flex-wrap items-center gap-3 font-semibold">
            <DemoChip>{o.whatIfActive}</DemoChip>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => (setObjection(false), setDecisions(false))}>
              {o.whatIfReset}
            </button>
          </p>
        )}
      </section>

      {/* one gap, before and after: R08 only, tied to the objection what-if (W6) */}
      <GapDelta lang={lang} t={t} before={before} on={objection} onToggle={setObjection} />

      {/* presence checks */}
      <section aria-labelledby="pc-h" className="space-y-4">
        <div className="space-y-1">
          <h2 id="pc-h" className="display-sm text-[1.9rem]">
            {o.presenceTitle}
          </h2>
          <p className="text-ink-2">{o.presenceLede}</p>
        </div>
        <ol className="rule-t">
          {findings.map((f) => (
            <li key={f.id} id={`chk-${f.id}`} className="border-b border-rule py-4">
              <div className="grid gap-x-6 gap-y-2 md:grid-cols-[3.5rem_1fr_12rem]">
                <span className="mono text-lg font-medium">{f.id}</span>
                <div className="space-y-1">
                  <p className="font-semibold">{f.question[lang]}</p>
                  {/* a message that is the same in both languages is untranslated register text */}
                  <p className="text-ink-2" lang={lang === "en" && f.message.en === f.message.nl ? "nl" : undefined}>
                    {f.message[lang]}
                  </p>
                  <ModelSuggestion item={suggestionFor(SNAPSHOT.record.lars, f.id)} s={o.modelSuggestion} lang={lang} />
                  <p className="mono text-[0.75rem] text-ink-3">
                    {o.fieldsLooked}: {f.fields.join(", ")}
                  </p>
                  <details>
                    <summary className="mono cursor-pointer text-[0.78rem] text-ink-2">{o.sourceEvidence}</summary>
                    <div className="mt-2 space-y-3">
                      {f.evidence.map((ev) => (
                        <div key={ev.field}>
                          <p className="kicker">
                            {ev.label[lang]} <span className="normal-case">({ev.field})</span>
                          </p>
                          <p lang="nl" className="pre max-h-44 overflow-auto border-l-2 border-rule pl-3 text-sm text-ink-2">
                            {ev.text ? ev.text.slice(0, 900) + (ev.text.length > 900 ? "…" : "") : o.emptyField}
                          </p>
                        </div>
                      ))}
                    </div>
                  </details>
                </div>
                <div className="md:text-right">
                  <StatusChip s={f.status} t={t} />
                  <p className="mt-1 text-xs text-ink-3">{o.statusLong[f.status]}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-sm text-ink-3">{o.createDtNote}</p>
      </section>

      {/* human assessment */}
      <section aria-labelledby="ha-h" className="space-y-4">
        <div className="space-y-1">
          <h2 id="ha-h" className="display-sm flex flex-wrap items-center gap-3 text-[1.9rem]">
            {o.humanTitle}
          </h2>
          <p className="text-ink-2">{o.humanLede}</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {HUMAN_ASSESSMENT.map((h) => (
            <fieldset key={h.id} className="fieldset-reset sheet space-y-3 p-5">
              <legend className="sr-only">{h.title[lang]}</legend>
              <h3 className="display-sm text-lg">{h.title[lang]}</h3>
              <p className="text-sm text-ink-2">{h.text[lang]}</p>
              <p className="mono text-[0.75rem] text-ink-3">{h.fields.join(", ")}</p>
              <div className="space-y-1.5">
                <p className="kicker">{o.humanAssessLabel}</p>
                {(["unassessed", "gap", "fine"] as const).map((v) => (
                  <label key={v} className="flex items-center gap-2 text-sm">
                    <input type="radio" name={`h-${h.id}`} checked={(judge[h.id] ?? "unassessed") === v} onChange={() => setJ(h.id, v)} />
                    {o.human[v]}
                  </label>
                ))}
              </div>
              <DemoChip>{lang === "nl" ? "lokaal oordeel" : "local judgement"}</DemoChip>
            </fieldset>
          ))}
        </div>
      </section>

      {/* draft */}
      <section aria-labelledby="dr-h" className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="dr-h" className="display-sm text-[1.9rem]">
            {o.draftTitle}
          </h2>
          <DemoChip>{o.notSent}</DemoChip>
        </div>
        <p className="text-ink-2">{o.draftLede}</p>
        <label htmlFor="owner-draft" className="kicker block">
          {o.draftLabel}
        </label>
        <textarea id="owner-draft" rows={16} className="mono" value={draft} onChange={(e) => setOverride(e.target.value)} />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const ok = await copyText(draft);
              setCopied(ok);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {t.common.copy}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => downloadText(`besluitlens-register-melding-${lang}.txt`, draft)}>
            {o.downloadDraft}
          </button>
          {override !== null && (
            <button type="button" className="btn btn-ghost" onClick={() => setOverride(null)}>
              {t.problem.regenerate}
            </button>
          )}
          <span role="status" className="text-sm font-semibold">
            {copied ? t.common.copied : ""}
          </span>
        </div>
      </section>

      {/* case link */}
      <section aria-labelledby="cl-h" className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <h2 id="cl-h" className="display-sm text-2xl">
            {o.caseLinkTitle}
          </h2>
          <p className="text-ink-2">{fmt(o.caseLinkLede, { headline: caseLink.headline[lang] })}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {caseLink.justified.map((x) => (
              <li key={x.nl}>{x[lang]}</li>
            ))}
          </ul>
          <p className="kicker text-brick">{o.caseLinkNot}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {caseLink.notJustified.map((x) => (
              <li key={x.nl}>{x[lang]}</li>
            ))}
          </ul>
          <p className="text-sm text-ink-3">{t.resident.evidence.registerNote}</p>
          <Link href={routes.resident(lang, caseLink.slug, "evidence")} className="btn btn-ghost btn-sm">
            {t.common.roles.resident} →
          </Link>
        </div>
        <div className="space-y-3">
          <h2 className="display-sm text-2xl">{o.noFieldTitle}</h2>
          <p className="text-ink-2">{o.noFieldLede}</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {NO_FIELD_YET.map((x, i) => (
              <li key={i}>{x[lang]}</li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="par-h" className="space-y-2 border-t-2 border-ink pt-5">
        <h2 id="par-h" className="font-bold">
          {o.parityTitle}
        </h2>
        <p className="measure text-sm text-ink-2">{o.parityOk}</p>
      </section>
    </div>
  );
}
