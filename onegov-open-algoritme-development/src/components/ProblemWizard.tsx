"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { EvidencePackage, Lang, PathId } from "@/lib/evidence/types";
import { claimTitle, factText } from "@/lib/evidence/labels";
import { copyText, downloadText, loadLocal, removeLocal, saveLocal } from "@/lib/browser";
import {
  getDraftSaveState,
  reportDraftSave,
  serverDraftSaveState,
  subscribeDraftSave,
} from "@/lib/storage-status";
import {
  armHistoryGuard,
  clearDraftStash,
  clearStashedPending,
  disarmHistoryGuard,
  markApprovedHistoryLeave,
  peekStashedDraft,
  peekStashedPending,
  stashDraft,
} from "@/lib/draft-memory";
import { useHydrated } from "@/lib/hydration";
import { fmt, routes } from "@/lib/i18n";
import { parseWizardStep, WIZARD_STEP_COUNT } from "@/lib/url-state";
import { DemoChip } from "./Chips";
import { DutchMark } from "./DutchMark";

const PATHS: PathId[] = ["correct", "question", "review", "objection"];
const TOTAL = WIZARD_STEP_COUNT;

export interface Saved {
  path: PathId | null;
  facts: string[];
  claims: string[];
  other: boolean;
  text: string;
  draft: string | null;
}

export function ProblemWizard(props: { pkg: EvidencePackage; lang: Lang; t: Dict; initialPath: PathId | null; initialStep?: number }) {
  const hydrated = useHydrated();
  // A locally saved draft becomes *initial* state of the inner wizard after
  // hydration — never a setState inside an effect (which the React Compiler
  // lint rules correctly flag as a cascading render).
  // localStorage first; when storage is blocked the in-memory stash (see
  // draft-memory) carries the draft across browser history navigation.
  const saved = hydrated
    ? (loadLocal<Saved>(`problem:${props.pkg.slug}`) ?? peekStashedDraft(props.pkg.slug))
    : null;
  return (
    <ProblemWizardInner
      key={hydrated ? "local" : "ssr"}
      {...props}
      initialStep={props.initialStep ?? 1}
      saved={saved}
      persist={hydrated}
    />
  );
}

function ProblemWizardInner({
  pkg,
  lang,
  t,
  initialPath,
  initialStep,
  saved,
  persist,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  initialPath: PathId | null;
  initialStep: number;
  saved: Saved | null;
  /** True once hydrated: only then may this tree touch localStorage. */
  persist: boolean;
}) {
  const p = t.problem;
  const key = `problem:${pkg.slug}`;
  // The server validated ?step= (see parseWizardStep), so refresh and a
  // language switch — which preserves the query string — resume at the same step.
  // On a client-side history traversal Next can replay the entry's cached
  // tree from before the ?step= replaceState, so a client mount re-reads the
  // URL with the same parser: the URL stays the source of truth.
  const [step, setStep] = useState(() =>
    typeof window === "undefined"
      ? Math.min(TOTAL, Math.max(1, initialStep))
      : parseWizardStep(new URLSearchParams(window.location.search).get("step")),
  );
  const [path, setPath] = useState<PathId | null>(initialPath ?? saved?.path ?? null);
  const [facts, setFacts] = useState<string[]>(saved?.facts ?? []);
  const [claims, setClaims] = useState<string[]>(saved?.claims ?? []);
  const [other, setOther] = useState(Boolean(saved?.other));
  const [text, setText] = useState(saved?.text ?? "");
  const [override, setOverride] = useState<string | null>(saved?.draft ?? null);
  const [msg, setMsg] = useState("");
  // Blocked-storage state comes from the result of writing the real draft
  // payload (see storage-status), never from a small probe: a probe can
  // succeed while the larger draft is rejected. Warning, leave-confirmation
  // and the autosave status line all key off this store.
  const saveState = useSyncExternalStore(subscribeDraftSave, getDraftSaveState, serverDraftSaveState);
  const blocked = saveState === "failed";
  // Recovery path while storage is blocked: copy or download the draft text.
  const [rescueMsg, setRescueMsg] = useState("");
  const hasContent =
    facts.length > 0 || claims.length > 0 || other || text.trim().length > 0;
  const rescueCopy = async () => {
    const ok = await copyText(draft);
    setRescueMsg(ok ? p.recoverCopied : p.recoverCopyFailed);
  };
  const rescueDownload = () => {
    downloadText(`besluitlens-${pkg.slug}-concept.txt`, draft);
    setRescueMsg("");
  };

  // Client-side navigation guard: beforeunload only fires for full-page
  // unloads, so while the draft cannot be persisted we intercept clicks on
  // internal links that leave this wizard — and browser Back/Forward steps —
  // and offer stay / recover / leave.
  // A history guard dialog interrupted by an unmount re-opens from the stash.
  const [pendingNav, setPendingNav] = useState<string | null>(() => peekStashedPending(pkg.slug));
  const [guardMsg, setGuardMsg] = useState("");
  const leavingRef = useRef(false);
  const pendingAnchorRef = useRef<HTMLAnchorElement | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const guardActive = persist && blocked && hasContent;

  // The payload for exits that cannot read React state later (popstate and
  // unmount run outside the render that produced the values).
  const payloadRef = useRef<Saved>({ path, facts, claims, other, text, draft: override });
  useEffect(() => {
    payloadRef.current = { path, facts, claims, other, text, draft: override };
  });

  useEffect(() => {
    if (!guardActive) return;
    const onClick = (e: MouseEvent) => {
      if (leavingRef.current) return;
      const target = e.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      let url: URL;
      try {
        url = new URL(anchor.getAttribute("href") ?? "", window.location.href);
      } catch {
        return;
      }
      // Only real page links are navigation: blob:/data: anchors (the text
      // downloads) and external links keep their native behaviour.
      if (url.protocol !== window.location.protocol) return;
      if (url.origin !== window.location.origin) return; // external: native leave-confirm covers it
      if (url.pathname === window.location.pathname) return; // same page (hash / ?step=): keeps the draft
      e.preventDefault();
      e.stopPropagation();
      lastFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      leavingRef.current = false;
      pendingAnchorRef.current = anchor;
      setGuardMsg("");
      setPendingNav(`${url.pathname}${url.search}${url.hash}`);
    };
    // Browser Back/Forward is guarded in draft-memory (module-level popstate
    // listener — it must run before Next's root listener, which can unmount
    // this tree mid-dispatch). Arming hands over the slug, the entry path,
    // the latest payload and the dialog callback; the undo itself lives there.
    armHistoryGuard({
      slug: pkg.slug,
      path: window.location.pathname,
      getPayload: () => payloadRef.current,
      onExit: (target) => {
        pendingAnchorRef.current = null;
        setGuardMsg("");
        setPendingNav(target);
      },
    });
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      disarmHistoryGuard();
    };
  }, [guardActive, pkg.slug]);

  const guardStay = () => {
    setPendingNav(null);
    setGuardMsg("");
    pendingAnchorRef.current = null;
    clearStashedPending(); // the dialog is closed; the payload stash stays
    lastFocusRef.current?.focus();
  };
  const guardRecover = () => {
    downloadText(`besluitlens-${pkg.slug}-concept.txt`, draft);
    setGuardMsg(t.problem.navGuard.recovered);
  };
  const guardLeave = () => {
    // The resident chose to leave. Keep the in-memory copy so returning to
    // the wizard (Forward) restores it until the tab reloads — the dialog
    // already offered a download. An original anchor keeps its own navigation
    // semantics; a history guard performs the browser Back it interrupted.
    const anchor = pendingAnchorRef.current;
    pendingAnchorRef.current = null;
    leavingRef.current = true;
    setPendingNav(null);
    setGuardMsg("");
    stashDraft(pkg.slug, payloadRef.current, null);
    if (anchor) {
      anchor.click();
    } else {
      markApprovedHistoryLeave();
      window.history.go(-1);
    }
  };

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  // Keep unsaved input across full page loads — notably the language switch,
  // which preserves ?step= but reloads the page. The state is stored
  // continuously under the same local key as the explicit "keep locally"
  // button (disclosed in the UI, removable via "clear" and the About-page
  // erase-all). An all-empty form removes the key again so clearing stays
  // effective; pre-hydration renders never touch storage.
  useEffect(() => {
    if (!persist) return;
    const empty = !path && facts.length === 0 && claims.length === 0 && !other && !text && override === null;
    if (empty) {
      removeLocal(key);
      clearDraftStash(); // nothing left worth restoring
    } else {
      // The real payload write decides whether the UI may claim "saved" and
      // whether the user must be warned (blocked / quota) — not a probe.
      const ok = saveLocal(key, { path, facts, claims, other, text, draft: override } satisfies Saved);
      reportDraftSave(ok);
      if (ok) clearDraftStash(); // persisted — the memory copy would be stale
    }
  }, [persist, path, facts, claims, other, text, override, key]);

  // With blocked storage nothing can be persisted, so leaving the page would
  // silently drop the draft: ask the browser for a native confirmation.
  useEffect(() => {
    if (!persist || !blocked) return;
    if (!path && facts.length === 0 && claims.length === 0 && !other && !text && override === null) return;
    const warn = (e: BeforeUnloadEvent) => {
      // A guard-approved exit must not trigger a second native prompt.
      if (leavingRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [persist, blocked, path, facts, claims, other, text, override]);

  const generated = useMemo(() => {
    if (!path) return "";
    const d = p.draft;
    const lines: string[] = [];
    lines.push(`${lang === "nl" ? "Onderwerp" : "Subject"}: ${d.subject[path]}`);
    lines.push(d.to[path], "");
    lines.push(fmt(d.intro, { headline: pkg.headline[lang], packageId: pkg.packageId, version: pkg.sources[0].version ?? "" }), "");
    const chosenFacts = pkg.facts.filter((f) => facts.includes(f.id));
    const chosenClaims = pkg.claims.filter((c) => claims.includes(c.id));
    if (chosenFacts.length) {
      lines.push(d.concernFacts, ...chosenFacts.map((f) => `- ${factText(f, lang)}`), "");
    }
    if (chosenClaims.length) {
      lines.push(d.concernClaims, ...chosenClaims.map((c) => `- ${claimTitle(c.text[lang], 140)}`), "");
    }
    if (!chosenFacts.length && !chosenClaims.length) lines.push(`${other ? p.s2Other : d.empty}`, "");
    if (text.trim()) lines.push(d.ownWords, text.trim(), "");
    lines.push(
      path === "correct" ? d.askCorrect : path === "question" ? d.askQuestion : path === "review" ? d.askReview : d.askObjection,
      "",
      d.closing,
      "",
      "—",
      d.footer,
    );
    return lines.join("\n");
  }, [path, facts, claims, other, text, lang, pkg, p]);

  const draft = override ?? generated;
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => {
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const save = () => {
    const ok = saveLocal(key, { path, facts, claims, other, text, draft: override } satisfies Saved);
    reportDraftSave(ok);
    if (ok) {
      clearDraftStash();
      setMsg(p.savedLocal);
    } else setMsg(p.saveFailed);
  };
  const clear = () => {
    // Clear both the stored copy and the visible form, so "clear local draft"
    // means the same thing to the user whether or not they had saved.
    removeLocal(key);
    clearDraftStash();
    setPath(null);
    setFacts([]);
    setClaims([]);
    setOther(false);
    setText("");
    setOverride(null);
    setMsg(p.clearedLocal);
  };
  /** Move between steps and keep ?step= in the URL (survives refresh and language switch). */
  const goStep = (n: number) => {
    const next = Math.min(TOTAL, Math.max(1, n));
    setStep(next);
    try {
      const url = new URL(window.location.href);
      if (next === 1) url.searchParams.delete("step");
      else url.searchParams.set("step", String(next));
      window.history.replaceState(window.history.state, "", url);
    } catch {
      /* URL sync is best-effort; the wizard works without it */
    }
  };
  const canNext = step === 1 ? path !== null : true;

  return (
    <div className="space-y-8">
      <header className="no-print space-y-4">
        <p className="kicker"><DutchMark text={pkg.headline[lang]} lang={lang} dutch={[pkg.rules[0]?.scenarioTitle]} /></p>
        <h1 className="display text-[clamp(2rem,5vw,3.4rem)]">{p.title}</h1>
        <p className="letter measure text-ink-2">{p.lede}</p>
        <div className="flex flex-wrap gap-2">
          <DemoChip>{p.notSent}</DemoChip>
        </div>
      </header>

      <div className="no-print space-y-8">
        <nav aria-label={p.stepsNav}>
          <ol className="flex flex-wrap gap-x-6 gap-y-2 border-b-2 border-ink pb-3">
            {p.steps.map((s, i) => (
              <li key={s} aria-current={step === i + 1 ? "step" : undefined} className={step === i + 1 ? "font-bold" : "text-ink-3"}>
                <span className="mono mr-1.5">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </nav>

        <section aria-labelledby="step-h" className="space-y-6">
          <div>
            <p className="kicker">{fmt(p.stepLabel, { n: step, total: TOTAL })}</p>
            <h2 id="step-h" ref={headingRef} tabIndex={-1} className="display-sm text-[1.9rem] outline-none">
              {p.steps[step - 1]}
            </h2>
          </div>

          {step === 1 && (
            <fieldset className="fieldset-reset space-y-3">
              <legend className="sr-only">{p.steps[0]}</legend>
              <p className="text-sm text-ink-2">{p.chooseHint}</p>
              <div className="grid gap-3 md:grid-cols-2">
                {PATHS.map((id) => (
                  <label key={id} className="choice">
                    <input
                      type="radio"
                      name="path"
                      value={id}
                      checked={path === id}
                      onChange={() => {
                        setPath(id);
                      }}
                      className="mt-1"
                    />
                    <span className="space-y-1.5">
                      <span className="block font-bold">{p.paths[id].title}</span>
                      <span className="block">{p.paths[id].short}</span>
                      <span className="block text-sm text-ink-2">{p.paths[id].fits}</span>
                    </span>
                  </label>
                ))}
              </div>
              {path && (
                <div className="space-y-2 border-l-4 border-ink bg-sheet p-4 text-sm" role="note">
                  <p>
                    <strong>{p.pathChosen}: </strong>
                    {p.paths[path].title}
                  </p>
                  <p>{p.paths[path].who}</p>
                  <p className="text-ink-2">{p.paths[path].note}</p>
                </div>
              )}
            </fieldset>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <p className="text-ink-2">{p.s2Lede}</p>
              <fieldset className="fieldset-reset space-y-2">
                <legend className="kicker mb-2">{p.s2Facts}</legend>
                {lang === "en" && pkg.facts.some((f) => !f.translated) && (
                  <p className="text-sm font-semibold text-ink-2">{t.common.originalDutch}</p>
                )}
                <div className="grid gap-2 md:grid-cols-2">
                  {pkg.facts.map((f) => (
                    <label key={f.id} className="choice !p-3">
                      <input type="checkbox" checked={facts.includes(f.id)} onChange={() => toggle(facts, setFacts, f.id)} />
                      <span lang={lang === "en" && !f.translated ? "nl" : undefined}>{factText(f, lang)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="fieldset-reset space-y-2">
                <legend className="kicker mb-2">{p.s2Claims}</legend>
                <div className="grid gap-2">
                  {pkg.claims
                    .filter((c) => ["outcome", "rule", "algorithm_role", "consequence", "register"].includes(c.type))
                    .map((c) => (
                      <label key={c.id} className="choice !p-3">
                        <input type="checkbox" checked={claims.includes(c.id)} onChange={() => toggle(claims, setClaims, c.id)} />
                        <span>{claimTitle(c.text[lang], 160)}</span>
                      </label>
                    ))}
                  <label className="choice !p-3">
                    <input
                      type="checkbox"
                      checked={other}
                      onChange={() => {
                        setOther(!other);
                      }}
                    />
                    <span>{p.s2Other}</span>
                  </label>
                </div>
              </fieldset>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="text-ink-2">{p.s3Lede}</p>
              <p className="border-l-4 border-brick bg-sheet p-3 text-sm font-semibold" role="note">
                {p.s3Warn}
              </p>
              <label htmlFor="own-words" className="kicker block">
                {p.s3Label}
              </label>
              <textarea
                id="own-words"
                rows={7}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                }}
                placeholder={p.s3Placeholder}
              />
              {!blocked && <p className="text-sm text-ink-3">{p.autoLocal}</p>}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <p className="text-ink-2">{p.s4Lede}</p>
              <div className="flex flex-wrap gap-2">
                <DemoChip>{p.notSent}</DemoChip>
                {path && <span className="chip" data-tone="quiet">{p.paths[path].title}</span>}
              </div>
              <p className="text-sm font-semibold">{p.noLegalSufficiency}</p>
              <label htmlFor="draft" className="kicker block">
                {p.draftLabel}
              </label>
              <textarea
                id="draft"
                rows={18}
                className="mono"
                value={draft}
                onChange={(e) => {
                  setOverride(e.target.value);
                }}
              />
              <div className="flex flex-wrap gap-3">
                <button type="button" className="btn" onClick={() => window.print()}>
                  {t.common.print}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => downloadText(`besluitlens-${pkg.slug}-concept.txt`, draft)}>
                  {p.downloadTxt}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    downloadText(
                      `besluitlens-${pkg.slug}-concept.json`,
                      JSON.stringify(
                        { schema: "besluitlens.problem-draft", schemaVersion: "1.0.0", notSent: true, packageId: pkg.packageId, path, facts, claims, other, text, draft },
                        null,
                        2,
                      ),
                      "application/json",
                    )
                  }
                >
                  {p.downloadJson}
                </button>
                {override !== null && (
                  <button type="button" className="btn btn-ghost" onClick={() => setOverride(null)}>
                    {p.regenerate}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-4">
                <button type="button" className="btn btn-ghost btn-sm" onClick={save}>
                  {p.saveLocal}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
                  {p.clearLocal}
                </button>
                <span role="status" className="text-sm font-semibold">
                  {msg}
                </span>
                <span className="text-sm text-ink-3">{t.common.localOnly}</span>
              </div>
              {!blocked && <p className="text-sm text-ink-3">{p.autoLocal}</p>}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t-2 border-ink pt-5">
            {step > 1 && (
              <button type="button" className="btn btn-ghost" onClick={() => goStep(step - 1)}>
                ← {p.prev}
              </button>
            )}
            {step < TOTAL && (
              <button type="button" className="btn" disabled={!canNext} onClick={() => goStep(step + 1)}>
                {p.next} →
              </button>
            )}
            {step === TOTAL && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  goStep(1);
                  clearDraftStash();
                  setPath(null);
                  setFacts([]);
                  setClaims([]);
                  setOther(false);
                  setText("");
                  setOverride(null);
                }}
              >
                {p.startOver}
              </button>
            )}
            <Link href={routes.resident(lang, pkg.slug)} className="ml-auto text-sm font-semibold">
              {t.common.back}
            </Link>
          </div>
          {persist && saveState === "saved" && hasContent && (
            <p role="status" className="text-sm text-ink-3">
              {p.autoSavedStatus}
            </p>
          )}
          {blocked && (
            <div role="alert" className="space-y-2 border-2 border-brick bg-sheet p-4">
              <p className="text-sm font-semibold text-brick">{p.storageBlockedWarn}</p>
              <p className="text-sm font-semibold">{p.recoverTitle}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-ghost btn-sm" onClick={rescueCopy}>
                  {p.recoverCopy}
                </button>
                <button type="button" className="btn btn-sm" onClick={rescueDownload}>
                  {p.recoverDownload}
                </button>
                <span role="status" className="text-sm">
                  {rescueMsg}
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* print version: the draft only */}
      <section className="print-only">
        <pre className="pre font-mono text-sm">{draft}</pre>
      </section>

      {/* client-side navigation guard (blocked storage + unsaved content) */}
      {pendingNav !== null && (
        <div
          className="nav-guard-overlay no-print"
          onClick={(e) => {
            if (e.target === e.currentTarget) guardStay();
          }}
        >
          <div
            className="nav-guard sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="nav-guard-title"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                guardStay();
                return;
              }
              // aria-modal must be true in practice: cycle Tab inside the
              // dialog so keyboard users cannot reach the page behind it.
              if (e.key !== "Tab") return;
              const root = e.currentTarget;
              const focusables = Array.from(
                root.querySelectorAll<HTMLElement>(
                  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
                ),
              ).filter((n) => !n.hasAttribute("disabled") && n.getClientRects().length > 0);
              if (focusables.length === 0) return;
              const first = focusables[0];
              const last = focusables[focusables.length - 1];
              const active = document.activeElement;
              if (e.shiftKey) {
                if (active === first || !root.contains(active)) {
                  e.preventDefault();
                  last.focus();
                }
              } else if (active === last || !root.contains(active)) {
                e.preventDefault();
                first.focus();
              }
            }}
          >
            <p className="kicker" id="nav-guard-title">
              {p.navGuard.title}
            </p>
            <p className="measure">{p.navGuard.body}</p>
            <div className="start-ctas">
              <button type="button" className="btn" autoFocus onClick={guardStay}>
                {p.navGuard.stay}
              </button>
              <button type="button" className="btn btn-ghost" onClick={guardRecover}>
                {p.navGuard.recover}
              </button>
              <button type="button" className="btn btn-ghost" onClick={guardLeave}>
                {p.navGuard.leave}
              </button>
            </div>
            <p className="small" role="status">
              {guardMsg}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
