import { Suspense } from "react";
import Link from "next/link";
import type { Dict } from "@/lib/dict/nl";
import type { Lang } from "@/lib/evidence/types";
import { CURATED, DEFAULT_SLUG } from "@/lib/evidence/content";
import { routes } from "@/lib/i18n";
import { LangSwitch, MainNav, RoleBar, RoleBarStatic } from "./Nav";

export function LensMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="16" cy="16" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
      <path d="M16 9.2a6.8 6.8 0 0 1 0 13.6a4.1 4.1 0 0 0 0-13.6Z" fill="currentColor" />
    </svg>
  );
}

export function DemoBand({ lang, t }: { lang: Lang; t: Dict }) {
  return (
    <div className="tape sticky top-0 z-50 border-b-2 border-ink" role="note" aria-label={t.common.demoLabel}>
      <div className="mx-auto flex max-w-6xl items-center gap-x-4 gap-y-0.5 px-4 py-1.5 sm:px-6">
        <strong className="mono !text-[0.75rem] font-medium uppercase tracking-[0.1em]">{t.common.demoLabel}</strong>
        <span className="hidden text-sm md:inline">{t.common.demoText}</span>
        <Link href={`${routes.about(lang)}#wat-is-echt`} className="ml-auto whitespace-nowrap text-sm font-semibold !text-ink">
          {t.common.demoMore}
        </Link>
      </div>
    </div>
  );
}

export function Header({ lang, t }: { lang: Lang; t: Dict }) {
  const cases = CURATED.map((c) => ({ slug: c.slug, label: c.badge[lang] }));
  return (
    <header className="no-print border-b border-rule bg-paper/90">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <Link href={routes.home(lang)} className="flex items-center gap-2.5 !text-ink no-underline" aria-label={`${t.common.brand} — ${t.common.nav.home}`}>
            <LensMark className="size-8" />
            <span className="display-sm text-[1.55rem] tracking-tight">{t.common.brand}</span>
          </Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <MainNav lang={lang} t={t} />
            <LangSwitch lang={lang} t={t} />
          </div>
        </div>
        {/* useSearchParams (in RoleBar) requires a Suspense boundary for static prerendering;
            the fallback is the path-only bar, so the pre-hydration markup is unchanged. */}
        <Suspense fallback={<RoleBarStatic lang={lang} t={t} cases={cases} defaultSlug={DEFAULT_SLUG} />}>
          <RoleBar lang={lang} t={t} cases={cases} defaultSlug={DEFAULT_SLUG} />
        </Suspense>
      </div>
    </header>
  );
}

export function Footer({ lang, t }: { lang: Lang; t: Dict }) {
  return (
    <footer className="no-print mt-24 border-t-2 border-ink bg-paper-2">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-ink-2 sm:px-6 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-2">
          <p className="max-w-prose">{t.common.footer.line1}</p>
          <p className="max-w-prose">{t.common.footer.line2}</p>
        </div>
        <div className="space-y-2 md:text-right">
          <p>{t.common.footer.line3}</p>
          <p>
            <Link href={routes.about(lang)}>{t.common.footer.about}</Link>
          </p>
          <p className="kicker">besluitlens · evidence-package 1.0.0</p>
        </div>
      </div>
    </footer>
  );
}
