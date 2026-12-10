/**
 * Library tag filtering.
 *
 * The "skip-verify / to-do" filter matches *only* the two verification-warning
 * tags — not every tag. The dataset also carries unrelated tags (e.g. `nieuw`),
 * which must not be swept in: a warning tag signals unverified fixture work,
 * a "new" tag does not.
 */
export const WARNING_TAGS = ["skip-verify", "to-do"] as const;

export function hasWarningTag(tags: readonly string[]): boolean {
  return tags.some((t) => (WARNING_TAGS as readonly string[]).includes(t));
}

/** Filter semantics for the library tag dropdown: "" (all) | "tagged" | "untagged". */
export function matchesTagFilter(tags: readonly string[], filter: string): boolean {
  if (filter === "tagged") return hasWarningTag(tags);
  if (filter === "untagged") return !hasWarningTag(tags);
  return true;
}
