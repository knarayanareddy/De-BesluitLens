import { notFound } from "next/navigation";
import { TimelineView } from "@/components/TimelineView";
import { UnsupportedNotice } from "@/components/UnsupportedNotice";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { getDict, isLang } from "@/lib/i18n";
import { parseTimelineState } from "@/lib/url-state";

export function generateStaticParams() {
  return (["nl", "en"] as const).flatMap((lang) => curatedSlugs().map((slug) => ({ lang, slug })));
}

export default async function TimelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; slug: string }>;
  searchParams: Promise<{ state?: string }>;
}) {
  const { lang, slug } = await params;
  const { state } = await searchParams;
  if (!isLang(lang)) notFound();
  const pkg = buildPackage(decodeURIComponent(slug));
  if (!pkg) notFound();
  const t = getDict(lang);
  if (pkg.domain === "zorgtoeslag") {
    const u = t.zorg.unsupported;
    return (
      <UnsupportedNotice
        lang={lang}
        slug={pkg.slug}
        kicker={u.kicker}
        title={u.timelineTitle}
        text={u.timelineText}
        backLabel={u.back}
      />
    );
  }
  return <TimelineView pkg={pkg} lang={lang} t={t} initialState={parseTimelineState(state)} />;
}
