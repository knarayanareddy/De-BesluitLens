import { notFound } from "next/navigation";
import { CompareView, type CompareEntry } from "@/components/CompareView";
import { buildPackage, curatedSlugs, DEFAULT_SLUG, listLibrary } from "@/lib/evidence/build";
import { getDict, isLang } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function pick(pkg: ReturnType<typeof buildPackage>): string | null {
  return pkg ? pkg.slug : null;
}

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { lang } = await params;
  const { a, b } = await searchParams;
  if (!isLang(lang)) notFound();
  const t = getDict(lang);

  const curated = curatedSlugs();
  const slugA = (() => {
    const parsed = a ? pick(buildPackage(decodeURIComponent(a))) : null;
    return parsed ?? DEFAULT_SLUG;
  })();
  const slugB = (() => {
    if (b) return pick(buildPackage(decodeURIComponent(b)));
    return curated.find((s) => s !== slugA) ?? null;
  })();

  const pkgA = buildPackage(slugA);
  const pkgB = slugB ? buildPackage(slugB) : null;
  if (!pkgA) notFound();

  const entries: CompareEntry[] = listLibrary().map((e) => ({
    slug: e.slug,
    title: e.title,
    curated: e.curated,
    perspective: e.perspective,
  }));

  return <CompareView lang={lang} t={t} a={pkgA} b={pkgB} entries={entries} />;
}
