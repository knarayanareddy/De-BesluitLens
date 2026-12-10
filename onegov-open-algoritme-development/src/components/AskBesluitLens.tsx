"use client";
/**
 * Global "Ask BesluitLens" launcher + dialog — the product-wide companion
 * entry point mounted once in the shared [lang] shell.
 *
 * Modes, derived strictly from the validated current route (never a default
 * fixture):
 * - general  → curated, versioned site-help only (no network, no keys).
 * - case     → the selected example's package, clearly labelled with its
 *              headline; invalid/unknown slugs degrade to general.
 * - compare  → the user must explicitly choose A, B or both (sides come
 *              only from ?a=/?b=); until then no panel is mounted, so an
 *              invisible default case can never answer.
 *
 * Accessibility: launcher is a real button (aria-expanded/haspopup); the
 * dialog has role/aria-modal, moves focus in, traps Tab, closes on Escape
 * and restores focus; body scroll is locked while open. The launcher sits
 * bottom-right above the safe area so it does not cover primary mobile
 * controls. Conversation/consent state lives in the session store, so an
 * intentional conversation survives same-context client-side navigation
 * while stale contexts are never rendered (see conversation.ts).
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { routes } from "@/lib/i18n";
import { buildPackage } from "@/lib/evidence/build";
import { deriveCompanionContext, companionContextKey, type CompanionContext } from "@/lib/companion/context";
import { CompanionPanel } from "./CompanionPanel";
import { GeneralHelpPanel } from "./GeneralHelpPanel";
import type { CloudFlags } from "./ResidentView";

type CompareChoice = "a" | "b" | "both";

export function AskBesluitLens({ lang, t, cloud }: { lang: Lang; t: Dict; cloud: CloudFlags }) {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  const ctx = deriveCompanionContext(pathname, search);
  const a = t.ask;

  // On the reviewer workspace the launcher leads to the embedded reviewer
  // assistant (role="reviewer", input #reviewer-companion-input) instead of
  // opening the resident-scope dialog.
  const isReviewerPage = /^\/(?:nl|en)\/review\/[^/]+/.test(pathname);
  const focusReviewerAssistant = () => {
    const input = document.getElementById("reviewer-companion-input");
    if (!input) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    input.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    input.focus({ preventScroll: true });
  };

  // Open state is keyed to the pathname: navigating closes the dialog
  // without an effect (no setState-in-effect), while the store keeps the
  // conversation for when the user returns to the same context.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt !== null && openedAt === pathname;

  // Comparison scope: only remembered for the exact ?a=&b= it was chosen
  // for; a different pair (or none) starts back at the explicit chooser.
  const comparePair = ctx.mode === "compare" ? `a=${ctx.a ?? ""}&b=${ctx.b ?? ""}` : "";
  const [choice, setChoice] = useState<{ pair: string; value: CompareChoice } | null>(null);
  const compareChoice = choice && choice.pair === comparePair ? choice.value : null;

  const launcherRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // Focus management + scroll lock while open: focus moves into the dialog,
  // Tab is trapped inside, Escape closes, focus returns to the launcher.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const launcher = launcherRef.current;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpenedAt(null);
        return;
      }
      if (event.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = root.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      (previous ?? launcher)?.focus();
    };
  }, [open]);

  const cloudEnabled = Boolean(cloud.chat || cloud.stt || cloud.tts);

  /* ----------------------------- context chips ---------------------------- */

  function contextChip() {
    if (ctx.mode === "case") {
      const pkg = buildPackage(ctx.slug);
      return (
        <span className="chip" data-tone="ok">
          {`${a.context.caseIs}: ${pkg ? pkg.headline[lang] : ctx.slug}`}
        </span>
      );
    }
    if (ctx.mode === "general") {
      return (
        <span className="chip" data-tone="warn">
          {a.context.none}
        </span>
      );
    }
    if (compareChoice) {
      const label =
        compareChoice === "a"
          ? a.context.partA
          : compareChoice === "b"
            ? a.context.partB
            : `${a.context.partA} + ${a.context.partB}`;
      return (
        <span className="chip" data-tone="ok">
          {`${a.context.compareIs}: ${label}`}
        </span>
      );
    }
    return (
      <span className="chip" data-tone="warn">
        {a.context.compareIs}
      </span>
    );
  }

  /* ------------------------------- panels --------------------------------- */

  function renderPanel() {
    if (ctx.mode === "general") {
      return (
        <GeneralHelpPanel lang={lang} t={t} contextKey={companionContextKey(ctx)} cloudEnabled={cloudEnabled} />
      );
    }
    if (ctx.mode === "case") {
      const pkg = buildPackage(ctx.slug);
      if (!pkg) return null; // validated upstream; belt and braces
      return (
        <CompanionPanel
          pkg={pkg}
          lang={lang}
          t={t}
          cloud={cloud}
          contextKey={companionContextKey(ctx)}
          contextLabel={`${a.context.caseIs}: ${pkg.headline[lang]}`}
          idPrefix="ask-case"
        />
      );
    }
    // compare: only a mounted panel after an explicit A / B / both choice.
    if (!compareChoice) return null;
    const pkgA = ctx.a ? buildPackage(ctx.a) : null;
    const pkgB = ctx.b ? buildPackage(ctx.b) : null;
    if (compareChoice === "a" && pkgA) {
      return (
        <CompanionPanel
          pkg={pkgA}
          lang={lang}
          t={t}
          cloud={cloud}
          contextKey={companionContextKey(ctx, "a")}
          contextLabel={`${a.context.compareIs}: ${a.context.partA} — ${pkgA.headline[lang]}`}
          idPrefix="ask-cmp-a"
        />
      );
    }
    if (compareChoice === "b" && pkgB) {
      return (
        <CompanionPanel
          pkg={pkgB}
          lang={lang}
          t={t}
          cloud={cloud}
          contextKey={companionContextKey(ctx, "b")}
          contextLabel={`${a.context.compareIs}: ${a.context.partB} — ${pkgB.headline[lang]}`}
          idPrefix="ask-cmp-b"
        />
      );
    }
    if (compareChoice === "both" && pkgA && pkgB) {
      return (
        <CompanionPanel
          pkg={pkgA}
          pkgAlt={{ label: a.context.partB, pkg: pkgB }}
          lang={lang}
          t={t}
          cloud={cloud}
          contextKey={companionContextKey(ctx, "both")}
          contextLabel={`${a.context.compareIs}: ${a.context.partA} + ${a.context.partB}`}
          idPrefix="ask-cmp-both"
        />
      );
    }
    return null;
  }

  function renderCompareChooser(compare: Extract<CompanionContext, { mode: "compare" }>) {
    const pkgA = compare.a ? buildPackage(compare.a) : null;
    const pkgB = compare.b ? buildPackage(compare.b) : null;
    if (!pkgA && !pkgB) {
      return <p className="small">{a.context.chooseFirst}</p>;
    }
    const options: { value: CompareChoice; label: string; enabled: boolean }[] = [
      { value: "a", label: pkgA ? `${a.context.partA} — ${pkgA.headline[lang]}` : a.context.partA, enabled: Boolean(pkgA) },
      { value: "b", label: pkgB ? `${a.context.partB} — ${pkgB.headline[lang]}` : a.context.partB, enabled: Boolean(pkgB) },
      {
        value: "both",
        label: a.context.both,
        enabled: Boolean(pkgA && pkgB),
      },
    ];
    return (
      <div className="ask-scope">
        <p className="kicker">{a.context.chooseScope}</p>
        <div className="start-ctas" role="group" aria-label={a.context.chooseScope}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className="chip choice"
              disabled={!option.enabled}
              onClick={() => setChoice({ pair: comparePair, value: option.value })}
            >
              {option.label}
            </button>
          ))}
        </div>
        {!pkgA || !pkgB ? <p className="small">{a.context.chooseFirst}</p> : null}
      </div>
    );
  }

  /* ------------------------------- render --------------------------------- */

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        className="ask-launcher no-print"
        aria-haspopup={isReviewerPage ? undefined : "dialog"}
        aria-expanded={isReviewerPage ? undefined : open}
        onClick={() => {
          if (isReviewerPage) focusReviewerAssistant();
          else setOpenedAt(pathname);
        }}
      >
        <svg className="ask-launcher-icon" aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" focusable="false">
          <path
            d="M4 5h16v11H9l-5 4V5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        <span className="ask-launcher-label">{isReviewerPage ? a.launcherReviewer : a.launcher}</span>
      </button>

      {open && (
        <div
          className="ask-backdrop no-print"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpenedAt(null);
          }}
        >
          <div
            ref={dialogRef}
            className="ask-dialog sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${panelId}-title`}
          >
            <div className="ask-head">
              <div>
                <p className="kicker">{a.kicker}</p>
                <h2 id={`${panelId}-title`} className="display-sm text-[1.6rem]">
                  {a.dialogTitle}
                </h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setOpenedAt(null)}
              >
                {a.close}
              </button>
            </div>

            <div className="ask-context">
              {contextChip()}
              {ctx.mode === "general" && (
                <Link className="btn btn-ghost btn-sm" href={routes.library(lang)}>
                  {a.context.pick}
                </Link>
              )}
              {ctx.mode === "compare" && compareChoice && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setChoice(null)}
                >
                  {a.context.rescope}
                </button>
              )}
            </div>

            {ctx.mode === "compare" && !compareChoice ? renderCompareChooser(ctx) : renderPanel()}
          </div>
        </div>
      )}
    </>
  );
}
