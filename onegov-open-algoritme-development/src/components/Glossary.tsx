import type { Dict } from "@/lib/dict/nl";

/**
 * A collapsed list of the abbreviations and legal terms a resident meets on the
 * case page. Native <details>: keyboard and screen-reader accessible, no script.
 * Terms and explanations come from the dictionary (NL and EN have the same keys).
 */
export function Glossary({ t }: { t: Dict }) {
  const g = t.resident.glossary;
  return (
    <details className="sheet p-5 sm:p-6" id="glossary" data-testid="glossary">
      <summary className="display-sm cursor-pointer text-xl">{g.title}</summary>
      <p className="mt-3 measure text-sm text-ink-2">{g.lede}</p>
      <dl className="mt-4 space-y-4">
        {g.terms.map((item) => (
          <div key={item.term} className="space-y-1">
            <dt className="font-semibold">{item.term}</dt>
            <dd className="text-ink-2">
              {item.text}
              {item.url && (
                <>
                  {" "}
                  <a href={item.url} target="_blank" rel="noreferrer" className="mono text-[0.8rem]">
                    {t.common.source} ↗ <span className="sr-only">({t.common.external})</span>
                  </a>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
