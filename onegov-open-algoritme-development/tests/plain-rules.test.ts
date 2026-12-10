import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import plainRules from "@/data/generated/plain-rules.json";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { CURATED } from "@/lib/evidence/content";
import { plainRuleFor, sha256Hex } from "@/lib/plain-rules";
import { SYSTEM_PROMPT, checkDraft, curatedScenarioIds, MODEL, sha256Hex as scriptSha256Hex } from "../scripts/draft-plain-rules.mjs";

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const file = plainRules as {
  generatedAt: string;
  model: string;
  endpoint: string;
  promptSha256: string;
  items: { ruleSha256: string; sourceText: string; nl: string; en: string; checks: Record<string, unknown>; humanReviewed: boolean }[];
};
const libraryRules = (() => {
  const lib = JSON.parse(readFileSync(path.join(__dirname, "../src/data/generated/scenario-library.json"), "utf8"));
  return new Map<string, string>(lib.scenarios.map((s: { id: string; rule: string }) => [s.id, s.rule]));
})();

describe("plain-rules.json shape and offline checks", () => {
  it("has the provenance fields", () => {
    expect(file.model).toBe(MODEL);
    expect(file.endpoint).toBe("api.greenpt.ai (EU)");
    expect(Number.isNaN(Date.parse(file.generatedAt))).toBe(false);
    expect(file.promptSha256).toBe(sha(SYSTEM_PROMPT));
  });

  it("has exactly one item per unique curated rule text, in the curated order", () => {
    const expected = [...new Set(curatedScenarioIds(readFileSync(path.join(__dirname, "../src/lib/evidence/content.ts"), "utf8")).map((id) => libraryRules.get(id)))];
    expect(CURATED.length).toBe(4);
    expect(file.items.map((i) => i.sourceText)).toEqual(expected);
  });

  it.each(file.items.map((i, n) => [n, i] as const))("item %i: hash, humanReviewed:false and the same checks pass offline", (_n, item) => {
    const base = ["checks", "en", "humanReviewed", "nl", "ruleSha256", "sourceText"];
    const revised = [...base, "modelDraft", "revisedBy"].sort();
    const keys = Object.keys(item).sort();
    // A draft revised after review keeps the original model output and says who revised it.
    expect([base, revised]).toContainEqual(keys);
    if (keys.includes("revisedBy")) expect((item as Record<string, unknown>).revisedBy).toMatch(/not checked by a person/);
    expect(item.humanReviewed).toBe(false);
    expect(item.ruleSha256).toBe(sha(item.sourceText));
    expect(item.nl.trim().length).toBeGreaterThan(0);
    expect(item.en.trim().length).toBeGreaterThan(0);
    const result = checkDraft(item.sourceText, { nl: item.nl, en: item.en });
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("checkDraft rejects an invented number, a too-long draft, a forbidden phrase and non-JSON shapes", () => {
    const src = "een persoon jonger dan 18 jaar";
    expect(checkDraft(src, { nl: "Iemand jonger dan 19 jaar.", en: "Someone under 19." }).ok).toBe(false);
    expect(checkDraft(src, { nl: "x ".repeat(40), en: "y" }).ok).toBe(false);
    expect(checkDraft(src, { nl: "U moet een formulier invullen.", en: "You must fill in a form." }).ok).toBe(false);
    expect(checkDraft(src, { nl: "Iemand jonger dan 18 jaar.", en: "Someone under 18." }).ok).toBe(true);
    expect(checkDraft(src, null as unknown as { nl: string; en: string }).ok).toBe(false);
  });
});

describe("pure sha256 (client helper)", () => {
  const samples = ["", "a", "abc", "é€ 32.000", "x".repeat(55), "x".repeat(56), "x".repeat(63), "x".repeat(64), file.items[0]?.sourceText ?? "z"];
  it.each(samples.map((s) => [s.slice(0, 20), s] as const))("matches node:crypto for %s", (_label, s) => {
    expect(sha256Hex(s)).toBe(sha(s));
    expect(scriptSha256Hex(s)).toBe(sha(s));
  });
});

describe("plainRuleFor (UI lookup)", () => {
  it("returns the draft only when the verbatim rule text hashes to a stored ruleSha256", () => {
    for (const item of file.items) {
      expect(plainRuleFor(item.sourceText)?.nl).toBe(item.nl);
    }
    const first = file.items[0].sourceText;
    expect(plainRuleFor(first + " ")).toBeNull();
    expect(plainRuleFor(first.toUpperCase())).toBeNull();
    expect(plainRuleFor("een andere regel")).toBeNull();
  });
});

describe("plain text never reaches the why-sentence", () => {
  it("the generated reason sentence of every curated case contains no plain-rule text", () => {
    for (const slug of curatedSlugs()) {
      const pkg = buildPackage(slug);
      if (!pkg) continue;
      const why = `${pkg.reasonSentence.nl} ${pkg.reasonSentence.en}`;
      for (const item of file.items) {
        expect(why, slug).not.toContain(item.nl);
        expect(why, slug).not.toContain(item.en);
      }
    }
  });

  it("the drafts are not in any package field (they are only read by the UI lookup)", () => {
    const pkg = buildPackage(curatedSlugs()[0])!;
    const serialized = JSON.stringify(pkg);
    for (const item of file.items) {
      expect(serialized).not.toContain(item.nl);
    }
  });
});
