import type { Lang } from "@/lib/evidence/types";

/**
 * Marks Dutch source text that sits inside an English sentence (QA F-3, WCAG
 * 3.1.2). Each exact occurrence of a Dutch piece is wrapped in
 * `<span lang="nl">`, so a screen reader pronounces it as Dutch. On Dutch pages
 * the text is returned unchanged, so nl markup stays as it was.
 */
export function DutchMark({ text, lang, dutch }: { text: string; lang?: Lang; dutch: (string | null | undefined)[] }) {
  const pieces = dutch.filter((d): d is string => Boolean(d));
  if (lang !== "en" || pieces.length === 0) return <>{text}</>;
  const escaped = pieces.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  // case-insensitive (a term may be capitalised differently in the sentence); split with a
  // capture group, so odd indexes are the Dutch matches
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "i"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} lang="nl">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
