"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { Claim, EvidencePackage, Lang, ReviewStatus, SourceKind } from "@/lib/evidence/types";
import { claimTitle, factText, resolveTarget } from "@/lib/evidence/labels";
import { downloadText, loadLocal, removeLocal, saveLocal } from "@/lib/browser";
import { useHydrated } from "@/lib/hydration";
import { routes } from "@/lib/i18n";
import { BasisChip, DemoChip, KindChip, ReviewChip } from "./Chips";
import { DutchMark } from "./DutchMark";
import { CompanionPanel } from "./CompanionPanel";
import type { CloudFlags } from "./ResidentView";

type Action = "flag" | "check" | "domain" | "reset";
interface Entry {
  id: string;
  claimId: string;
  action: Action;
  note: string;
  at: string;
}
interface Saved {
  status: Record<string, ReviewStatus>;
  log: Entry[];
}
const ACTION_STATUS: Record<Exclude<Action, "reset">, ReviewStatus> = {
  flag: "demo_flagged",
  check: "demo_checked",
  domain: "needs_domain_review",
};

export function ReviewerView(props: { pkg: EvidencePackage; lang: Lang; t: Dict }) {
  const hydrated = useHydrated();
  // Restore the local demo review state as *initial* state of the inner view
  // after hydration (never as a setState inside an effect).
  const saved = hydrated ? loadLocal<Saved>(`review:${props.pkg.slug}`) : null;
  return <ReviewerViewInner key={hydrated ? "local" : "ssr"} {...props} initialSaved={saved} />;
}

function ReviewerViewInner({ pkg, lang, t, initialSaved }: { pkg: EvidencePackage; lang: Lang; t: Dict; initialSaved: Saved | null }) {
  const r = t.review;
  const key = `review:${pkg.slug}`;
  const [sel, setSel] = useState<string>(pkg.claims[0]?.id ?? "");
  const [status, setStatus] = useState<Record<string, ReviewStatus>>(initialSaved?.status ?? {});
  const [log, setLog] = useState<Entry[]>(initialSaved?.log ?? []);
  const [note, setNote] = useState("");
  const [announce, setAnnounce] = useState("");
  // Reviewer assistant: only whether a provider is configured (never a key),
  // read from the same route the questions go to. No provider = checklist.
  const [cloud, setCloud] = useState<CloudFlags>({ chat: null, stt: null, tts: false });
  useEffect(() => {
    let live = true;
    fetch("/api/companion/ai")
      .then((res) => (res.ok ? (res.json() as Promise<{ chat?: CloudFlags["chat"] }>) : null))
      .then((data) => {
        if (live && data) setCloud((prev) => ({ ...prev, chat: data.chat ?? null }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const persist = (st: Record<string, ReviewStatus>, lg: Entry[]) => saveLocal(key, { status: st, log: lg } satisfies Saved);

  const claim = pkg.claims.find((c) => c.id === sel);
  const statusOf = (c: Claim): ReviewStatus => status[c.id] ?? c.reviewStatus;

  const act = (a: Action) => {
    if (!claim) return;
    const st = { ...status };
    if (a === "reset") delete st[claim.id];
    else st[claim.id] = ACTION_STATUS[a];
    const entry: Entry = { id: `e${log.length + 1}`, claimId: claim.id, action: a, note: note.trim(), at: new Date().toLocaleString(lang === "nl" ? "nl-NL" : "en-GB") };
    const lg = [entry, ...log];
    setStatus(st);
    setLog(lg);
    persist(st, lg);
    setNote("");
    setAnnounce(`${r.act[a]} — ${claimTitle(claim.text[lang], 60)}`);
  };

  const contradictions: Claim[] = claim
    ? [
        ...pkg.claims.filter((c) => c.links.some((l) => l.type === "contradicts" && l.to === claim.id)),
        ...claim.links.filter((l) => l.type === "contradicts").map((l) => pkg.claims.find((c) => c.id === l.to)).filter((c): c is Claim => c !== undefined),
      ]
    : [];

  const ruleLink = claim?.links.find((l) => l.to === "rule-0" || l.to === "src-rule");
  const rule = pkg.rules[0];
  const ruleSrc = pkg.sources.find((s) => s.id === "src-rule");

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <p className="kicker">{r.kicker}</p>
        <h1 className="display text-[clamp(2rem,5vw,3.4rem)]">{r.title}</h1>
        <p className="letter measure text-ink-2">{r.lede}</p>
        <p className="tape border-2 border-ink px-4 py-2 text-sm font-bold" role="note">
          {r.demoActivity}
        </p>
        <p className="mono text-ink-3">
          {pkg.packageId} · {pkg.scenarioId} · {r.realReview}
        </p>
      </header>

      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_1fr]">
        {/* claim list */}
        <nav aria-label={r.claims} className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
          <h2 className="kicker mb-2">{r.claims}</h2>
          <ol className="rule-t">
            {pkg.claims.map((c, i) => {
              const active = c.id === sel;
              return (
                <li key={c.id} className="border-b border-rule">
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => setSel(c.id)}
                    className={`block w-full px-3 py-3 text-left ${active ? "bg-ink text-paper" : "hover:bg-paper-2"}`}
                  >
                    <span className={`mono block text-[0.7rem] uppercase tracking-wider ${active ? "text-paper/70" : "text-ink-3"}`}>
                      {String(i + 1).padStart(2, "0")} · {c.type}
                    </span>
                    <span className="block font-semibold leading-snug">
                      <DutchMark text={claimTitle(c.text[lang], 96)} lang={lang} dutch={pkg.outcomes.map((o) => o.term.nl)} />
                    </span>
                    <span className={`mono mt-1 block text-[0.7rem] ${active ? "text-tape" : "text-ink-3"}`}>{t.reviewStatus[statusOf(c)]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* detail */}
        <section aria-labelledby="detail-h" className="min-w-0 space-y-8">
          <h2 id="detail-h" className="sr-only">
            {r.detail}
          </h2>
          {claim ? (
            <>
              <div className="sheet space-y-4 p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip" data-tone="quiet">
                    {claim.type}
                  </span>
                  <BasisChip basis={claim.basis} t={t} />
                  <ReviewChip status={statusOf(claim)} t={t} />
                  {status[claim.id] && <DemoChip>{lang === "nl" ? "demo" : "demo"}</DemoChip>}
                </div>
                <p className="letter">
                  <DutchMark text={claim.text[lang]} lang={lang} dutch={pkg.outcomes.map((o) => o.term.nl)} />
                </p>
                <p className="text-xs text-ink-3">{t.basisHelp}</p>
              </div>

              <div className="grid gap-8 md:grid-cols-2">
                <div className="space-y-3">
                  <h3 className="kicker">{r.evidenceFor}</h3>
                  <ul className="space-y-3">
                    {claim.links.map((l, i) => {
                      const tg = resolveTarget(pkg, l.to, lang);
                      const src = pkg.sources.find((s) => s.id === (tg.sourceId ?? tg.id));
                      return (
                        <li key={i} className="space-y-1 border-l-2 border-rule pl-3 text-sm">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="mono text-ink-3">{t.resident.evidence.linkTypes[l.type]}</span>
                            {tg.kind !== "claim" && tg.kind !== "fact" && <KindChip kind={tg.kind as SourceKind} t={t} title={false} />}
                            {tg.kind === "fact" && (
                              <span className="chip" data-kind={pkg.domain === "zorgtoeslag" ? "fictional_decision" : "starter_fixture"}>
                                {pkg.domain === "zorgtoeslag" ? t.resident.why.statedBadgeNotice : t.resident.why.statedBadge}
                              </span>
                            )}
                          </p>
                          <p>{tg.label}</p>
                          {src?.url && (
                            <a href={src.url} target="_blank" rel="noreferrer" className="mono break-all text-[0.78rem]">
                              {src.version ?? src.id} ↗
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="kicker">{r.sourceRule}</h3>
                    {ruleLink && rule ? (
                      <div className="space-y-1 text-sm">
                        <p lang="nl" className="letter !text-base">
                          {rule.textNl}
                        </p>
                        {lang === "en" && rule.translated && <p className="text-ink-2">{rule.glossEn}</p>}
                        {lang === "en" && !rule.translated && (
                          <p className="text-sm font-semibold text-ink-2">{t.common.originalDutch}</p>
                        )}
                        <p className="mono text-ink-3">
                          {ruleSrc?.location} · {ruleSrc?.version}
                        </p>
                        <p className="chip" data-tone="alert">
                          {t.common.notExecuted}
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm text-ink-3">{r.sourceRuleNone}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <h3 className="kicker text-brick">{r.contradictions}</h3>
                    {contradictions.length ? (
                      <ul className="space-y-2 text-sm">
                        {contradictions.map((c) => (
                          <li key={c.id} className="border-l-4 border-brick pl-3">
                            {c.text[lang]}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-ink-3">{r.noContradictions}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-8 md:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="kicker">{r.missing}</h3>
                  {claim.missing.length ? (
                    <ul className="list-disc space-y-1 pl-5 text-sm">
                      {claim.missing.map((m, i) => (
                        <li key={i}>{m[lang]}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-3">{t.common.none}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <h3 className="kicker">{r.limitations}</h3>
                  {claim.limitations.length ? (
                    <ul className="list-disc space-y-1 pl-5 text-sm">
                      {claim.limitations.map((m, i) => (
                        <li key={i}>{m[lang]}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-3">{t.common.none}</p>
                  )}
                </div>
              </div>

              {/* demo actions */}
              <div className="space-y-3 border-2 border-ink bg-paper-2 p-5">
                <h3 className="flex flex-wrap items-center gap-3 font-bold">
                  {r.actions} <DemoChip>{lang === "nl" ? "demo-activiteit" : "demo activity"}</DemoChip>
                </h3>
                <p className="text-sm text-ink-2">{r.actionsHint}</p>
                <div className="flex flex-wrap gap-2">
                  {(["flag", "check", "domain"] as const).map((a) => (
                    <button key={a} type="button" className="btn btn-ghost btn-sm" onClick={() => act(a)}>
                      {r.act[a]}
                    </button>
                  ))}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => act("reset")} disabled={!status[claim.id]}>
                    {r.act.reset}
                  </button>
                </div>
                <label htmlFor="rv-note" className="kicker block">
                  {r.note}
                </label>
                <input id="rv-note" type="search" value={note} onChange={(e) => setNote(e.target.value)} placeholder={r.notePlaceholder} />
              </div>
            </>
          ) : (
            <p>{r.pickClaim}</p>
          )}
        </section>
      </div>

      <ClaimGraph pkg={pkg} lang={lang} t={t} selected={sel} />

      {pkg.outcomes.length > 0 && (
      <section aria-labelledby="oc-h" className="space-y-3">
        <h2 id="oc-h" className="display-sm text-2xl">
          {r.allOutcomes}
        </h2>
        <ol className="rule-t">
          {pkg.outcomes.map((o) => (
            <li key={o.id} className="grid gap-2 border-b border-rule py-3 md:grid-cols-[14rem_1fr]">
              <span className="chip w-fit" data-kind="starter_fixture">
                {t.outcomeLabels[o.type]}
              </span>
              <span>
                <strong>{o.about}</strong> —{" "}
                <DutchMark text={o.statement[lang]} lang={lang} dutch={[o.term.nl]} />
                <span className="mono mt-1 block text-ink-3" lang={lang === "en" ? "nl" : undefined}>
                  {o.sourceText}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      )}

      <section aria-labelledby="facts-h" className="space-y-3">
        <h2 id="facts-h" className="display-sm text-2xl">
          {pkg.domain === "zorgtoeslag" ? r.factsNotice : r.facts}
        </h2>
        <div className="overflow-x-auto">
          <table className="ledger min-w-[36rem]">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">{lang === "nl" ? "Gegeven" : "Data item"}</th>
                <th scope="col">{lang === "nl" ? "Bronstap" : "Source step"}</th>
                <th scope="col">status</th>
              </tr>
            </thead>
            <tbody>
              {pkg.facts.map((f) => (
                <tr key={f.id}>
                  <td className="mono">{f.id}</td>
                  <td>
                    <span className="inline-flex flex-wrap items-baseline gap-2">
                      <span lang={lang === "en" && !f.translated ? "nl" : undefined}>{factText(f, lang)}</span>
                      {lang === "en" && !f.translated && (
                        <span className="chip" data-tone="quiet">
                          {t.common.originalDutch}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="mono text-ink-2">
                    <span title={lang === "nl" ? `regel ${f.sourceLine} in het RvIG-testbestand (.feature) bij de vastgezette versie` : `line ${f.sourceLine} of RvIG's .feature test file at the pinned version`}>
                      {lang === "nl" ? "regel" : "line"} {f.sourceLine}
                    </span>{" "}
                    · <span lang={lang === "en" ? "nl" : undefined}>{f.sourceStep}</span>
                  </td>
                  <td className="mono text-ink-3">
                    {f.status}
                    <br />
                    verified: {String(f.verified)}
                    <br />
                    causal: {f.causalRole}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="log-h" className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="log-h" className="display-sm text-2xl">
            {r.log}
          </h2>
          <DemoChip>{lang === "nl" ? "demo-activiteit" : "demo activity"}</DemoChip>
        </div>
        {log.length === 0 ? (
          <p className="text-ink-3">{r.logEmpty}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="ledger min-w-[36rem]">
                <thead>
                  <tr>
                    <th scope="col">{lang === "nl" ? "Moment (uw browser)" : "Time (your browser)"}</th>
                    <th scope="col">{lang === "nl" ? "Wie" : "Who"}</th>
                    <th scope="col">{lang === "nl" ? "Actie" : "Action"}</th>
                    <th scope="col">{lang === "nl" ? "Bewering" : "Claim"}</th>
                    <th scope="col">{r.note}</th>
                  </tr>
                </thead>
                <tbody>
                  {log.map((e) => {
                    const c = pkg.claims.find((x) => x.id === e.claimId);
                    return (
                      <tr key={e.id}>
                        <td className="mono">{e.at}</td>
                        <td>{r.logActor}</td>
                        <td>{r.act[e.action]}</td>
                        <td>{c ? claimTitle(c.text[lang], 70) : e.claimId}</td>
                        <td>{e.note || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  downloadText(
                    `besluitlens-${pkg.slug}-demo-log.json`,
                    JSON.stringify({ schema: "besluitlens.demo-review-log", demo: true, realReviewer: null, packageId: pkg.packageId, entries: log }, null, 2),
                    "application/json",
                  )
                }
              >
                {r.logExport}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setLog([]);
                  setStatus({});
                  removeLocal(key);
                }}
              >
                {r.logClear}
              </button>
            </div>
          </>
        )}
        <p className="text-sm text-ink-3">{t.common.localOnly}</p>
      </section>

      <div className="no-print">
        <CompanionPanel
          pkg={pkg}
          lang={lang}
          t={t}
          cloud={cloud}
          contextKey={JSON.stringify([lang, "reviewer", pkg.slug])}
          idPrefix="reviewer-companion"
          role="reviewer"
        />
      </div>

      <nav className="no-print flex flex-wrap gap-3 border-t border-rule pt-6">
        <Link href={routes.resident(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          {r.openResident}
        </Link>
        <Link href={routes.owner(lang, pkg.slug)} className="btn btn-ghost btn-sm">
          {r.openOwner}
        </Link>
      </nav>
    </div>
  );
}

/* ============================================================== claim → source graph (supplementary visual) */
function ClaimGraph({ pkg, lang, t, selected }: { pkg: EvidencePackage; lang: Lang; t: Dict; selected: string }) {
  const rowH = 36;
  const claims = pkg.claims;
  // right-hand targets: sources, rules, an aggregated "facts" node
  const targetKey = (id: string) => (id.startsWith("fact-") ? "facts" : id.startsWith("claim-") ? null : id);
  const targets: string[] = [];
  for (const c of claims) for (const l of c.links) {
    const k = targetKey(l.to);
    if (k && !targets.includes(k)) targets.push(k);
  }
  const H = Math.max(claims.length, targets.length) * rowH + 8;
  const yL = (i: number) => 4 + (claims.length > 1 ? (i * (H - 8 - rowH)) / (claims.length - 1) : 0) + rowH / 2;
  const yR = (i: number) => 4 + (targets.length > 1 ? (i * (H - 8 - rowH)) / (targets.length - 1) : 0) + rowH / 2;
  const label = (k: string) => (k === "facts" ? `${lang === "nl" ? "Gegevens" : "Facts"} (${pkg.facts.length})` : resolveTarget(pkg, k, lang).label);
  const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  const style = (type: string): { dash?: string; w: number; c: string } =>
    type === "unknown" ? { dash: "5 4", w: 1.5, c: "#565a53" } : type === "contradicts" ? { w: 3, c: "#983019" } : type === "documents" ? { dash: "1 3", w: 2, c: "#17483f" } : type === "derived_from" ? { w: 1.75, c: "#17483f" } : { w: 1.25, c: "#181b19" };
  const types = ["supports", "derived_from", "documents", "unknown", "contradicts"] as const;

  return (
    <section aria-labelledby="graph-h" className="space-y-3">
      <h2 id="graph-h" className="display-sm text-2xl">
        {t.review.graph}
      </h2>
      <p className="text-sm text-ink-2">{t.review.graphHint}</p>
      <div className="sheet overflow-x-auto p-4">
        <svg viewBox={`0 0 780 ${H}`} className="min-w-[44rem] w-full" aria-hidden="true" role="presentation">
          {claims.map((c, i) =>
            c.links.map((l, j) => {
              const k = targetKey(l.to);
              const s = style(l.type);
              const hot = c.id === selected;
              if (k) {
                const ti = targets.indexOf(k);
                const x1 = 270, x2 = 520, y1 = yL(i), y2 = yR(ti);
                return <path key={`${c.id}-${j}`} d={`M${x1} ${y1} C ${x1 + 110} ${y1}, ${x2 - 110} ${y2}, ${x2} ${y2}`} fill="none" stroke={s.c} strokeWidth={hot ? s.w + 1.5 : s.w} strokeDasharray={s.dash} opacity={hot ? 1 : 0.28} />;
              }
              const ti = claims.findIndex((x) => x.id === l.to);
              if (ti < 0) return null;
              const y1 = yL(i), y2 = yL(ti);
              return <path key={`${c.id}-${j}`} d={`M270 ${y1} C 215 ${y1}, 215 ${y2}, 270 ${y2}`} fill="none" stroke={s.c} strokeWidth={hot ? s.w + 1.5 : s.w} strokeDasharray={s.dash} opacity={hot ? 1 : 0.28} />;
            }),
          )}
          {claims.map((c, i) => (
            <g key={c.id}>
              <rect x="0" y={yL(i) - 14} width="270" height="28" fill={c.id === selected ? "#181b19" : "#fbf9f3"} stroke="#181b19" strokeWidth="1.2" />
              <text x="8" y={yL(i) + 4} fontSize="11.5" fontFamily="var(--font-sans)" fill={c.id === selected ? "#f4f0e6" : "#181b19"}>
                {cut(claimTitle(c.text[lang], 60), 40)}
              </text>
            </g>
          ))}
          {targets.map((k, i) => {
            const tg = k === "facts" ? null : resolveTarget(pkg, k, lang);
            const kind = tg?.kind === "public_rule_spec" || tg?.kind === "starter_fixture" ? tg.kind : tg?.kind;
            const dashed = kind === "unavailable" || kind === "synthetic_event" || kind === "fictional_decision";
            return (
              <g key={k}>
                <rect x="520" y={yR(i) - 14} width="260" height="28" fill="#fbf9f3" stroke="#181b19" strokeWidth="1.2" strokeDasharray={dashed ? "4 3" : undefined} />
                <text x="528" y={yR(i) + 4} fontSize="11.5" fontFamily="var(--font-sans)" fill="#181b19">
                  {cut(label(k), 38)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {types.map((ty) => (
          <li key={ty} className="flex items-center gap-2">
            <svg width="34" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="34" y2="4" stroke={style(ty).c} strokeWidth={style(ty).w} strokeDasharray={style(ty).dash} />
            </svg>
            {t.resident.evidence.linkTypes[ty]}
          </li>
        ))}
      </ul>
    </section>
  );
}
