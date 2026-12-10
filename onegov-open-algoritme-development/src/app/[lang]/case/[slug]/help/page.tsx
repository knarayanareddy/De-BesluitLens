import { notFound } from "next/navigation";
import { HelpView } from "@/components/HelpView";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { getDict, isLang } from "@/lib/i18n";

export function generateStaticParams() {
  return (["nl", "en"] as const).flatMap((lang) => curatedSlugs().map((slug) => ({ lang, slug })));
}

export default async function HelpPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  if (!isLang(lang)) notFound();
  const pkg = buildPackage(decodeURIComponent(slug));
  if (!pkg) notFound();
  return <HelpView pkg={pkg} lang={lang} t={getDict(lang)} />;
}
