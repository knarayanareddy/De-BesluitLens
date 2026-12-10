import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { nl } from "@/lib/dict/nl";
import { en } from "@/lib/dict/en";
import { CAPABILITIES, CURATED } from "@/lib/evidence/content";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { caseSlugFromPath, flattenKeys, fmt, routes, switchLangPath } from "@/lib/i18n";
import { GET as getOne } from "@/app/api/evidence/[slug]/route";
import { GET as getIndex } from "@/app/api/evidence/route";

function l10nLeaves(x: unknown, out: { nl: string; en: string }[] = []) {
  if (Array.isArray(x)) x.forEach((v) => l10nLeaves(v, out));
  else if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (typeof o.nl === "string" && typeof o.en === "string" && Object.keys(o).length === 2) out.push({ nl: o.nl, en: o.en });
    else Object.values(o).forEach((v) => l10nLeaves(v, out));
  }
  return out;
}

describe("bilingual key parity", () => {
  it("NL and EN dictionaries have identical key sets", () => {
    expect(flattenKeys(en)).toEqual(flattenKeys(nl));
  });
  it("no empty strings in either dictionary; EN is not a copy of NL", () => {
    const a = flattenKeys(nl);
    const get = (d: unknown, k: string) => k.replace(/\[(\d+)\]/g, ".$1").split(".").reduce((o: any, p) => o?.[p], d) as string;
    let same = 0;
    for (const k of a) {
      expect(get(nl, k).trim(), `nl ${k}`).not.toBe("");
      expect(get(en, k).trim(), `en ${k}`).not.toBe("");
      if (get(nl, k) === get(en, k)) same++;
    }
    expect(same / a.length).toBeLessThan(0.1);
  });
  it("every L10n pair in evidence packages, content and capabilities is filled in both languages", () => {
    const pairs = [...curatedSlugs().flatMap((s) => l10nLeaves(buildPackage(s))), ...l10nLeaves(CURATED), ...l10nLeaves(CAPABILITIES)];
    expect(pairs.length).toBeGreaterThan(200);
    for (const p of pairs) {
      expect(p.nl.trim()).not.toBe("");
      expect(p.en.trim()).not.toBe("");
    }
  });
  it("contains no BSN-like numbers in any copy", () => {
    expect(JSON.stringify(nl) + JSON.stringify(en)).not.toMatch(/\b\d{9}\b/);
  });
  it("states the fixture-vs-execution boundary in both languages", () => {
    expect(nl.platform.boundary[0]).toMatch(/voert .* niet uit/);
    expect(en.platform.boundary[0]).toMatch(/does not execute/);
    expect(nl.home.honest[0]).toMatch(/verwachte uitkomsten/);
    expect(en.home.honest[0]).toMatch(/expected outcomes/);
  });
});

describe("navigation helpers preserve language, case, route and query", () => {
  it("switches language on any route and keeps query and hash", () => {
    expect(switchLangPath("/nl/case/gezag-niet-te-bepalen", "en")).toBe("/en/case/gezag-niet-te-bepalen");
    expect(switchLangPath("/nl/case/x/problem", "en", "?path=review", "#step")).toBe("/en/case/x/problem?path=review#step");
    expect(switchLangPath("/en/owner", "nl", "case=voogdij-derde")).toBe("/nl/owner?case=voogdij-derde");
    expect(switchLangPath("/en", "nl")).toBe("/nl");
  });
  it("extracts the active case from the path or query", () => {
    expect(caseSlugFromPath("/nl/case/abc/timeline")).toBe("abc");
    expect(caseSlugFromPath("/en/review/def")).toBe("def");
    expect(caseSlugFromPath("/nl/owner", "?case=ghi")).toBe("ghi");
    expect(caseSlugFromPath("/nl/platform")).toBeNull();
  });
  it("role routes keep the same case in both languages", () => {
    for (const l of ["nl", "en"] as const) {
      expect(routes.reviewer(l, "s")).toBe(`/${l}/review/s`);
      expect(routes.owner(l, "s")).toBe(`/${l}/owner?case=s`);
      expect(routes.resident(l, "s", "why")).toBe(`/${l}/case/s?view=why`);
    }
    expect(fmt("{a}-{b}", { a: 1, b: "x" })).toBe("1-x");
  });
});

describe("machine-readable export", () => {
  it("serves a versioned package with a verifiable content hash and fixture-vs-execution notice", async () => {
    const res = await getOne(new Request("http://x/api/evidence/gezag-niet-te-bepalen"), { params: Promise.resolve({ slug: "gezag-niet-te-bepalen" }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.schema).toBe("besluitlens.evidence-package");
    expect(json.schemaVersion).toBe("1.0.0");
    expect(json.algorithmRole.executed).toBe(false);
    expect(json.notice).toMatch(/expected outcomes/);
    const { integrity, notice, ...pkg } = json;
    expect(integrity.contentHash).toBe(createHash("sha256").update(JSON.stringify(pkg)).digest("hex"));
    expect(integrity.note).toMatch(/not proof/);
  });
  it("offers a download header, an index, and 404s for unknown cases", async () => {
    const dl = await getOne(new Request("http://x/api/evidence/voogdij-derde?download=1"), { params: Promise.resolve({ slug: "voogdij-derde" }) });
    expect(dl.headers.get("content-disposition")).toMatch(/attachment; filename="besluitlens-voogdij-derde/);
    const idx = await (await getIndex()).json();
    expect(idx.packages).toHaveLength(5);
    const zorg = idx.packages.find((p: { slug: string }) => p.slug === "zorgtoeslag-voorschot-2026");
    expect(zorg?.domain).toBe("zorgtoeslag");
    expect(zorg?.outcomes).toEqual([]);
    const nf = await getOne(new Request("http://x/api/evidence/nope"), { params: Promise.resolve({ slug: "nope" }) });
    expect(nf.status).toBe(404);
  });
});
