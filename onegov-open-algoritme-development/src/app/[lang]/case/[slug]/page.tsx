import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResidentView } from "@/components/ResidentView";
import { ZorgtoeslagView } from "@/components/ZorgtoeslagView";
import { buildPackage, curatedSlugs, inOnderzoekSentence, toelichtingSentence } from "@/lib/evidence/build";
import { sttProvider, ttsConfig } from "@/lib/companion/cloud";
import { metisActive } from "@/lib/companion/metis";
import { getDict, isLang } from "@/lib/i18n";
import { parseDemo, parseResidentView } from "@/lib/url-state";

export function generateStaticParams() {
  return (["nl", "en"] as const).flatMap((lang) => curatedSlugs().map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const { lang, slug } = await params;
  const pkg = isLang(lang) ? buildPackage(slug) : null;
  return pkg && isLang(lang) ? { title: pkg.headline[lang] } : {};
}

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; slug: string }>;
  searchParams: Promise<{ view?: string; demo?: string }>;
}) {
  const { lang, slug } = await params;
  const { view, demo } = await searchParams;
  if (!isLang(lang)) notFound();
  const pkg = buildPackage(decodeURIComponent(slug));
  if (!pkg) notFound();
  const t = getDict(lang);
  // Gezag-only extras (fixture toelichting) never attach to another domain.
  const extras = {
    toelichting: pkg.outcomes.map((o) => toelichtingSentence(o, lang)),
    onderzoek: inOnderzoekSentence(lang),
  };
  // ?view= is validated on the server so the correct tab is in the initial HTML
  // (language switch and shared links keep the disclosure level).
  // AI and cloud voice are optional and disabled by default (see README).
  // Only boolean flags and a provider name reach the browser — never keys.
  const cloud = {
    chat: process.env.GREENPT_API_KEY?.trim()
      ? ("greenpt" as const)
      : process.env.BESLUITLENS_AI_ENDPOINT?.trim()
        ? ("custom" as const)
        : null,
    stt: sttProvider()?.kind ?? null,
    tts: ttsConfig().enabled,
    ...(metisActive() ? { metis: true } : {}),
  };
  if (pkg.domain === "zorgtoeslag") {
    return (
      <ZorgtoeslagView pkg={pkg} lang={lang} t={t} initialView={parseResidentView(view)} cloud={cloud} />
    );
  }
  return (
    <ResidentView
      pkg={pkg}
      lang={lang}
      t={t}
      extras={extras}
      initialView={parseResidentView(view)}
      cloud={cloud}
      demo={parseDemo(demo)}
    />
  );
}
