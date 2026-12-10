"use client";
/**
 * Action-oriented resident overview: what this example says, what is known vs
 * unknown, why it is not a real decision, and what to do next — plus optional
 * read-aloud of the same reviewed text.
 */
import Link from "next/link";
import type { Lang, EvidencePackage } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import type { ResidentViewId } from "@/lib/url-state";
import { fmt, routes } from "@/lib/i18n";
import { dutchRuleQuoted } from "@/lib/evidence/reason";
import { DutchMark } from "./DutchMark";
import { ReadAloud } from "./ReadAloud";
import { nextStepsFor } from "@/lib/next-steps";

export function StartBlock({
  pkg,
  lang,
  t,
  onSelect,
  demo = false,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  onSelect: (view: ResidentViewId) => void;
  demo?: boolean;
}) {
  const s = t.resident.start;
  // The four cards answer the resident's four questions, in order, and their
  // content comes from the package — not from case-specific prose:
  //   1 what came out  2 why (generated sentence)  3 what is not established
  //   4 what can you do
  const outcome = pkg.outcomes[0]?.statement[lang] ?? pkg.summary[lang];
  const outcomeDutch = pkg.outcomes[0]?.term.nl;
  const steps = nextStepsFor(pkg.domain, lang);
  const nextText = steps ? (
    <>
      <ol className="mt-2 list-decimal space-y-2 pl-5" data-testid="next-steps">
        {steps.steps.map((step) => (
          <li key={step.text}>
            {step.text}
            {step.href && (
              <>
                {" "}
                <a className="font-semibold" href={step.href} target="_blank" rel="noopener noreferrer">
                  {lang === "en" ? "Official source" : "Officiële bron"}
                </a>
              </>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-2">{steps.closing}</p>
    </>
  ) : (
    s.next.text
  );
  const cards = [
    { title: s.say.title, text: <DutchMark text={outcome} lang={lang} dutch={[outcomeDutch]} /> },
    {
      title: s.why.title,
      text: (
        <DutchMark
          text={pkg.reasonSentence?.[lang] ?? s.why.fallback}
          lang={lang}
          dutch={[dutchRuleQuoted(pkg.rules[0]), outcomeDutch]}
        />
      ),
    },
    { title: s.unknown.title, text: pkg.unknowns[0]?.[lang] ?? s.unknown.fallback },
    { title: s.next.title, text: nextText },
  ];
  const readText = `${pkg.summary[lang]} ${s.boundary}`;

  return (
    <section className="start-block" aria-labelledby="start-title">
      <p className="kicker">{s.kicker}</p>
      <h2 id="start-title" className="display-sm text-[1.9rem]">
        {s.title}
      </h2>
      <p className="measure">{s.lede}</p>
      {demo && (
        <p className="start-facts">
          <span className="chip" data-tone="ok">
            {fmt(s.factsN, { n: String(pkg.facts.length) })}
          </span>
          <span className="chip" data-tone="warn">
            {fmt(s.unknownsN, { n: String(pkg.unknowns.length) })}
          </span>
        </p>
      )}
      <ol className="start-cards">
        {cards.map((card, i) => (
          <li className="sheet start-card" key={card.title}>
            <p className="start-num mono" aria-hidden="true">
              {i + 1}
            </p>
            <h3 className="start-card-title">{card.title}</h3>
            <div className="small">{card.text}</div>
          </li>
        ))}
      </ol>
      <p className="start-boundary" role="note">
        {s.boundary}
      </p>
      <div className="start-ctas">
        <button type="button" className="btn" onClick={() => onSelect("why")}>
          {s.ctas.why}
        </button>
        <button type="button" className="btn" onClick={() => onSelect("ask")}>
          {s.ctas.ask}
        </button>
        <Link className="btn btn-ghost" href={routes.problem(lang, pkg.slug)}>
          {s.ctas.prepare}
        </Link>
        <Link className="btn btn-ghost" href={routes.help(lang, pkg.slug)}>
          {s.ctas.help}
        </Link>
      </div>
      <ReadAloud text={readText} title={s.title} lang={lang} t={t} />
    </section>
  );
}
