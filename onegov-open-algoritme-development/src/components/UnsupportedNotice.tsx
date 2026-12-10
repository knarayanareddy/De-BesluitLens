import Link from "next/link";
import type { Lang } from "@/lib/evidence/types";
import { routes } from "@/lib/i18n";

/**
 * Honest "not available here" page for a domain that does not support a
 * feature (rather than faking it). Server component; bilingual via props.
 */
export function UnsupportedNotice({
  lang,
  slug,
  kicker,
  title,
  text,
  backLabel,
}: {
  lang: Lang;
  slug: string;
  kicker: string;
  title: string;
  text: string;
  backLabel: string;
}) {
  return (
    <div className="space-y-6">
      <p className="kicker">{kicker}</p>
      <h1 className="display text-[clamp(1.8rem,4vw,3rem)] measure">{title}</h1>
      <p className="measure text-ink-2">{text}</p>
      <Link className="btn btn-ghost" href={routes.resident(lang, slug)}>
        ← {backLabel}
      </Link>
    </div>
  );
}
