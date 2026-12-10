import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict, isLang, routes } from "@/lib/i18n";
import { LocalDataPanel } from "@/components/LocalDataPanel";
import { PINNED_COMMIT, RVIG } from "@/lib/evidence/build";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: getDict(lang).about.title } : {};
}

export default async function AboutPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getDict(lang);
  const a = t.about;
  const cols: { title: string; items: string[]; kind: string }[] = [
    { title: a.real, items: a.realItems, kind: "local_execution" },
    { title: a.simulated, items: a.simItems, kind: "synthetic_event" },
    { title: a.notBuilt, items: a.notItems, kind: "unavailable" },
  ];
  const p = a.panel;
  const fill = (s: string) => s.replace("{rvig}", RVIG.commit.slice(0, 7)).replace("{starter}", PINNED_COMMIT.slice(0, 7));
  const parts = [
    { title: p.realTitle, items: p.real, kind: "public_register_metadata" },
    { title: p.inventedTitle, items: p.invented, kind: "fictional_decision" },
    { title: p.generatedTitle, items: p.generated, kind: "local_execution" },
  ];
  return (
    <div className="space-y-14">
      <header className="space-y-4">
        <h1 className="display text-[clamp(2.1rem,5vw,3.6rem)]">{a.title}</h1>
        <p className="letter measure text-ink-2">{a.lede}</p>
      </header>
      <section id="wat-is-echt" aria-labelledby="wat-is-echt-h" className="scroll-mt-24 space-y-6">
        <div className="space-y-2">
          <h2 id="wat-is-echt-h" className="display-sm text-[1.6rem]">
            {p.title}
          </h2>
          <p className="measure text-ink-2">{p.lede}</p>
        </div>
        <div className="grid gap-8 md:grid-cols-3">
          {parts.map((c) => (
            <div key={c.title} className="space-y-3 border-t-2 border-ink pt-4">
              <p className="font-bold">
                <span className="chip" data-kind={c.kind}>
                  {c.title}
                </span>
              </p>
              <ul className="space-y-3 text-ink-2">
                {c.items.map((i) => (
                  <li key={i}>{fill(i)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <div className="grid gap-8 md:grid-cols-3">
        {cols.map((c) => (
          <section key={c.title} className="space-y-3 border-t-2 border-ink pt-4">
            <h2 className="flex items-center gap-3 font-bold">
              <span className="chip" data-kind={c.kind}>
                {c.title}
              </span>
            </h2>
            <ul className="space-y-3 text-ink-2">
              {c.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <LocalDataPanel t={t} />
      <section className="space-y-3 border-t-2 border-ink pt-4" aria-labelledby="about-cloud">
        <h2 id="about-cloud" className="flex items-center gap-3 font-bold">
          <span className="chip" data-kind="unavailable">
            {a.cloudTitle}
          </span>
        </h2>
        <p className="measure text-ink-2">{a.cloudBody}</p>
        <ul className="space-y-3 text-ink-2">
          {a.cloudItems.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </section>
      <p className="measure">{t.home.honest[0]}</p>
      <p className="flex gap-3">
        <Link href={routes.platform(lang)} className="btn">
          {t.common.nav.platform} →
        </Link>
        <Link href={routes.home(lang)} className="btn btn-ghost">
          {t.common.back}
        </Link>
      </p>
    </div>
  );
}
