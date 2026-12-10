"use client";
/**
 * General-help panel for the global Ask BesluitLens companion.
 *
 * Used when no example is selected: every answer comes from the reviewed,
 * versioned site-help content set (`site-help.ts`) — never from a case
 * package, never from a model, never from the network. There is no AI
 * toggle, no voice input and no provider disclosure here: this panel is
 * purely local. Case-only questions fall back to an honest "choose an
 * example" answer instead of a fabricated case response.
 */
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { routes } from "@/lib/i18n";
import {
  appendTurn,
  clearTurns,
  getTurns,
  nextTurnId,
  subscribeConversation,
  type CompanionTurn,
} from "@/lib/companion/conversation";
import { routeGeneral, siteHelpSourceLabel, generalSuggestions } from "@/lib/companion/site-help";
import { LinkedText } from "@/components/LinkedText";

const EMPTY_TURNS: CompanionTurn[] = [];

export function GeneralHelpPanel({
  lang,
  t,
  contextKey,
  cloudEnabled,
}: {
  lang: Lang;
  t: Dict;
  /** Conversation scope: `${lang}:general` — never mixed with case turns. */
  contextKey: string;
  /** True when any optional cloud feature is configured (for the note only). */
  cloudEnabled: boolean;
}) {
  const [input, setInput] = useState("");
  const turns = useSyncExternalStore(
    subscribeConversation,
    () => getTurns(contextKey),
    () => EMPTY_TURNS,
  );

  const c = t.companion;
  const a = t.ask.general;
  const suggested = generalSuggestions(lang);

  function submit(text: string) {
    const question = text.trim();
    if (!question) return;
    setInput("");
    const routed = routeGeneral(question, lang);
    const turn: CompanionTurn = {
      id: nextTurnId(),
      question,
      mode: "curated",
      status: routed.entry.status,
      chip: routed.entry.id === "privacy" ? "privacy" : routed.entry.id.startsWith("handoff_") ? "handoff" : routed.entry.hidden ? "none" : "curated",
      answer: routed.answer,
      evidence: { claimIds: [], sourceIds: [] },
      // General mode has no package links: the honest fallback offers the
      // about page (human help) and, status-driven, the example library.
      actions:
        routed.entry.status === "cannot_answer" || routed.entry.status === "help" ? [{ kind: "help" as const }] : [],
      showScope: false,
      pkgSlug: "",
    };
    appendTurn(contextKey, turn);
  }

  return (
    <section className="companion" aria-labelledby="ask-general-title">
      <p className="kicker">{c.kicker}</p>
      <h2 id="ask-general-title" className="display-sm text-[1.9rem]">
        {a.title}
      </h2>
      <p className="measure">{a.lede}</p>

      <div className="companion-suggested">
        <p className="kicker" id="ask-general-suggested-label">
          {c.suggested}
        </p>
        <div className="start-ctas" role="group" aria-labelledby="ask-general-suggested-label">
          {suggested.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="chip choice"
              onClick={() => submit(entry.question[lang])}
            >
              {entry.question[lang]}
            </button>
          ))}
        </div>
      </div>

      {turns.length === 0 ? (
        <p className="small companion-empty">{a.empty}</p>
      ) : (
        <ol className="turns" role="log" aria-live="polite" aria-label={a.title}>
          {turns.map((turn) => (
            <li key={turn.id} className="turn sheet">
              <p className="turn-q">
                <strong>{c.you}:</strong> {turn.question}
              </p>
              <p className="turn-a">
                <span
                  className="chip"
                  data-tone={turn.chip === "privacy" || turn.chip === "none" || turn.chip === "handoff" ? "warn" : "ok"}
                >
                  {turn.chip === "privacy" ? c.mode.privacy : turn.chip === "handoff" ? c.mode.handoff : turn.chip === "none" ? c.mode.fallback : c.mode.curated}
                </span>
                <span className="chip" data-tone={turn.status === "answered" ? "ok" : "warn"}>
                  {c.status[turn.status]}
                </span>
              </p>
              <p className="measure">
                <LinkedText text={turn.answer} />
              </p>
              <p className="kicker">{c.basedOn}</p>
              <p className="small">{siteHelpSourceLabel(lang)}</p>
              {(turn.actions.length > 0 || turn.status === "cannot_answer") && (
                <div className="start-ctas">
                  {turn.status === "cannot_answer" && (
                    <Link className="btn btn-ghost btn-sm" href={routes.library(lang)}>
                      {a.pickExample}
                    </Link>
                  )}
                  {turn.actions.map((action, i) =>
                    action.kind === "help" ? (
                      <Link key={`help-${i}`} className="btn btn-ghost btn-sm" href={routes.about(lang)}>
                        {c.actions.help}
                      </Link>
                    ) : null,
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <form
        className="companion-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <label className="kicker" htmlFor="ask-general-input">
          {c.inputLabel}
        </label>
        <div className="companion-row">
          <input
            id="ask-general-input"
            className="companion-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={c.inputPlaceholder}
            autoComplete="off"
          />
          <button className="btn" type="submit" disabled={!input.trim()}>
            {c.ask}
          </button>
        </div>
        <p className="small">{c.noPersonal}</p>
        <p className="small">{c.notStored}</p>
        {cloudEnabled && <p className="small">{a.cloudNote}</p>}
      </form>

      <div className="companion-footer">
        {turns.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              clearTurns(contextKey);
            }}
          >
            {c.clear}
          </button>
        )}
      </div>
    </section>
  );
}
