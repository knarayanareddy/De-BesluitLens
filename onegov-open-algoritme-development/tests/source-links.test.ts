import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import type { EvidencePackage } from "@/lib/evidence/types";
import ruleLinesJson from "@/data/generated/rule-lines.json";
import libraryJson from "@/data/generated/scenario-library.json";

/**
 * P2-12: claim-link integrity — every linked file/line of the four curated
 * packages resolves against the hash-pinned fixture, link types come from the
 * controlled vocabulary, and "unknown" links only ever point at sources that
 * are genuinely unavailable (the honest "not established" state).
 */
const VENDOR = path.resolve(__dirname, "../vendor/onegov3-open-algoritme/data/rvig-gezag/scenarios.json");
const raw = JSON.parse(readFileSync(VENDOR, "utf8")) as {
  scenarios: { id: string; source: { file: string; line: number }; rule: string; given: { line: number; text: string }[] }[];
};
// Fixture/file:line invariants are Gezag-specific; the Zorgtoeslag example
// has no fixture (its content is authored here) and is asserted separately.
const pkgs = curatedSlugs()
  .map((s) => buildPackage(s) as EvidencePackage)
  .filter((p) => p.domain === "gezag");
const fixtureOf = (p: EvidencePackage) => raw.scenarios.find((s) => s.id === p.scenarioId)!;

describe("claim links (P2-12)", () => {
  it("the fixture and rule source locations are the exact ids and file:line of the pinned data", () => {
    expect(pkgs).toHaveLength(4);
    for (const p of pkgs) {
      const sc = fixtureOf(p);
      expect(p.sources.find((s) => s.id === "src-fixture")!.location).toBe(sc.id);
      expect(p.sources.find((s) => s.id === "src-rule")!.location).toBe(`${sc.source.file}:${sc.source.line}`);
    }
  });

  it("the linked rule text is the fixture's rule for that feature line", () => {
    for (const p of pkgs) {
      const sc = fixtureOf(p);
      expect(p.rules[0].textNl).toBe(sc.rule);
    }
  });

  it("every fact cites a given-step line that exists in the fixture", () => {
    for (const p of pkgs) {
      const sc = fixtureOf(p);
      for (const f of p.facts) {
        const step = sc.given.find((g) => g.line === f.sourceLine);
        expect(step, `${p.slug}: no fixture step at L${f.sourceLine}`).toBeTruthy();
        expect(f.sourceStep).toContain(step!.text.replace(/'\d{9}'/g, "'[testnummer]'"));
      }
    }
  });

  it("link types are from the controlled vocabulary", () => {
    const allowed = ["documents", "supports", "contradicts", "derived_from", "unknown"];
    for (const p of pkgs) {
      for (const c of p.claims) {
        expect(c.links.length).toBeGreaterThan(0);
        for (const l of c.links) expect(allowed).toContain(l.type);
      }
    }
  });

  it('"unknown" links point only at genuinely unavailable sources (not established)', () => {
    for (const p of pkgs) {
      for (const c of p.claims) {
        for (const l of c.links) {
          if (l.type !== "unknown") continue;
          const target = p.sources.find((s) => s.id === l.to);
          expect(target, `${p.slug}: unknown link to missing source ${l.to}`).toBeTruthy();
          expect(target!.kind, `${p.slug}: unknown link to available source ${l.to}`).toBe("unavailable");
          expect(target!.accessClass).toBe("none");
        }
      }
    }
  });

  it("every claim carries both language texts", () => {
    for (const p of pkgs) {
      for (const c of p.claims) {
        expect(c.text.nl.trim().length, `${p.slug}/${c.id} nl`).toBeGreaterThan(0);
        expect(c.text.en.trim().length, `${p.slug}/${c.id} en`).toBeGreaterThan(0);
      }
    }
  });
});

/**
 * The rule link anchors the `Regel:` heading (the rule text the app shows). The
 * scenario's own Voorbeeld/Scenario line is kept in `location`. The Regel lines come
 * from src/data/generated/rule-lines.json (scripts/generate-rule-lines.py, pinned commit).
 */
const ruleLines = ruleLinesJson as Record<string, Record<string, number | null>>;
const regelLineFor = (file: string, line: number) => ruleLines[file]?.[String(line)] ?? null;

describe("rule source anchor", () => {
  it("twee-ouders-met-relatie anchors the Regel heading at L17, not the example at L19", () => {
    const p = pkgs.find((x) => x.scenarioId === "twee-ouders-met-relatie:19")!;
    expect(p, "curated twee-ouders case").toBeTruthy();
    const rule = p.sources.find((s) => s.id === "src-rule")!;
    expect(rule.url).toBe(
      "https://github.com/BRP-API/brp-api-gezag/blob/1d736060ff14bb912c5e970ef6de4f07db2c1597/features/specs/twee-ouders-met-relatie.feature#L17",
    );
    expect(rule.url).not.toMatch(/#L19$/);
    expect(rule.location).toBe("features/specs/twee-ouders-met-relatie.feature:19");
    expect(rule.title.nl).toBe("Afleidingsregel: twee-ouders-met-relatie.feature, regel 17 (Regel-kop)");
    expect(rule.title.en).toBe("Derivation rule: twee-ouders-met-relatie.feature, line 17 (rule heading)");
    expect(rule.note.nl).toContain("Regel-kop");
    expect(rule.note.en).toContain("Regel heading");
  });

  it("the four curated Gezag cases anchor their upstream Regel heading lines", () => {
    const expected: Record<string, number> = {
      "twee-ouders-met-relatie:19": 17,
      "gezag-meerderjarige/meerderjarige-rni:18": 14,
      "gerechtelijke-uitspraak:99": 91,
      "gezag-meerderjarige/gezag-bij-overlijden:30": 28,
    };
    for (const [scenarioId, regel] of Object.entries(expected)) {
      const p = pkgs.find((x) => x.scenarioId === scenarioId);
      expect(p, scenarioId).toBeTruthy();
      const rule = p!.sources.find((s) => s.id === "src-rule")!;
      expect(rule.url, scenarioId).toMatch(new RegExp(`#L${regel}$`));
      expect(rule.title.nl, scenarioId).toContain(`regel ${regel} (Regel-kop)`);
      expect(rule.title.en, scenarioId).toContain(`line ${regel} (rule heading)`);
    }
  });

  it("every Gezag rule link anchors a Regel heading above its scenario line, or falls back to the scenario line", () => {
    for (const p of pkgs.filter((x) => x.domain === "gezag")) {
      const sc = fixtureOf(p);
      const rule = p.sources.find((s) => s.id === "src-rule")!;
      const regel = regelLineFor(sc.source.file, sc.source.line);
      if (regel === null) {
        expect(rule.url, p.slug).toMatch(new RegExp(`#L${sc.source.line}$`));
        expect(rule.title.nl, p.slug).toContain(`voorbeeld op regel ${sc.source.line}`);
      } else {
        expect(rule.url, p.slug).toMatch(new RegExp(`#L${regel}$`));
        expect(rule.title.nl, p.slug).toContain(`regel ${regel} (Regel-kop)`);
      }
    }
  });

  it("every rule-lines entry points at a Regel line above its scenario line", () => {
    const scenarios = (libraryJson as { scenarios: { source: { file: string; line: number } }[] }).scenarios;
    for (const sc of scenarios) {
      const regel = regelLineFor(sc.source.file, sc.source.line);
      expect(ruleLines[sc.source.file]?.[String(sc.source.line)], `${sc.source.file}:${sc.source.line} unmapped`).not.toBeUndefined();
      if (regel !== null) expect(regel, `${sc.source.file}:${sc.source.line}`).toBeLessThan(sc.source.line);
    }
    for (const [file, entries] of Object.entries(ruleLines)) {
      for (const [line, regel] of Object.entries(entries)) {
        if (regel !== null) expect(regel, `${file}:${line}`).toBeLessThan(Number(line));
      }
    }
  });
});
