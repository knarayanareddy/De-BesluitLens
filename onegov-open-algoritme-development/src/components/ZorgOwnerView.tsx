"use client";

import { useState } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { EvidencePackage, Lang, L10n } from "@/lib/evidence/types";
import { AS_OF, CHECKS, ZORG_SNAPSHOT, draftMessage, humanize, runChecks, summarize } from "@/lib/registration";
import { fmt, routes } from "@/lib/i18n";
import { copyText, downloadText } from "@/lib/browser";
import { buildPackageGaps, renderGapDraft } from "@/lib/gap-feedback";
import { r08ProposalBlock } from "@/lib/gap-delta";
import { GapDelta } from "./GapDelta";
import { ModelSuggestion, suggestionFor } from "./ModelSuggestion";
import { DutchMark } from "./DutchMark";

/**
 * Owner workspace for the Zorgtoeslag example.
 *
 * Since W4 the same eleven checks run on a snapshot of the real registration
 * (LARS 39548375, fetched 10 December 2026, sha256 in the file). Honest by
 * construction:
 * - the four states — capability exists / check run on this record / field
 *   found / human assessment — are kept visibly apart, and the last one stays
 *   "no": there is no real reviewer;
 * - the checks are field-presence checks on one public record; they say nothing
 *   about the correctness of the content;
 * - the draft message is generated from those findings, addressed to the
 *   contact address in the registration: local, editable, never sent;
 * - the package-level gap feedback is kept but demoted and clearly labelled as
 *   "what this package does not supply", not a register gap.
 */
export function ZorgOwnerView({
  lang,
  t,
  pkg,
  caseLink,
  registerUrl,
}: {
  lang: Lang;
  t: Dict;
  pkg: EvidencePackage;
  caseLink: { slug: string; headline: L10n; justified: L10n[]; notJustified: L10n[] };
  registerUrl: string;
}) {
  const o = t.zorg.owner;
  const c = t.owner.caseLinkLede.replace("{headline}", caseLink.headline[lang]);
  const gaps = buildPackageGaps(pkg);
  const [draft, setDraft] = useState(() =>
    renderGapDraft(pkg, lang, {
      stamp: o.gap.stamp,
      evidenceLabel: o.gap.evidenceLabel,
      unknownLabel: o.gap.unknownLabel,
      questionLabel: o.gap.questionLabel,
      footer: o.gap.footer,
      notSent: o.gap.notSent,
    }),
  );
  const [copied, setCopied] = useState(false);

  // The record as fetched (unmodified), the eleven presence checks on it, and
  // the draft that follows from them. All local: nothing is fetched at runtime,
  // nothing is sent, and no field of the record is edited.
  const snap = ZORG_SNAPSHOT;
  const findings = runChecks(snap.record, AS_OF, []);
  const counts = summarize(findings);
  // The R08 illustration: off by default. Switching it on shows the "after"
  // sentence and appends the proposal (skeleton + before/after) to the draft —
  // the one place where the illustration could otherwise be mistaken for text
  // the owner supplied.
  const [deltaOn, setDeltaOn] = useState(false);
  // the sentence the resident actually reads about objection and correction
  const before = t.zorg.why.rightsNote;
  const baseDraft = draftMessage(findings, lang, snap.record);
  const [ownerDraft, setOwnerDraft] = useState(baseDraft);
  const [copiedOwner, setCopiedOwner] = useState(false);
  const setDelta = (next: boolean) => {
    setDeltaOn(next);
    setOwnerDraft(next ? `${baseDraft}\n\n${r08ProposalBlock(lang, before)}` : baseDraft);
  };
  const dataLink = (snap.record.source_data_grouping as { title?: string; link?: string }[] | undefined)?.find(
    (l) => typeof l?.link === "string" && l.link.startsWith("http"),
  );

  const states: { label: string; value: string }[] = [
    { label: o.states.capability, value: o.states.capabilityValue },
    { label: o.states.ran, value: `${o.states.ranValue} (${snap.retrieved}, sha256 ${snap.sha256.slice(0, 12)}…)` },
    {
      label: o.states.field,
      value: fmt(o.checksSummary, {
        ok: String(counts.ok.length),
        ontbreekt: String(counts.ontbreekt.length),
        aandacht: String(counts.aandacht.length),
        handmatig: String(counts.handmatig.length),
      }),
    },
    { label: o.states.noRun, value: o.states.noRunValue },
  ];

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <p className="kicker">{o.kicker}</p>
        <h1 className="display text-[clamp(2rem,5vw,3.4rem)] measure !max-w-[24ch]">{o.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip" data-tone="demo">
            {t.kinds.public_register_metadata.label}
          </span>
          <span className="chip" data-tone="ok">
            {o.snapshotChip}
          </span>
        </div>
        <p className="measure text-ink-2">{o.lede}</p>
      </header>

      <section aria-label={o.registration} className="space-y-3">
        <p className="kicker">{o.registration}</p>
        <div className="sheet space-y-2 p-5">
          <p className="font-semibold">
            <span lang={lang === "en" ? "nl" : undefined}>{snap.record.name}</span> ·{" "}
            <span lang={lang === "en" ? "nl" : undefined}>{snap.record.organization}</span> · LARS {snap.record.lars}
          </p>
          <p className="mono text-[0.8rem] text-ink-2">
            {snap.retrieved} · sha256 {snap.sha256.slice(0, 12)}…
          </p>
          <p className="text-sm text-ink-3">{o.metaNote}</p>
          <a href={snap.page || registerUrl} target="_blank" rel="noreferrer" className="mono break-all text-[0.85rem]">
            {snap.page || registerUrl} ↗ <span className="sr-only">({t.common.external})</span>
          </a>
          {dataLink && (
            <p className="text-sm">
              <span className="font-semibold">{o.dataLinkLabel}: </span>
              <a href={dataLink.link} target="_blank" rel="noreferrer" className="break-all">
                gegevensbijbesluiten.overheid.nl ↗
              </a>
              <span className="block text-ink-3">{o.dataLinkNote}</span>
            </p>
          )}
        </div>
      </section>

      {/* four states, kept apart */}
      <section aria-labelledby="zs-h" className="space-y-3">
        <h2 id="zs-h" className="display-sm text-2xl">
          {o.states.title}
        </h2>
        <p className="measure text-ink-2">{o.states.lede}</p>
        <dl className="rule-t">
          {states.map((row) => (
            <div key={row.label} className="grid gap-2 border-b border-rule py-3 md:grid-cols-[16rem_1fr]">
              <dt className="font-semibold">{row.label}</dt>
              <dd className="text-ink-2">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="zc-h" className="space-y-3 border-2 border-ink bg-paper-2 p-5">
        <h2 id="zc-h" className="display-sm text-2xl">
          {o.checksTitle}
        </h2>
        <p className="measure text-ink-2">{o.checksLede}</p>
        <ol className="rule-t">
          {findings.map((f) => {
            const chk = CHECKS.find((c) => c.id === f.id);
            return (
              <li key={f.id} className="space-y-1 border-b border-rule py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold">
                    <span className="mono mr-2 text-ink-3">{f.id}</span>
                    {chk?.question[lang]}
                  </span>
                  <span className="chip" data-tone={f.status === "ok" ? "ok" : f.status === "ontbreekt" ? "alert" : "warn"}>
                    {t.owner.statusLong[f.status]}
                  </span>
                </div>
                {/* "(null)" is how the API reports an empty nested field; say it in words */}
                <p className="text-sm text-ink-2" lang={lang === "en" && f.message.en === f.message.nl ? "nl" : undefined}>
                  {/* humanize() writes the Dutch "(niet opgegeven)" into the English message */}
                  <DutchMark text={humanize(f.message[lang])} lang={lang} dutch={["(niet opgegeven)"]} />
                </p>
                <ModelSuggestion item={suggestionFor(snap.record.lars, f.id)} s={o.modelSuggestion} lang={lang} />
              </li>
            );
          })}
        </ol>
        <p className="text-sm text-ink-3">{o.note}</p>
      </section>

      <section aria-labelledby="zh-h" className="space-y-3">
        <h2 id="zh-h" className="display-sm text-2xl">
          {o.humanTitle}
        </h2>
        <p className="measure text-ink-2">{o.humanLede}</p>
      </section>

      {/* one gap, before and after: R08 only (W6) */}
      <GapDelta lang={lang} t={t} before={before} on={deltaOn} onToggle={setDelta} />

      {/* the draft that follows from the findings: addressed to the record's own contact address */}
      <section aria-labelledby="zd-h" className="space-y-3 border-2 border-ink bg-paper-2 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="zd-h" className="display-sm text-2xl">
            {o.draftTitle}
          </h2>
          <span className="chip" data-tone="alert">
            {o.draftNotSent}
          </span>
        </div>
        <p className="measure text-ink-2">{o.draftLede}</p>
        <label htmlFor="owner-draft" className="kicker">
          {o.draftLabel}
        </label>
        <textarea
          id="owner-draft"
          rows={14}
          className="mono w-full"
          value={ownerDraft}
          onChange={(e) => setOwnerDraft(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              void copyText(ownerDraft).then((ok) => {
                setCopiedOwner(ok);
                if (ok) window.setTimeout(() => setCopiedOwner(false), 2000);
              });
            }}
          >
            {copiedOwner ? o.gap.copied : o.gap.copy}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => downloadText(`besluitlens-registercheck-${pkg.slug}.txt`, ownerDraft)}
          >
            {o.gap.download}
          </button>
          <span className="text-sm text-ink-3">{o.draftFooter}</span>
        </div>
      </section>

      {/* package-level gap feedback: local, unsent, distinct from checks/audit */}
      <section aria-labelledby="zg-h" className="space-y-4 border-2 border-ink p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="zg-h" className="display-sm text-2xl">
            {o.gap.title}
          </h2>
          <span className="chip" data-tone="alert">
            {o.gap.stamp}
          </span>
        </div>
        <p className="measure border-l-4 border-ink pl-3 text-sm text-ink-2">{o.gapIntro}</p>
        <p className="measure text-ink-2">{o.gap.lede}</p>

        <ol className="rule-t">
          {gaps.map((g) => (
            <li key={g.id} className="space-y-2 border-b border-rule py-4">
              <p className="font-semibold">{g.title[lang]}</p>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1 text-sm">
                  <p className="kicker">{o.gap.evidenceLabel}</p>
                  <p className="text-ink-2">{g.evidence[lang]}</p>
                  {g.evidenceIds.length > 0 && (
                    <p className="mono text-[0.75rem] text-ink-3">{g.evidenceIds.join(", ")}</p>
                  )}
                </div>
                <div className="space-y-1 text-sm">
                  <p className="kicker">{o.gap.unknownLabel}</p>
                  <p className="text-ink-2">{g.unknown[lang]}</p>
                </div>
              </div>
              <div className="space-y-1 text-sm">
                <p className="kicker">{o.gap.questionLabel}</p>
                <p className="letter">{g.question[lang]}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="space-y-2">
          <label htmlFor="gap-draft" className="kicker">
            {o.gap.draftLabel}
          </label>
          <textarea
            id="gap-draft"
            rows={16}
            className="mono w-full"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              void copyText(draft).then((ok) => {
                setCopied(ok);
                if (ok) window.setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? o.gap.copied : o.gap.copy}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => downloadText(`besluitlens-gap-feedback-${pkg.slug}.txt`, draft)}
          >
            {o.gap.download}
          </button>
          <span className="chip" data-tone="alert">
            {o.gap.notSent}
          </span>
        </div>
        <p className="text-sm text-ink-3">{o.gap.footer}</p>
      </section>

      <section aria-labelledby="zcl-h" className="space-y-3 border-t-2 border-ink pt-6">
        <h2 id="zcl-h" className="display-sm text-2xl">
          {t.owner.caseLinkTitle}
        </h2>
        <p className="measure text-ink-2">{c}</p>
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <p className="kicker mb-1">{t.resident.evidence.registerJust}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {caseLink.justified.map((x) => (
                <li key={x.nl}>{x[lang]}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="kicker mb-1 text-brick">{t.owner.caseLinkNot}</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {caseLink.notJustified.map((x) => (
                <li key={x.nl}>{x[lang]}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-sm text-ink-3">{t.resident.evidence.registerNote}</p>
        <Link className="btn btn-ghost btn-sm" href={routes.resident(lang, caseLink.slug)}>
          {t.common.roles.resident} →
        </Link>
      </section>

      <p className="text-sm text-ink-3">{t.review.realReview}</p>
    </div>
  );
}
