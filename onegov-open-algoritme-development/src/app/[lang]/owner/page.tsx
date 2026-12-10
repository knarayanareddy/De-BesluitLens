import { notFound } from "next/navigation";
import { OwnerView } from "@/components/OwnerView";
import { ZorgOwnerView } from "@/components/ZorgOwnerView";
import { buildPackage } from "@/lib/evidence/build";
import { DEFAULT_SLUG } from "@/lib/evidence/content";
import { getDict, isLang } from "@/lib/i18n";

export default async function OwnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ case?: string }>;
}) {
  const { lang } = await params;
  const { case: c } = await searchParams;
  if (!isLang(lang)) notFound();
  // An explicitly provided but unknown case slug must NOT fall back to the
  // default register: that would create a false owner association (brief §6.1).
  const requested = c ? decodeURIComponent(c) : null;
  const pkg = requested ? buildPackage(requested) : buildPackage(DEFAULT_SLUG);
  if (!pkg) notFound();
  const t = getDict(lang);
  if (pkg.domain === "zorgtoeslag") {
    return (
      <ZorgOwnerView
        lang={lang}
        t={t}
        pkg={pkg}
        registerUrl="https://algoritmes.overheid.nl/nl/algoritme/39548375"
        caseLink={{
          slug: pkg.slug,
          headline: pkg.headline,
          justified: pkg.algorithmRole.registerLinkJustifiedFor,
          notJustified: pkg.algorithmRole.registerLinkNotJustifiedFor,
        }}
      />
    );
  }
  return (
    <OwnerView
      lang={lang}
      t={t}
      caseLink={{
        slug: pkg.slug,
        headline: pkg.headline,
        justified: pkg.algorithmRole.registerLinkJustifiedFor,
        notJustified: pkg.algorithmRole.registerLinkNotJustifiedFor,
      }}
    />
  );
}
