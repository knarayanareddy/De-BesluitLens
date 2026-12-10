import Link from "next/link";
import { notFound } from "next/navigation";
import { KindChip } from "@/components/Chips";
import { CURATED } from "@/lib/evidence/content";
import { buildPackage, ZORG_SLUG } from "@/lib/evidence/build";
import { getDict, isLang, routes } from "@/lib/i18n";
import { isEmpty, ZORG_SNAPSHOT } from "@/lib/registration";
import type { L10n, SourceKind } from "@/lib/evidence/types";

function formatSnapshotDate(isoDate: string, lang: "nl" | "en"): string {
  return new Intl.DateTimeFormat(lang === "nl" ? "nl-NL" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

const SPECIMEN: { kind: SourceKind; text: L10n }[] = [
  {
    kind: "public_legal_text",
    text: {
      nl: "Voor een paspoort voor een kind onder de 18 is toestemming nodig van iedereen die het gezag heeft.",
      en: "For a passport for a child under 18, consent is needed from everyone who holds gezag.",
    },
  },
  {
    kind: "public_register_metadata",
    text: {
      nl: "Het algoritme van RvIG leidt af wie gezag heeft. Het besluit neemt een gemeente.",
      en: "RvIG's algorithm derives who holds gezag. A municipality takes the decision.",
    },
  },
  {
    kind: "starter_fixture",
    text: {
      nl: "Bij deze gegevens verwachten de openbare regels: gezamenlijk ouderlijk gezag.",
      en: "With these data, the public rules expect: joint parental authority.",
    },
  },
  {
    kind: "unavailable",
    text: {
      nl: "Welke stappen een echte uitvoering doorloopt, is niet waargenomen.",
      en: "Which steps a real execution passes through has not been observed.",
    },
  },
  {
    kind: "synthetic_event",
    text: {
      nl: "D+0 09:15 — gegevens opgevraagd. (Gesimuleerd.)",
      en: "D+0 09:15 — data requested. (Simulated.)",
    },
  },
];

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getDict(lang);
  const h = t.home;
  const first = CURATED[0].slug;
  const leadCase = "gezag-niet-te-bepalen";
  const zorg = buildPackage(ZORG_SLUG);
  // Dated fact from the stored register snapshot; nothing is rendered once the field is filled.
  const registerFact = isEmpty(ZORG_SNAPSHOT.record.objection_procedure)
    ? {
        text: h.registerFact.text
          .replace("{date}", formatSnapshotDate(ZORG_SNAPSHOT.retrieved, lang))
          .replace("{lars}", ZORG_SNAPSHOT.record.lars),
        link: h.registerFact.link,
      }
    : null;

  return (
    <div className="space-y-24">
      {/* hero */}
      <section className="grid items-start gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <div className="space-y-7">
          <p className="kicker">{h.kicker}</p>
          <h1 className="display text-[clamp(2.4rem,6.2vw,4.6rem)]">{h.title}</h1>
          <p className="letter measure text-ink-2">{h.lede}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
            <Link href={routes.resident(lang, leadCase)} className="btn">
              {h.ctaPrimary}
            </Link>
            <Link href={routes.resident(lang, ZORG_SLUG)} className="font-semibold underline underline-offset-4">
              {h.ctaSecondary}
            </Link>
          </div>
        </div>

        <figure className="sheet p-5 sm:p-6" aria-label={lang === "nl" ? "Voorbeeld van een geannoteerde uitleg" : "Example of an annotated explanation"}>
          <figcaption className="kicker mb-4 flex items-center justify-between gap-3">
            <span>{lang === "nl" ? "Elke zin zegt waar hij op rust" : "Every sentence says what it rests on"}</span>
            <span className="chip" data-tone="demo">
              {lang === "nl" ? "voorbeeld" : "example"}
            </span>
          </figcaption>
          <ol className="divide-y divide-rule">
            {SPECIMEN.map((s, i) => (
              <li key={i} className="grid gap-2 py-3.5 sm:grid-cols-[11.5rem_1fr] sm:gap-4">
                <div>
                  <KindChip kind={s.kind} t={t} />
                </div>
                <p className="letter !text-[1.05rem] leading-snug">{s.text[lang]}</p>
              </li>
            ))}
          </ol>
        </figure>
      </section>

      {/* measured register finding: derived from the stored Zorgtoeslag snapshot, rendered only while the field is empty */}
      {registerFact && (
        <section aria-labelledby="register-fact-h" className="rule-t space-y-3 pt-4">
          <h2 id="register-fact-h" className="kicker">
            {h.registerFactTitle}
          </h2>
          <p className="measure text-ink-2">{registerFact.text}</p>
          <Link href={routes.owner(lang, ZORG_SLUG)} className="font-semibold">
            {registerFact.link} →
          </Link>
        </section>
      )}

      {/* organisations and reviewers: separated from the resident entry above */}
      <section aria-labelledby="org-h" className="space-y-24 rule-t pt-16">
        <div className="space-y-4">
          <h2 id="org-h" className="display text-[clamp(2.2rem,5vw,3.6rem)]">
            {h.orgTitle}
          </h2>
          <p className="font-semibold text-ink">{h.productTitle}</p>
          <p className="measure text-ink-2">{h.orgLede}</p>
        </div>

        {/* strata */}
        <section aria-labelledby="layers-h" className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            <h3 id="layers-h" className="display-sm text-[clamp(1.7rem,3.4vw,2.4rem)]">
              {h.layersTitle}
            </h3>
            <p className="measure text-ink-2">{h.layersLede}</p>
          </div>
          <ol className="rule-t">
            {h.layers.map((l, i) => (
              <li key={l.name} className="stratum">
                <div className="swatch" data-i={i} aria-hidden="true" />
                <div className="grid gap-x-6 sm:grid-cols-[8rem_1fr]">
                  <p className="display-sm text-xl">{l.name}</p>
                  <p className="text-ink-2">
                    {l.what}
                    <br />
                    <span className="font-semibold text-ink">
                      {lang === "nl" ? "Maar: " : "But: "}
                      {l.cannot}.
                    </span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* cases */}
        <section aria-labelledby="cases-h" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-3">
              <h3 id="cases-h" className="display-sm text-[clamp(1.7rem,3.4vw,2.4rem)]">
                {h.casesTitle}
              </h3>
              <p className="measure text-ink-2">{h.casesLede}</p>
            </div>
            <Link href={routes.library(lang)} className="btn btn-ghost btn-sm">
              {t.common.nav.library} →
            </Link>
          </div>
          <ol className="rule-t">
            {CURATED.map((c, i) => (
              <li key={c.slug} className="grid gap-4 border-b border-rule py-6 md:grid-cols-[3rem_1.3fr_1fr] md:gap-8">
                <span className="display text-4xl text-ink-3" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="space-y-2">
                  <p className="kicker">
                    {h.sourceCase} · <span className="normal-case tracking-normal">{c.scenarioId}</span>
                  </p>
                  <h4 className="display-sm text-[1.5rem]">{c.headline[lang]}</h4>
                  <p className="text-ink-2 measure">{c.summary[lang]}</p>
                </div>
                <div className="flex flex-col items-start gap-2 md:items-end md:justify-center">
                  <span className="chip" data-tone="quiet">
                    {c.badge[lang]}
                  </span>
                  <div className="flex flex-wrap gap-2 md:justify-end">
                    <Link href={routes.resident(lang, c.slug)} className="btn btn-sm">
                      {h.openCase}
                      <span className="sr-only">: {c.headline[lang]}</span>
                    </Link>
                    <Link href={routes.reviewer(lang, c.slug)} className="btn btn-ghost btn-sm">
                      {h.openReview}
                      <span className="sr-only">: {c.headline[lang]}</span>
                    </Link>
                  </div>
                </div>
              </li>
            ))}
            {zorg && (
              <li className="grid gap-4 border-b border-rule py-6 md:grid-cols-[3rem_1.3fr_1fr] md:gap-8">
                <span className="display text-4xl text-ink-3" aria-hidden="true">
                  {CURATED.length + 1}
                </span>
                <div className="space-y-2">
                  <p className="kicker">
                    {t.domains.zorgtoeslag} · <span className="normal-case tracking-normal">{zorg.slug}</span>
                  </p>
                  <h4 className="display-sm text-[1.5rem]">{zorg.headline[lang]}</h4>
                  <p className="text-ink-2 measure">{zorg.summary[lang]}</p>
                </div>
                <div className="flex flex-col items-start gap-2 md:items-end md:justify-center">
                  <span className="chip" data-tone="quiet">
                    {lang === "nl" ? "Fictieve voorbeeldbrief" : "Fictional example notice"}
                  </span>
                  <div className="flex flex-wrap gap-2 md:justify-end">
                    <Link href={routes.resident(lang, zorg.slug)} className="btn btn-sm">
                      {h.openCase}
                      <span className="sr-only">: {zorg.headline[lang]}</span>
                    </Link>
                    <Link href={routes.reviewer(lang, zorg.slug)} className="btn btn-ghost btn-sm">
                      {h.openReview}
                      <span className="sr-only">: {zorg.headline[lang]}</span>
                    </Link>
                  </div>
                </div>
              </li>
            )}
          </ol>
          <div className="space-y-2 pt-4">
            <Link href={routes.compare(lang)} className="btn btn-ghost">
              {h.compareCta}
            </Link>
            <p className="text-sm text-ink-3 measure">{h.compareLede}</p>
          </div>
        </section>

        {/* roles */}
        <section aria-labelledby="roles-h" className="space-y-6">
          <div className="space-y-3">
            <h3 id="roles-h" className="display-sm text-[clamp(1.7rem,3.4vw,2.4rem)]">
              {h.rolesTitle}
            </h3>
            <p className="measure text-ink-2">{h.rolesLede}</p>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {h.roleCards.map((r, i) => {
              const href = [routes.resident(lang, first), routes.reviewer(lang, first), routes.owner(lang, first)][i];
              return (
                <div key={r.role} className="rule-t space-y-3 pt-4">
                  <h4 className="display-sm text-xl">{r.role}</h4>
                  <p className="text-ink-2">{r.text}</p>
                  <Link href={href} className="font-semibold">
                    {t.common.open}
                    <span aria-hidden="true"> →</span>
                    <span className="sr-only">: {r.role}</span>
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* honesty */}
        <section aria-labelledby="honest-h" className="on-dark bg-ink px-6 py-10 text-paper sm:px-10">
          <h3 id="honest-h" className="display-sm mb-6 text-[clamp(1.6rem,3vw,2.2rem)]">
            {h.honestTitle}
          </h3>
          <ul className="grid gap-6 md:grid-cols-3">
            {h.honest.map((p) => (
              <li key={p} className="border-t border-paper/40 pt-4 text-paper/90">
                {p}
              </li>
            ))}
          </ul>
          <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            <Link href={routes.platform(lang)} className="!text-tape font-semibold">
              {t.common.nav.platform} →
            </Link>
            <Link href={routes.about(lang)} className="!text-tape font-semibold">
              {h.limitsLink} →
            </Link>
          </p>
        </section>
      </section>
    </div>
  );
}
