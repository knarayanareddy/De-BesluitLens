import { describe, expect, it } from "vitest";
import {
  companionContextKey,
  deriveCompanionContext,
  validSlug,
} from "@/lib/companion/context";

const CASE = "gezag-niet-te-bepalen";
const OTHER = "gezamenlijk-ouderlijk-gezag";

/**
 * The companion context must always come from the validated route — never
 * from a fabricated default case. Invalid slugs degrade to general mode and
 * comparisons report null sides until the user picks A/B/both.
 */
describe("deriveCompanionContext", () => {
  it("general on home, library, about, platform and owner without selection", () => {
    expect(deriveCompanionContext("/nl")).toEqual({ mode: "general", lang: "nl" });
    expect(deriveCompanionContext("/en")).toEqual({ mode: "general", lang: "en" });
    expect(deriveCompanionContext("/nl/library")).toEqual({ mode: "general", lang: "nl" });
    expect(deriveCompanionContext("/en/about")).toEqual({ mode: "general", lang: "en" });
    expect(deriveCompanionContext("/nl/platform")).toEqual({ mode: "general", lang: "nl" });
    expect(deriveCompanionContext("/nl/owner")).toEqual({ mode: "general", lang: "nl" });
  });

  it("case mode on case routes and their subroutes when the slug validates", () => {
    expect(deriveCompanionContext(`/nl/case/${CASE}`)).toEqual({ mode: "case", lang: "nl", slug: CASE });
    expect(deriveCompanionContext(`/en/case/${CASE}/timeline`)).toEqual({ mode: "case", lang: "en", slug: CASE });
    expect(deriveCompanionContext(`/nl/case/${CASE}/help`)).toEqual({ mode: "case", lang: "nl", slug: CASE });
    expect(deriveCompanionContext(`/nl/case/${CASE}/problem`, "?path=correct")).toEqual({
      mode: "case",
      lang: "nl",
      slug: CASE,
    });
    expect(deriveCompanionContext(`/nl/review/${CASE}`)).toEqual({ mode: "case", lang: "nl", slug: CASE });
  });

  it("case mode for an explicit ?case= selection (owner page)", () => {
    expect(deriveCompanionContext("/nl/owner", `?case=${CASE}`)).toEqual({
      mode: "case",
      lang: "nl",
      slug: CASE,
    });
  });

  it("degrades to general for invalid or unknown slugs — never a fake default", () => {
    expect(deriveCompanionContext("/nl/case/bestaat-niet")).toEqual({ mode: "general", lang: "nl" });
    expect(deriveCompanionContext("/nl/review/bestaat-niet")).toEqual({ mode: "general", lang: "nl" });
    expect(deriveCompanionContext("/nl/owner", "?case=bestaat-niet")).toEqual({ mode: "general", lang: "nl" });
    // malformed percent-encoding must not throw and must not guess
    expect(deriveCompanionContext("/nl/case/%E0%A4%A")).toEqual({ mode: "general", lang: "nl" });
  });

  it("compare mode reports only explicitly chosen, valid sides", () => {
    expect(deriveCompanionContext("/nl/compare")).toEqual({ mode: "compare", lang: "nl", a: null, b: null });
    expect(deriveCompanionContext("/en/compare", `?a=${CASE}`)).toEqual({
      mode: "compare",
      lang: "en",
      a: CASE,
      b: null,
    });
    expect(deriveCompanionContext("/nl/compare", `?a=${CASE}&b=${OTHER}`)).toEqual({
      mode: "compare",
      lang: "nl",
      a: CASE,
      b: OTHER,
    });
    // invalid side → null, not a silent replacement
    expect(deriveCompanionContext("/nl/compare", "?a=bestaat-niet&b=ook-niet")).toEqual({
      mode: "compare",
      lang: "nl",
      a: null,
      b: null,
    });
  });

  it("validSlug accepts real packages and rejects everything else", () => {
    expect(validSlug(CASE)).toBe(CASE);
    expect(validSlug(null)).toBeNull();
    expect(validSlug("")).toBeNull();
    expect(validSlug("bestaat-niet")).toBeNull();
  });
});

describe("companionContextKey", () => {
  it("scopes keys by language and mode so contexts never bleed", () => {
    const generalNl = companionContextKey(deriveCompanionContext("/nl"));
    const generalEn = companionContextKey(deriveCompanionContext("/en"));
    const caseNl = companionContextKey(deriveCompanionContext(`/nl/case/${CASE}`));
    const caseNlOther = companionContextKey(deriveCompanionContext(`/nl/case/${OTHER}`));
    expect(new Set([generalNl, generalEn, caseNl, caseNlOther]).size).toBe(4);
    expect(caseNl).toBe(JSON.stringify(["nl", "case", CASE]));
  });

  it("comparison keys include the chosen scope", () => {
    const ctx = deriveCompanionContext("/nl/compare", `?a=${CASE}&b=${OTHER}`);
    expect(companionContextKey(ctx, "a")).toBe(JSON.stringify(["nl", "compare", CASE, OTHER, "a"]));
    expect(companionContextKey(ctx, "b")).toBe(JSON.stringify(["nl", "compare", CASE, OTHER, "b"]));
    expect(companionContextKey(ctx, "both")).toBe(JSON.stringify(["nl", "compare", CASE, OTHER, "both"]));
    expect(companionContextKey(ctx)).toBe(JSON.stringify(["nl", "compare", CASE, OTHER, "unscoped"]));
  });

  it("regression: different compare pairs never share a conversation", () => {
    const pair1 = deriveCompanionContext("/nl/compare", `?a=${CASE}&b=${OTHER}`);
    const pair2 = deriveCompanionContext("/nl/compare", `?a=${OTHER}&b=${CASE}`); // swapped
    const pair3 = deriveCompanionContext("/nl/compare", `?a=${CASE}`); // B missing
    const pair4 = deriveCompanionContext("/en/compare", `?a=${CASE}&b=${OTHER}`); // other language
    for (const scope of ["a", "b", "both"] as const) {
      const keys = [
        companionContextKey(pair1, scope),
        companionContextKey(pair2, scope),
        companionContextKey(pair3, scope),
        companionContextKey(pair4, scope),
      ];
      expect(new Set(keys).size, `scope=${scope}`).toBe(4);
    }
    // returning to the original pair restores the SAME key (history intact)
    expect(companionContextKey(pair1, "a")).toBe(
      companionContextKey(deriveCompanionContext("/nl/compare", `?a=${CASE}&b=${OTHER}`), "a"),
    );
    // delimiter safety: slug-like values containing separators cannot collide
    const weird = deriveCompanionContext("/nl/compare", "?a=bestaat-niet&b=ook-niet");
    expect(companionContextKey(weird, "a")).not.toBe(companionContextKey(pair1, "a"));
  });
});
