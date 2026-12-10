import type { Dict } from "@/lib/dict/nl";
import type { Lang } from "@/lib/evidence/types";
import { fmt } from "@/lib/i18n";
import { DutchMark } from "./DutchMark";
import suggestions from "@/data/generated/owner-suggestions.json";

/** One build-time draft from scripts/draft-owner-suggestions.mjs. Never a status: a person must confirm it. */
export interface OwnerSuggestion {
  lars: string;
  checkId: string;
  suggestion: "yes" | "no" | "unclear";
  quote: string | null;
  field: string | null;
  note: { nl: string; en: string } | null;
  quoteVerified: boolean;
  humanConfirmed: false;
}

const ITEMS = suggestions.items as OwnerSuggestion[];

export function suggestionFor(lars: string, checkId: string): OwnerSuggestion | undefined {
  return ITEMS.find((s) => s.lars === lars && s.checkId === checkId);
}

/**
 * Shown next to the manual check only. With a verified quote it names the
 * suggestion and quotes the register; without one it says only that the model
 * found no verifiable passage. It never changes the check status, the counts or
 * the draft message to the owner.
 */
export function ModelSuggestion({
  item,
  s,
  lang,
}: {
  item: OwnerSuggestion | undefined;
  s: Dict["owner"]["modelSuggestion"];
  lang?: Lang;
}) {
  if (!item) return null;
  if (!item.quoteVerified || item.quote === null || item.field === null) {
    return <p className="text-sm text-ink-3">{s.unverified}</p>;
  }
  return (
    <p className="text-sm text-ink-2">
      <DutchMark
        text={fmt(s.verified, { suggestion: s.words[item.suggestion], quote: item.quote, field: item.field })}
        lang={lang}
        dutch={[item.quote]}
      />
    </p>
  );
}
