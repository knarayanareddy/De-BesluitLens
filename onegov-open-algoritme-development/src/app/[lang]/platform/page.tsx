import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ImplChip } from "@/components/Chips";
import { CAPABILITIES, CURATED } from "@/lib/evidence/content";
import { getDict, isLang, routes } from "@/lib/i18n";
import { AUDIT_CONTRACT } from "@/lib/audit-contract";
import { buildTrace } from "@/lib/evidence/trace";
import { buildPackage } from "@/lib/evidence/build";
import { DEFAULT_SLUG } from "@/lib/evidence/content";
import { EVAL_CASES, runEvalCase } from "@/lib/companion/eval-cases";
import { HELDOUT_CASES, runHeldoutCase } from "@/lib/companion/eval-cases-heldout";
import provenance from "@/data/generated/provenance.json";
import aiEval from "@/data/generated/ai-eval.json";
import aiEvalMetis from "@/data/generated/ai-eval-metis.json";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: getDict(lang).platform.title } : {};
}

export default async function PlatformPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getDict(lang);
  const p = t.platform;
  // The method table shows the same seven steps the export carries, taken from a
  // real package so the page cannot drift from the artefact.
  const trace = buildTrace(buildPackage(DEFAULT_SLUG)!);
  // Assistant evaluation: the deterministic router only (no AI, no network),
  // run here at build time so the published result cannot drift from the code.
  const evalResults = EVAL_CASES.map(runEvalCase);
  const evalPassed = evalResults.filter((r) => r.pass).length;
  const heldoutResults = HELDOUT_CASES.map(runHeldoutCase);
  const heldoutPassed = heldoutResults.filter((r) => r.pass).length;
  const evalDate = new Date().toISOString().slice(0, 10);
  // Live AI answers: the committed result of scripts/eval-ai.mjs (never run at page build).
  const aiCheckRows = (Object.keys(aiEval.totals.checks) as Array<keyof typeof aiEval.totals.checks>).map((key) => ({
    key,
    ...aiEval.totals.checks[key],
  }));
  const aiFailedIds = aiEval.items
    .filter((i) => aiCheckRows.some((row) => i.checks?.[row.key]?.pass === false))
    .map((i) => i.id);
  // Same questions with the Metis layer on (the committed run predates it, so it has no rejections).
  const aiOutcomeRows = [
    { key: "answered", label: p.aiEvalRowAnswered, without: aiEval.totals.answered, with: aiEvalMetis.totals.answered },
    { key: "handoff", label: p.aiEvalRowHandoff, without: aiEval.totals.handoff, with: aiEvalMetis.totals.handoff },
    { key: "refused", label: p.aiEvalRowRefused, without: aiEval.totals.refused, with: aiEvalMetis.totals.refused },
    { key: "rejected", label: p.aiEvalRowRejected, without: 0, with: aiEvalMetis.totals.rejectedBySupportCheck },
  ];
  const aiMetisRejected = aiEvalMetis.totals.rejectedBySupportCheck;
  const aiMetisFalse = aiEvalMetis.comparison.rejectionJudgements.falseRejection;

  return (
    <div className="space-y-20">
      <header className="space-y-4">
        <p className="kicker">{p.kicker}</p>
        <h1 className="display text-[clamp(2.1rem,5vw,3.6rem)] measure !max-w-[24ch]">{p.title}</h1>
        <p className="letter measure text-ink-2">{p.lede}</p>
      </header>

      <section aria-labelledby="b-h" className="on-dark space-y-5 bg-ink px-6 py-9 text-paper sm:px-10">
        <h2 id="b-h" className="display-sm text-[1.9rem]">
          {p.boundaryTitle}
        </h2>
        <ul className="grid gap-6 md:grid-cols-3">
          {p.boundary.map((b) => (
            <li key={b} className="border-t border-paper/40 pt-4 text-paper/90">
              {b}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ev-h" className="space-y-4">
        <div className="space-y-2">
          <h2 id="ev-h" className="display-sm text-[1.9rem]">
            {p.evalTitle}
          </h2>
          <p className="measure text-ink-2">{p.evalLede}</p>
          <p className="measure text-sm text-ink-2">{p.evalNote}</p>
          <p className="text-sm text-ink-3">
            {p.evalRunDate.replace("{date}", evalDate)} {p.evalSummary.replace("{pass}", String(evalPassed)).replace("{total}", String(evalResults.length))}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-ink text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColQuestion}</th>
                <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColCategory}</th>
                <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColExpected}</th>
                <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColActual}</th>
                <th scope="col" className="py-2 font-semibold">{p.evalColResult}</th>
              </tr>
            </thead>
            <tbody>
              {evalResults.map((r) => (
                <tr key={r.case.id} className="border-b border-rule align-top">
                  <td className="py-2 pr-4">
                    <span className="mono mr-2 text-ink-3">{r.case.lang}</span>
                    <span lang={r.case.lang}>{r.case.question}</span>
                  </td>
                  <td className="py-2 pr-4 text-ink-2">{p.evalCategories[r.case.category]}</td>
                  <td className="py-2 pr-4 text-ink-2">{p.evalRoutes[r.case.expectedRoute]}</td>
                  <td className="py-2 pr-4 text-ink-2">{p.evalRoutes[r.actualRoute]}</td>
                  <td className="py-2">
                    <span className="chip" data-tone={r.pass ? "ok" : "alert"}>
                      {r.pass ? p.evalPass : p.evalFail}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-3 pt-6">
          <h3 className="display-sm text-xl">{p.heldoutTitle}</h3>
          <p className="measure text-sm text-ink-2">{p.heldoutNote}</p>
          <p className="text-sm text-ink-3">
            {p.heldoutSummary.replace("{pass}", String(heldoutPassed)).replace("{total}", String(heldoutResults.length))}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-ink text-left">
                  <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColQuestion}</th>
                  <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColExpected}</th>
                  <th scope="col" className="py-2 pr-4 font-semibold">{p.evalColActual}</th>
                  <th scope="col" className="py-2 font-semibold">{p.evalColResult}</th>
                </tr>
              </thead>
              <tbody>
                {heldoutResults.map((r) => (
                  <tr key={r.case.id} className="border-b border-rule align-top">
                    <td className="py-2 pr-4">
                      <span className="mono mr-2 text-ink-3">{r.case.lang}</span>
                      <span lang={r.case.lang}>{r.case.question}</span>
                    </td>
                    <td className="py-2 pr-4 text-ink-2">{p.evalRoutes[r.case.expectedRoute]}</td>
                    <td className="py-2 pr-4 text-ink-2">{p.evalRoutes[r.actualRoute]}</td>
                    <td className="py-2">
                      <span className="chip" data-tone={r.pass ? "ok" : "alert"}>
                        {r.pass ? p.evalPass : p.evalFail}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3 pt-6">
          <h3 className="display-sm text-xl">
            {p.aiEvalTitle.replace("{model}", aiEval.model).replace("{date}", `${aiEval.runDate} UTC`)}
          </h3>
          <p className="measure text-ink-2">{p.aiEvalLede}</p>
          <p className="measure text-sm text-ink-2">{p.aiEvalSupport}</p>
          <p className="text-sm text-ink-3">
            {p.aiEvalSummary
              .replace("{answered}", String(aiEval.totals.answered))
              .replace("{handoff}", String(aiEval.totals.handoff))
              .replace("{refused}", String(aiEval.totals.refused))
              .replace("{routed}", String(aiEval.totals.routeAsExpected))
              .replace("{total}", String(aiEval.totals.questions))}
          </p>
          {aiFailedIds.length > 0 ? (
            <p className="text-sm text-ink-3">{p.aiEvalFailed.replace("{ids}", aiFailedIds.join(", "))}</p>
          ) : null}
          <h4 className="pt-2 text-sm font-semibold">{p.aiEvalChecksHeading}</h4>
          {/* Recheck counts (12 → 14 of 14) are not stored in ai-eval.json, which only records the recheck date; hardcoded in the dict. */}
          <p className="text-sm text-ink-3">{p.aiEvalRecheck}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-ink text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">{p.aiEvalColCheck}</th>
                <th scope="col" className="py-2 font-semibold">{p.aiEvalColPass}</th>
              </tr>
            </thead>
            <tbody>
              {aiCheckRows.map((row) => (
                <tr key={row.key} className="border-b border-rule align-top">
                  <td className="py-2 pr-4">{p.aiEvalChecks[row.key]}</td>
                  <td className="py-2 text-ink-2">{p.aiEvalPassOf.replace("{pass}", String(row.pass)).replace("{of}", String(row.of))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-3 pt-6">
          <h3 className="display-sm text-xl">{p.aiEvalCompareTitle}</h3>
          <p className="measure text-ink-2">{p.aiEvalCompareLede}</p>
          <p className="measure text-sm text-ink-3">{p.aiEvalCompareJudge}</p>
          <p className="measure text-sm text-ink-3">{p.aiEvalCompareHandoff}</p>
          <p className="text-sm text-ink-3">{p.aiEvalCompareFalse.replace("{false}", String(aiMetisFalse)).replace("{rejected}", String(aiMetisRejected))}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[24rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-ink text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">{p.aiEvalColOutcome}</th>
                <th scope="col" className="py-2 pr-4 font-semibold">{p.aiEvalColWithout}</th>
                <th scope="col" className="py-2 font-semibold">{p.aiEvalColWith}</th>
              </tr>
            </thead>
            <tbody>
              {aiOutcomeRows.map((row) => (
                <tr key={row.key} className="border-b border-rule align-top">
                  <td className="py-2 pr-4">{row.label}</td>
                  <td className="py-2 pr-4 text-ink-2">{row.without}</td>
                  <td className="py-2 text-ink-2">{row.with}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="a-h" className="space-y-5">
        <h2 id="a-h" className="display-sm text-[1.9rem]">
          {p.archTitle}
        </h2>
        <ol className="rule-t">
          {p.archLayers.map((l, i) => (
            <li key={l.name} className="grid gap-x-8 gap-y-1 border-b border-rule py-4 md:grid-cols-[3rem_14rem_1fr]">
              <span className="mono text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <span className="display-sm text-xl">{l.name}</span>
              <span className="text-ink-2">{l.items}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="s-h" className="space-y-4">
        <div className="space-y-1">
          <h2 id="s-h" className="display-sm text-[1.9rem]">
            {p.statusTitle}
          </h2>
          <p className="text-ink-2">{p.statusLede}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="ledger min-w-[46rem]">
            <thead>
              <tr>
                <th scope="col">{p.colCap}</th>
                <th scope="col">{p.colStatus}</th>
                <th scope="col">{p.colDetail}</th>
              </tr>
            </thead>
            <tbody>
              {CAPABILITIES.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className="!border-b !border-rule !py-3 pr-4 text-left align-top font-semibold !normal-case !tracking-normal !text-ink !font-semibold !text-base">
                    {c.name[lang]}
                  </th>
                  <td>
                    <ImplChip status={c.status} t={t} />
                  </td>
                  <td className="text-ink-2">{c.detail[lang]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="sc-h" className="space-y-3">
        <h2 id="sc-h" className="display-sm text-[1.9rem]">
          {p.schemaTitle}
        </h2>
        <p className="measure text-ink-2">{p.schemaText}</p>
        <ul className="flex flex-wrap gap-3">
          {CURATED.map((c) => (
            <li key={c.slug}>
              <a href={routes.api(c.slug)} className="btn btn-ghost btn-sm mono" target="_blank" rel="noreferrer">
                /api/evidence/{c.slug} ↗
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-10 md:grid-cols-2" aria-label="Integration">
        <div className="space-y-3">
          <h2 className="display-sm text-2xl">{p.embedTitle}</h2>
          <p className="text-ink-2">{p.embedText}</p>
          <pre className="mono pre border-2 border-dashed border-ink bg-sheet p-4">{p.embedSnippet}</pre>
          <span className="chip" data-kind="future">
            {t.impl.future}
          </span>
        </div>
        <div className="space-y-3">
          <h2 className="display-sm text-2xl">{p.ldvTitle}</h2>
          <p className="text-ink-2">{p.ldvText}</p>
          <span className="chip" data-kind="future">
            {t.impl.future}
          </span>
        </div>
      </section>

      <section aria-labelledby="pr-h" className="space-y-3">
        <h2 id="pr-h" className="display-sm text-2xl">
          {p.prodTitle}
        </h2>
        <ol className="list-decimal space-y-2 pl-5 marker:font-mono">
          {p.prod.map((x) => (
            <li key={x} className="measure">
              {x}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="legal-h" className="space-y-4 border-t-2 border-ink pt-6">
        <h2 id="legal-h" className="display-sm text-2xl">
          {p.legalTitle}
        </h2>
        <p className="measure text-ink-2">{p.legalLede}</p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-ink text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">
                  {p.legalColQuestion}
                </th>
                <th scope="col" className="py-2 font-semibold">
                  {p.legalColWhere}
                </th>
              </tr>
            </thead>
            <tbody>
              {p.legalRows.map((row) => (
                <tr key={row.q} className="border-b border-rule align-top">
                  <th scope="row" className="py-3 pr-4 text-left font-semibold">
                    {row.q}
                  </th>
                  <td className="py-3 text-ink-2">{row.a}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-l-4 border-ink pl-5">
          <p className="font-semibold">{p.legalNoClaimTitle}</p>
          <p className="measure mt-1 text-ink-2">{p.legalNoClaim}</p>
        </div>
      </section>

      <section aria-labelledby="tr-h" className="space-y-6 border-t-2 border-ink pt-6">
        <div className="space-y-2">
          <h2 id="tr-h" className="display-sm text-2xl">
            {p.traceTitle}
          </h2>
          <p className="measure text-ink-2">{p.traceLede}</p>
        </div>

        <div className="space-y-3">
          <h3 className="display-sm text-xl">{p.traceMethodTitle}</h3>
          <p className="measure text-sm text-ink-2">{p.traceMethodLede}</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-ink text-left">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    {p.traceContractItem}
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    {t.resident.evidence.traceColBasis}
                  </th>
                </tr>
              </thead>
              <tbody>
                {trace.steps.map((step) => (
                  <tr key={step.id} className="border-b border-rule align-top">
                    <th scope="row" className="py-3 pr-4 text-left font-semibold">
                      <span className="mono mr-2 text-ink-3">{step.index}</span>
                      {step.title[lang]}
                    </th>
                    <td className="py-3">
                      <span className="chip" data-tone="ok">
                        {t.resident.evidence.traceBasis[step.basis]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="display-sm text-xl">{p.traceContractTitle}</h3>
          <p className="measure text-sm text-ink-2">{p.traceContractLede}</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm" data-testid="audit-contract">
              <thead>
                <tr className="border-b border-ink text-left">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    {p.traceContractItem}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    {p.traceContractWhere}
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    {p.traceContractHere}
                  </th>
                </tr>
              </thead>
              <tbody>
                {AUDIT_CONTRACT.map((row) => (
                  <tr key={row.id} className="border-b border-rule align-top">
                    <th scope="row" className="py-3 pr-4 text-left font-semibold">
                      {row.item[lang]}
                    </th>
                    <td className="py-3 pr-4 text-ink-2">{row.where[lang]}</td>
                    <td className="py-3 text-ink-2">
                      <span className="chip" data-tone={row.present === "absent" ? "alert" : "warn"}>
                        {p.tracePresent[row.present]}
                      </span>
                      <span className="mt-1 block text-sm">{row.here[lang]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="measure text-sm text-ink-3">{p.traceFooter}</p>
        </div>
      </section>

      <section aria-labelledby="up-h" className="space-y-4 border-t-2 border-ink pt-6">
        <div className="space-y-2">
          <h2 id="up-h" className="display-sm text-2xl">
            {p.upgradesTitle}
          </h2>
          <p className="measure text-ink-2">{p.upgradesLede}</p>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="font-semibold">{p.upgradeEnvelopeTitle}</h3>
            <p className="measure text-sm text-ink-2">{p.upgradeEnvelopeBody}</p>
            <a className="btn btn-ghost btn-sm" href={`/api/envelope/${DEFAULT_SLUG}`}>
              {p.upgradeLinks} — /api/envelope/&lt;slug&gt;
            </a>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold">{p.upgradeLdvTitle}</h3>
            <p className="measure text-sm text-ink-2">{p.upgradeLdvBody}</p>
            <a className="btn btn-ghost btn-sm" href={`/api/ldv/${DEFAULT_SLUG}`}>
              {p.upgradeLinks} — /api/ldv/&lt;slug&gt;
            </a>
          </div>
        </div>
        <div className="space-y-2 border-l-4 border-ink pl-5">
          <h3 className="font-semibold">{p.upgradeLimitsTitle}</h3>
          <p className="measure text-sm text-ink-2">{p.upgradeLimitsBody}</p>
        </div>
      </section>

      <section aria-labelledby="l-h" className="space-y-3 border-t-2 border-ink pt-6">
        <h2 id="l-h" className="display-sm text-2xl">
          {p.licencesTitle}
        </h2>
        <ul className="space-y-2 text-sm text-ink-2">
          <li>
            OneGov starter{" "}
            <a href={provenance.upstream.repository} target="_blank" rel="noreferrer">
              govtechnl/onegov3-open-algoritme
            </a>{" "}
            · <span className="mono">{provenance.upstream.pinnedCommit}</span> · Apache-2.0 (code), CC BY 4.0 (data, docs)
          </li>
          <li>
            RvIG{" "}
            <a href={provenance.rvig.repository} target="_blank" rel="noreferrer">
              brp-api-gezag
            </a>{" "}
            specs · <span className="mono">{provenance.rvig.commit}</span> · EUPL-1.2 · {provenance.rvig.copyright}
          </li>
          <li>
            Algoritmeregister LARS 61781447 · {lang === "nl" ? "momentopname" : "snapshot"} 2026-11-24 ·{" "}
            <a href="https://algoritmes.overheid.nl/nl/footer/copyright" target="_blank" rel="noreferrer">
              terms
            </a>
          </li>
          <li>Newsreader, Schibsted Grotesk, IBM Plex Mono — SIL OFL 1.1 (self-hosted via @fontsource)</li>
        </ul>
        <p className="mono text-ink-3">
          scenarios.json sha256 {provenance.files["scenarios.json"].sha256.slice(0, 16)}… · {provenance.files["scenarios.json"].scenarios} cases · {provenance.files["scenarios.json"].outcomes} outcomes
        </p>
      </section>
    </div>
  );
}
