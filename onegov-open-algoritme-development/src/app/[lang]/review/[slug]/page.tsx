import { notFound } from "next/navigation";
import { ReviewerView } from "@/components/ReviewerView";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { getDict, isLang } from "@/lib/i18n";

export function generateStaticParams() {
  return (["nl", "en"] as const).flatMap((lang) => curatedSlugs().map((slug) => ({ lang, slug })));
}

export default async function ReviewPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  if (!isLang(lang)) notFound();
  const pkg = buildPackage(decodeURIComponent(slug));
  if (!pkg) notFound();
  // key: remount per case so selection, statuses and the activity log never
  // leak from the previously viewed case.
  return <ReviewerView key={pkg.slug} pkg={pkg} lang={lang} t={getDict(lang)} />;
}
