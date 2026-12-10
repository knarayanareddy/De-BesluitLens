"use client";

import { useState } from "react";
import { clearAllLocal, hasLocalData } from "@/lib/browser";
import { clearDraftStash } from "@/lib/draft-memory";
import type { Dict } from "@/lib/dict/nl";

/**
 * About-page section (P2-11): discloses every kind of data this prototype keeps
 * locally, warns against entering real personal data, and offers a working
 * erase-all control for the complete local footprint.
 */
export function LocalDataPanel({ t }: { t: Dict }) {
  const a = t.about;
  const [state, setState] = useState<"idle" | "cleared" | "empty">("idle");

  function erase() {
    // The in-memory wizard copy (blocked storage, this tab only) is part of
    // the footprint the resident asked to erase.
    const hadMemoryCopy = clearDraftStash();
    if (!hasLocalData() && !hadMemoryCopy) {
      setState("empty");
      return;
    }
    clearAllLocal();
    setState("cleared");
  }

  return (
    <div className="mt-16 grid gap-8 border-t border-rule pt-10 md:grid-cols-2">
      <div className="space-y-3">
        <h3 className="display-sm text-2xl">{a.privacyTitle}</h3>
        <p className="measure text-ink-2">{a.privacyBody}</p>
        <ul className="measure list-disc space-y-1 pl-5 text-ink-2">
          {a.privacyItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="measure text-sm font-semibold text-brick">{a.privacyWarn}</p>
      </div>
      <div className="sheet h-fit space-y-3 p-5">
        <h3 className="display-sm text-2xl">{a.eraseTitle}</h3>
        <p className="text-ink-2">{a.eraseText}</p>
        <button type="button" className="btn" onClick={erase}>
          {a.eraseBtn}
        </button>
        <p role="status" aria-live="polite" className="text-sm font-semibold">
          {state === "cleared" && a.eraseDone}
          {state === "empty" && a.eraseNothing}
        </p>
      </div>
    </div>
  );
}
