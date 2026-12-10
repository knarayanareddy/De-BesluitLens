"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Dict } from "@/lib/dict/nl";
import type { Lang } from "@/lib/evidence/types";
import { switchLangPath, caseSlugFromPath, routes } from "@/lib/i18n";
// Side-effect import: registers draft-memory's module-level browser-history
// guard listener as part of the INITIAL bundle. It must exist before Next's
// own popstate handler (a root hydration effect) — later-loaded chunks would
// register after it, and Next can then unmount the wizard mid-dispatch before
// the guard's listener runs.
import "@/lib/draft-memory";

/* ------------------------------------------------------------------ language switch */
/**
 * The href already carries the full route and case (from usePathname, available during prerender), so the link is
 * correct even before hydration. At click time the current query string and hash are appended.
 *
 * The accessible name starts with the visible label (NL / EN) so speech-input
 * users can invoke the control by the text they actually see.
 */
export function LangSwitch({ lang, t }: { lang: Lang; t: Dict }) {
  const pathname = usePathname();
  const items: { l: Lang; label: string; short: string }[] = [
    { l: "nl", label: t.common.langNl, short: "NL" },
    { l: "en", label: t.common.langEn, short: "EN" },
  ];
  return (
    <nav aria-label={t.common.language} className="flex border-[1.5px] border-ink">
      {items.map((it) => {
        const active = it.l === lang;
        return (
          <a
            key={it.l}
            href={switchLangPath(pathname, it.l)}
            lang={it.l}
            hrefLang={it.l}
            aria-current={active ? "true" : undefined}
            aria-label={`${it.short} — ${it.label}`}
            onClick={(e) => {
              if (active) return;
              e.preventDefault();
              window.location.assign(switchLangPath(window.location.pathname, it.l, window.location.search, window.location.hash));
            }}
            className={`mono flex min-h-10 min-w-11 items-center justify-center px-3 font-medium no-underline ${
              active ? "bg-ink text-paper" : "text-ink hover:bg-paper-3"
            }`}
          >
            {it.short}
          </a>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ role bar + case picker */
export interface CaseOption {
  slug: string;
  label: string;
}

interface RoleBarProps {
  lang: Lang;
  t: Dict;
  cases: CaseOption[];
  defaultSlug: string;
}

/**
 * Role links and case picker derived from the pathname plus an explicit query
 * string. The query is passed in (rather than read once in an effect) so a
 * query-only navigation — e.g. changing case on /owner?case=… — always updates
 * the picker, the owner context and the resident/reviewer links together.
 */
function RoleBarView({ lang, t, cases, defaultSlug, search }: RoleBarProps & { search: string }) {
  const pathname = usePathname();
  const router = useRouter();
  // On phones (≤480px) the bar is a closed disclosure so the letter starts above the fold. Wider screens always
  // show it: the disclosure is opened on mount and the summary is hidden by CSS. Starts false so SSR and the
  // first client render match.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 481px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  // The home page is not a case page: the role tabs and case picker belong to case routes only.
  if (/^\/(?:nl|en)\/?$/.test(pathname)) return null;

  const inCase = /^\/(?:nl|en)\/case\//.test(pathname);
  const inReview = /^\/(?:nl|en)\/review\//.test(pathname);
  const inOwner = /^\/(?:nl|en)\/owner/.test(pathname);
  const active = inCase ? "resident" : inReview ? "reviewer" : inOwner ? "owner" : null;
  const slug = caseSlugFromPath(pathname, search) || defaultSlug;
  const options = cases.some((c) => c.slug === slug) ? cases : [...cases, { slug, label: slug }];

  const roles = [
    { id: "resident", label: t.common.roles.resident, href: routes.resident(lang, slug) },
    { id: "reviewer", label: t.common.roles.reviewer, href: routes.reviewer(lang, slug) },
    { id: "owner", label: t.common.roles.owner, href: routes.owner(lang, slug) },
  ];

  const changeCase = (next: string) => {
    if (inCase || inReview) router.push(pathname.replace(/(\/(?:case|review)\/)[^/]+/, `$1${next}`));
    else if (inOwner) router.push(routes.owner(lang, next));
    else router.push(routes.resident(lang, next));
  };

  return (
    <details className="role-disclosure" open={wide ? true : undefined}>
      <summary>{t.common.chooseView}</summary>
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <nav aria-label={t.common.roleSwitch} className="-mb-px flex flex-wrap">
          <span className="kicker mr-3 hidden self-center md:inline">{t.common.roleSwitch}</span>
          {roles.map((r) => (
            <Link key={r.id} href={r.href} className="tab no-underline" aria-current={active === r.id ? "page" : undefined}>
              {r.label}
            </Link>
          ))}
        </nav>
        <div className="flex w-full items-center gap-2 pb-2 md:w-auto">
          <label htmlFor="case-picker" className="kicker shrink-0 whitespace-nowrap">
            {t.common.activeCase}
          </label>
          <select
            id="case-picker"
            className="!min-h-10 min-w-0 !w-full !py-1.5 text-sm md:!w-auto md:max-w-[26rem]"
            value={slug}
            onChange={(e) => changeCase(e.target.value)}
          >
            {options.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </details>
  );
}

/**
 * Renders the bar from the path alone (no query). Used as the static Suspense
 * fallback so statically prerendered pages keep the same markup as before, and
 * as the pre-hydration render on every page.
 */
export function RoleBarStatic(props: RoleBarProps) {
  return <RoleBarView {...props} search="" />;
}

/**
 * Reactive to `?case=`: updates on query-only navigations (owner case picker),
 * browser back/forward, and after full page loads such as a language switch.
 * Must be rendered inside a Suspense boundary (see Shell.Header).
 */
export function RoleBar(props: RoleBarProps) {
  const searchParams = useSearchParams();
  return <RoleBarView {...props} search={searchParams.toString()} />;
}

/* ------------------------------------------------------------------ main nav (aria-current for plain pages) */
export function MainNav({ lang, t }: { lang: Lang; t: Dict }) {
  const pathname = usePathname();
  const items = [
    { href: routes.home(lang), label: t.common.nav.home, active: pathname === `/${lang}` },
    { href: routes.platform(lang), label: t.common.nav.platform, active: pathname.startsWith(`/${lang}/platform`) },
    { href: routes.library(lang), label: t.common.nav.library, active: pathname.startsWith(`/${lang}/library`) },
    { href: routes.compare(lang), label: t.common.nav.compare, active: pathname.startsWith(`/${lang}/compare`) },
  ];
  return (
    <nav aria-label={t.common.mainNav} className="flex flex-wrap items-center gap-x-1 gap-y-0 sm:gap-x-3">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? "page" : undefined}
          className={`flex min-h-10 items-center px-2 text-[0.9375rem] font-semibold no-underline ${
            i.active ? "underline decoration-2 underline-offset-8" : "text-ink-2 hover:text-ink"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
