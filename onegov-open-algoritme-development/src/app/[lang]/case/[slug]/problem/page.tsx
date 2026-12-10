import { notFound } from "next/navigation";
import { ProblemWizard } from "@/components/ProblemWizard";
import { UnsupportedNotice } from "@/components/UnsupportedNotice";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { getDict, isLang } from "@/lib/i18n";
import type { PathId } from "@/lib/evidence/types";
import { parseWizardStep } from "@/lib/url-state";

export function generateStaticParams() {
  return (["nl", "en"] as const).flatMap((lang) => curatedSlugs().map((slug) => ({ lang, slug })));
}

export default async function ProblemPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; slug: string }>;
  searchParams: Promise<{ path?: string; step?: string }>;
}) {
  const { lang, slug } = await params;
  const { path, step } = await searchParams;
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
        title={u.problemTitle}
        text={u.problemText}
        backLabel={u.back}
      />
    );
  }
  const valid = (["correct", "question", "review", "objection"] as const).find((p) => p === path) ?? null;
  // ?step= is validated server-side so a refresh or language switch (which
  // keeps the query string) resumes the wizard at the same step.
  return (
    <ProblemWizard key={pkg.slug} pkg={pkg} lang={lang} t={t} initialPath={valid as PathId | null} initialStep={parseWizardStep(step)} />
  );
}
