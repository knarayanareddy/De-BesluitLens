/**
 * Companion context derivation from the current route.
 *
 * Pure and explicit: the context is ALWAYS derived from the validated
 * pathname/query — never from a default fixture. An unknown or invalid case
 * slug degrades to general mode; a comparison page without an explicit
 * selection reports null sides so the UI must ask the user for A, B or both.
 */
import { buildPackage } from "@/lib/evidence/build";
import type { Lang } from "@/lib/evidence/types";
import { caseSlugFromPath } from "@/lib/i18n";

export type CompanionContext =
  | { mode: "general"; lang: Lang }
  | { mode: "case"; lang: Lang; slug: string }
  | { mode: "compare"; lang: Lang; a: string | null; b: string | null };

function langOf(pathname: string): Lang {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "nl";
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** A slug is only reported when a real package builds for it. */
export function validSlug(value: string | null | undefined): string | null {
  if (!value) return null;
  const slug = safeDecode(value);
  return buildPackage(slug) ? slug : null;
}

/**
 * Derive the companion context for a route.
 *
 * - `/[lang]/compare?a=&b=` → compare; sides are null unless explicitly
 *   present and valid (no invisible default case is ever attached).
 * - `/[lang]/case/[slug](/…)` and `/[lang]/review/[slug]` plus an explicit
 *   `?case=` selection → case mode only when the slug validates.
 * - Anything else (home, library, about, platform, owner without a
 *   selection, wizard/problem pages count as case only via their slug) →
 *   general mode.
 */
export function deriveCompanionContext(pathname: string, search = ""): CompanionContext {
  const lang = langOf(pathname);
  const query = search.startsWith("?") ? search.slice(1) : search;

  if (/^\/(?:nl|en)\/compare(?:[/?#]|$)/.test(pathname)) {
    const params = new URLSearchParams(query);
    return { mode: "compare", lang, a: validSlug(params.get("a")), b: validSlug(params.get("b")) };
  }

  let selected: string | null = null;
  try {
    selected = caseSlugFromPath(pathname, query ? `?${query}` : "");
  } catch {
    selected = null; // malformed percent-encoding → general, never a guess
  }
  const slug = validSlug(selected);
  if (slug) return { mode: "case", lang, slug };

  return { mode: "general", lang };
}

/**
 * Stable key scoping a conversation to its language + context.
 *
 * Comparison keys encode the validated ordered pair AND the chosen scope as
 * a JSON tuple: delimiter-free, so different pairs (or A/B swapped) can
 * never share a conversation while the same pair + scope keeps its history.
 * (Fixes the confirmed cross-pair context leak.)
 */
export function companionContextKey(ctx: CompanionContext, scope?: string): string {
  switch (ctx.mode) {
    case "general":
      return JSON.stringify([ctx.lang, "general"]);
    case "case":
      return JSON.stringify([ctx.lang, "case", ctx.slug]);
    case "compare":
      return JSON.stringify([ctx.lang, "compare", ctx.a, ctx.b, scope ?? "unscoped"]);
  }
}
