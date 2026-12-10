import "../globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DemoBand, Footer, Header } from "@/components/Shell";
import { AskBesluitLens } from "@/components/AskBesluitLens";
import type { CloudFlags } from "@/components/ResidentView";
import { getDict, isLang } from "@/lib/i18n";
import { sttProvider, ttsConfig } from "@/lib/companion/cloud";
import { metisActive } from "@/lib/companion/metis";

export function generateStaticParams() {
  return [{ lang: "nl" }, { lang: "en" }];
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = getDict(lang);
  return {
    title: { default: t.meta.title, template: `%s · BesluitLens` },
    description: t.meta.description,
    robots: { index: false, follow: false },
    alternates: { languages: { nl: "/nl", en: "/en" } },
  };
}

export default async function LangLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getDict(lang);
  // Provider capability booleans only (never keys) for the global companion.
  const cloud: CloudFlags = {
    chat: process.env.GREENPT_API_KEY?.trim()
      ? ("greenpt" as const)
      : process.env.BESLUITLENS_AI_ENDPOINT?.trim()
        ? ("custom" as const)
        : null,
    stt: sttProvider()?.kind ?? null,
    tts: ttsConfig().enabled,
    ...(metisActive() ? { metis: true } : {}),
  };
  return (
    <html lang={lang}>
      <body>
        <a href="#main" className="sr-only-focusable btn left-3 top-12 z-[60]">
          {t.common.skip}
        </a>
        <DemoBand lang={lang} t={t} />
        <Header lang={lang} t={t} />
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-10 outline-none sm:px-6">
          {children}
          {/* Print/PDF only: a printed copy leaves this machine without the
              on-screen banner, so the disclosure travels with the artefact.
              Hidden on screen (see .print-only in globals.css). */}
          <aside className="print-only print-disclosure" aria-hidden="true">
            <p className="print-disclosure-line">{t.print.footer}</p>
            <p className="print-disclosure-context">{t.print.context}</p>
          </aside>
        </main>
        <Footer lang={lang} t={t} />
        {/* Global Ask BesluitLens launcher (reads the route for context). */}
        <Suspense fallback={null}>
          <AskBesluitLens lang={lang} t={t} cloud={cloud} />
        </Suspense>
      </body>
    </html>
  );
}
