"use client";

import type { Dict } from "@/lib/dict/nl";
import type { Lang } from "@/lib/evidence/types";
import { R08_AFTER, R08_FIELD, R08_SKELETON } from "@/lib/gap-delta";

/**
 * One gap, before and after (R08), for both owner workspaces.
 *
 * The panel is deliberately not a simulation of the record: it does not pretend
 * the field is filled in the register. It shows the resident sentence as it is,
 * the sentence as it would read, and the questions the field would have to
 * answer — with the illustration switched on or off by a person.
 */
export function GapDelta({
  lang,
  t,
  before,
  on,
  onToggle,
}: {
  lang: Lang;
  t: Dict;
  /** The sentence the resident reads today, in the page language. */
  before: string;
  on: boolean;
  onToggle: (next: boolean) => void;
}) {
  const g = t.owner.gapDelta;
  return (
    <section aria-labelledby="gd-h" className="space-y-4 border-2 border-ink p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="gd-h" className="display-sm text-2xl">
          {g.title}
        </h2>
        <span className="chip" data-tone="warn">
          {g.kicker} — R08
        </span>
      </div>
      <p className="measure text-ink-2">{g.lede}</p>

      <label className="choice !p-3 inline-flex items-center gap-3">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => onToggle(e.target.checked)}
          data-testid="gap-delta-toggle"
        />
        <span>{on ? g.toggleOff : g.toggle}</span>
      </label>

      <div className="grid gap-5 md:grid-cols-2" data-testid="gap-delta-panel" data-on={on}>
        <div className="space-y-1">
          <p className="kicker">{g.beforeLabel}</p>
          <p className="letter text-ink-2" data-testid="gap-delta-before">
            {before}
          </p>
        </div>
        <div className="space-y-1 border-l-2 border-rule pl-4 md:border-l-2">
          <p className="kicker">{g.afterLabel}</p>
          {on ? (
            <p className="letter" data-testid="gap-delta-after">
              {R08_AFTER[lang]}
            </p>
          ) : (
            <p className="text-sm text-ink-3" data-testid="gap-delta-off">
              {g.offHint}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-rule pt-4">
        <p className="font-semibold">{g.skeletonTitle}</p>
        <p className="measure text-sm text-ink-2">{g.skeletonLede}</p>
        <p className="mono text-[0.8rem] text-ink-3">
          {g.fieldLabel}: {R08_FIELD}
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="gap-delta-skeleton">
          {R08_SKELETON.map((q) => (
            <li key={q.id}>{q.question[lang]}</li>
          ))}
        </ul>
        <p className="measure text-sm text-ink-3">{g.proposalNote}</p>
      </div>
    </section>
  );
}
