import { splitCrisisLinks } from "@/lib/companion/handoff-router";

/**
 * Renders companion text with the official 113 URL and phone number as real
 * links (existing link style). Any other text is rendered unchanged.
 */
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {splitCrisisLinks(text).map((part, i) =>
        part.kind === "text" ? (
          part.value
        ) : (
          <a
            key={i}
            href={part.href}
            target={part.href.startsWith("http") ? "_blank" : undefined}
            rel={part.href.startsWith("http") ? "noreferrer" : undefined}
          >
            {part.value}
          </a>
        ),
      )}
    </>
  );
}
