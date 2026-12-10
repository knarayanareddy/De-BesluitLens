import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCENARIOS, buildPackage, curatedSlugs, listLibrary, scenarioIdForSlug, scenarioSlug, slugForScenarioId, toelichtingSentence } from "@/lib/evidence/build";
import { CURATED, CAPABILITIES } from "@/lib/evidence/content";
import { resolveTarget } from "@/lib/evidence/labels";
import type { EvidencePackage, SourceKind } from "@/lib/evidence/types";
import provenance from "@/data/generated/provenance.json";
import explainRef from "@/data/generated/explain.python.json";

const VENDOR = path.resolve(__dirname, "../vendor/onegov3-open-algoritme/data/rvig-gezag/scenarios.json");
const raw = JSON.parse(readFileSync(VENDOR, "utf8")) as { scenarios: typeof SCENARIOS };
const pkgs = curatedSlugs().map((s) => buildPackage(s) as EvidencePackage);

describe("fixture fidelity (starter data is carried over unchanged)", () => {
  it("vendored scenarios.json matches the recorded hash, case count and outcome count", () => {
    const sha = createHash("sha256").update(readFileSync(VENDOR)).digest("hex");
    expect(sha).toBe(provenance.files["scenarios.json"].sha256);
    expect(raw.scenarios).toHaveLength(294);
    expect(raw.scenarios.reduce((n, s) => n + s.outcomes.length, 0)).toBe(307);
  });
  it("the generated library equals the vendored starter data", () => {
    expect(SCENARIOS).toEqual(raw.scenarios);
  });
  it("pinned commits are the documented ones", () => {
    expect(provenance.upstream.pinnedCommit).toBe("7fc88e3e991e3995c687e7eeadf1f16e01f0e8fa");
    expect(provenance.rvig.commit).toBe("1d736060ff14bb912c5e970ef6de4f07db2c1597");
  });
  it.each(CURATED.map((c) => [c.slug, c.scenarioId]))("%s keeps source steps, rule text and outcome types", (slug, id) => {
    const src = raw.scenarios.find((s) => s.id === id)!;
    const pkg = buildPackage(slug)!;
    for (const f of pkg.facts) {
      const step = src.given.find((g) => g.line === f.sourceLine)!;
      expect(f.sourceStep).toContain(step.text.replace(/'\d{9}'/g, "'[testnummer]'"));
    }
    expect(pkg.rules[0].textNl).toBe(src.rule);
    expect(pkg.outcomes.map((o) => o.type)).toEqual(src.outcomes.map((o) => o.type));
    expect(pkg.outcomes.map((o) => o.sourceText)).toEqual(src.outcomes.map((o) => o.text));
    expect(JSON.stringify(pkg)).not.toMatch(/\b\d{9}\b/); // no BSN-like numbers anywhere
  });
  it("Dutch outcome wording equals the starter's own Python explain() output", () => {
    for (const c of CURATED) {
      const pkg = buildPackage(c.slug)!;
      const ref = (explainRef as Record<string, { doc: { sections: { title: string; paragraphs?: string[] }[] } }>)[c.scenarioId].doc;
      const outcomeSection = ref.sections.find((s) => /^(Wie heeft het gezag\?|Over wie heeft )/.test(s.title))!;
      pkg.outcomes.forEach((o) => {
        expect(outcomeSection.paragraphs).toContain(`${o.statement.nl} ${o.meaning.nl}`);
      });
      const conseq = ref.sections.find((s) => s.title === "Wat betekent dit voor uw aanvraag?");
      if (pkg.decision.applies) expect(conseq!.paragraphs![0]).toBe(pkg.outcomes[0].consequence!.nl);
      else expect(conseq).toBeUndefined();
    }
  });
});

describe("multiple outcomes are never reduced to the first", () => {
  const multi = buildPackage("meerdere-uitkomsten")!;
  it("keeps all three outcomes, each with its own claim", () => {
    expect(multi.outcomes).toHaveLength(3);
    expect(new Set(multi.outcomes.map((o) => o.about))).toEqual(new Set(["Laura", "Arjan", "Jan"]));
    expect(multi.claims.filter((c) => c.type === "outcome")).toHaveLength(3);
    expect(multi.claims.some((c) => c.id === "claim-multi")).toBe(true);
  });
  it("shows no travel-document consequence for an adult-perspective case, and says why", () => {
    expect(multi.decision.applies).toBe(false);
    expect(multi.outcomes.every((o) => o.consequence === null)).toBe(true);
    expect(multi.decision.reasonNotApplicable?.en).toMatch(/adult/);
    expect(multi.limitations.some((l) => /outcomes\[0\]/.test(l.en))).toBe(true);
  });
  it("every multi-outcome case in the library produces one outcome item per fixture outcome", () => {
    for (const s of SCENARIOS.filter((x) => x.outcomes.length > 1)) {
      expect(buildPackage(slugForScenarioId(s.id))!.outcomes).toHaveLength(s.outcomes.length);
    }
  });
});

describe("indeterminate and unknown-holder handling", () => {
  const ntb = buildPackage("gezag-niet-te-bepalen")!;
  it("states that 'cannot be determined' does not mean nobody has gezag, in both languages", () => {
    const o = ntb.outcomes[0];
    expect(o.indeterminate).toBe(true);
    expect(o.meaning.nl).toMatch(/niet dat niemand het gezag heeft/);
    expect(o.meaning.en).toMatch(/does not mean nobody has gezag/);
    expect(ntb.claims.find((c) => c.id === "claim-outcome-0")!.text.en).toMatch(/does not mean nobody/);
  });
  it("names no consent holders and defers real-world requirements to the responsible organisation (fictional procedure)", () => {
    expect(ntb.outcomes[0].holders).toEqual([]);
    const conseq = ntb.outcomes[0].consequence!;
    // P1-6: the consequence must read as a conditional fictional example, never as a
    // universal real-world instruction (document / cost / route to a court).
    expect(conseq.nl).toMatch(/fictieve voorbeeld/);
    expect(conseq.en).toMatch(/fictional example/);
    expect(conseq.en).toMatch(/confirmed by the responsible organisation/);
    expect(conseq.nl).not.toMatch(/gratis opvragen bij de rechtbank/);
    expect(conseq.en).not.toMatch(/free of charge from the court/);
    // the starter's own source pointer stays, as an attributed source
    expect(ntb.sources.some((s) => s.id === "src-gezagsregister")).toBe(true);
  });
  it("records the tension between the rule label / facts / explanation text without resolving it", () => {
    expect(ntb.tensions).toHaveLength(1);
    const claim = ntb.claims.find((c) => c.type === "tension")!;
    expect(claim.links.every((l) => l.type === "contradicts")).toBe(true);
    expect(claim.basis).toBe("not_established");
  });
  it("labels the Mees explanation as what the test case says, and says the facts point the other way", () => {
    const nl = toelichtingSentence(ntb.outcomes[0], "nl")!;
    const en = toelichtingSentence(ntb.outcomes[0], "en")!;
    expect(nl).toMatch(/^Het testgeval geeft deze reden: de minderjarige woont niet in Nederland\./);
    expect(nl).toMatch(/in Nederland geboren, niet geëmigreerd/);
    expect(nl).toMatch(/zeggen het tegenovergestelde/);
    expect(nl).toMatch(/gemeente zou moeten nagaan waar het kind woont/);
    expect(en).toMatch(/^The test case gives this reason: the minor does not live in the Netherlands\./);
    expect(en).toMatch(/born in the Netherlands, has not emigrated/);
    expect(en).toMatch(/say the opposite/);
    expect(en).toMatch(/municipality would have to check where the child lives/);
    expect(en).not.toMatch(/The gezag determination gives this explanation/);
  });
  it("states in the unknowns that where the child lives is not established and must be checked by the municipality", () => {
    const u = ntb.unknowns.find((x) => /Where the child lives|Waar het kind woont/.test(x.en))!;
    expect(u).toBeDefined();
    expect(u.en).toBe("Where the child lives is not established: the test case gives a reason that the stated facts contradict. The municipality would have to check it.");
    expect(u.nl).toMatch(/Waar het kind woont is niet vastgesteld/);
    expect(u.nl).toMatch(/gemeente zou dat moeten nagaan/);
    expect(u.en).not.toMatch(/not stated as a fact/);
  });
  it("does not invent a guardian's name for a guardianship case", () => {
    const g = buildPackage("voogdij-derde")!;
    expect(g.outcomes[0].holdersUnknown).toBe(true);
    expect(g.outcomes[0].holders).toEqual(["een voogd"]);
    expect(g.unknowns.some((u) => /Ariana/.test(u.en))).toBe(true);
  });
});

describe("source labels and truth boundaries", () => {
  it("never marks a rule as executed, a fact as verified, or a review as real", () => {
    for (const p of [...pkgs, ...listLibrary().slice(0, 60).map((l) => buildPackage(l.slug)!)]) {
      expect(p.algorithmRole.executed).toBe(false);
      // the mode is domain-specific: fixtures state expected outputs; the
      // Zorgtoeslag example is registered-but-never-executed by design.
      expect(p.algorithmRole.mode).toBe(p.domain === "zorgtoeslag" ? "registered_not_executed" : "expected_fixture_output");
      expect(p.simulation.decisionStatus).toBe("fictional_example_no_real_decision");
      expect(p.review.realReviewer).toBeNull();
      expect(p.rules.every((r) => r.executed === false)).toBe(true);
      expect(
        p.facts.every(
          (f) =>
            f.verified === false &&
            f.causalRole === "not_established" &&
            f.status === (p.domain === "zorgtoeslag" ? "stated_in_fictional_notice" : "stated_in_test_case"),
        ),
      ).toBe(true);
      expect(p.claims.every((c) => c.reviewer === null && c.reviewStatus !== "real_review")).toBe(true);
    }
  });
  it("every claim link resolves, and every claim cites at least one typed source", () => {
    const kinds: SourceKind[] = ["starter_fixture", "public_rule_spec", "public_register_metadata", "public_legal_text", "public_guidance", "fictional_decision", "synthetic_event", "local_execution", "unavailable", "future"];
    for (const p of pkgs) {
      for (const s of p.sources) {
        expect(kinds).toContain(s.kind);
        expect(s.title.nl && s.title.en && s.note.nl && s.note.en).toBeTruthy();
      }
      for (const c of p.claims) {
        expect(c.links.length).toBeGreaterThan(0);
        for (const l of c.links) expect(resolveTarget(p, l.to, "en").label).not.toBe(l.to);
      }
    }
  });
  it("keeps the execution trace explicitly unavailable", () => {
    for (const p of pkgs) {
      // id differs per domain (src-execution / src-trace); the invariant is:
      // every package carries an explicitly unavailable, non-public trace source.
      const s = p.sources.find((x) => x.kind === "unavailable");
      expect(s, `${p.slug}: missing unavailable trace source`).toBeDefined();
      expect(s!.accessClass).toBe("none");
    }
    expect(CAPABILITIES.find((c) => c.id === "rvig-execution")!.status).toBe("unavailable");
    expect(CAPABILITIES.find((c) => c.id === "regelrecht")!.status).toBe("unavailable");
  });
  it("links the register to the case only where justified (R06/R08 are listed as NOT justified)", () => {
    const p = pkgs[0];
    expect(p.algorithmRole.registerLinkNotJustifiedFor.map((x) => x.en).join(" ")).toMatch(/R06/);
    expect(p.claims.find((c) => c.id === "claim-register")!.text.en).toMatch(/does not name the decisions/);
  });
  it("flags RvIG skip-verify / to-do tagged library cases", () => {
    const tagged = SCENARIOS.find((s) => s.tags.includes("skip-verify"))!;
    const p = buildPackage(slugForScenarioId(tagged.id))!;
    expect(p.fixtureTags.skipVerify).toBe(true);
    expect(p.limitations.some((l) => /skip-verify|to-do/.test(l.en))).toBe(true);
  });
  it("slugs are unique and reversible for all library cases", () => {
    const slugs = SCENARIOS.map((s) => slugForScenarioId(s.id));
    expect(new Set(slugs).size).toBe(SCENARIOS.length);
    for (const s of SCENARIOS) expect(scenarioIdForSlug(slugForScenarioId(s.id))).toBe(s.id);
    expect(scenarioSlug("a/b:3")).toBe("a--b-3");
  });
});

describe("synthetic events", () => {
  it("are all visibly simulated, synthetic, relative-time and explain what they cannot show", () => {
    for (const p of pkgs) {
      // Gezag shows the simulated processing timeline; the Zorgtoeslag example
      // deliberately has no events (nothing was executed) and its timeline
      // page is disabled rather than faked.
      if (p.domain === "zorgtoeslag") expect(p.events.length).toBe(0);
      else expect(p.events.length).toBeGreaterThan(0);
      for (const e of p.events) {
        expect(e.simulated).toBe(true);
        expect(e.provenance).toBe("synthetic");
        expect(e.at).toMatch(/^D\+\d \d{2}:\d{2}$/);
        expect(e.cannotShow.en).toMatch(/rule was applied|decisive/);
        expect(e.detail.nl && e.detail.en).toBeTruthy();
      }
    }
  });
  it("adult-perspective case has no application or letter events", () => {
    const ev = buildPackage("meerdere-uitkomsten")!.events;
    expect(ev.map((e) => e.title.en).join(" ")).not.toMatch(/application received|letter/i);
  });
});

describe("P1-8 language tagging (untranslated source stays visibly Dutch)", () => {
  it("curated packages are fully authored in both languages", () => {
    for (const p of pkgs) {
      expect(p.facts.length).toBeGreaterThan(0);
      expect(p.facts.every((f) => f.translated)).toBe(true);
      expect(p.rules.every((r) => r.translated)).toBe(true);
    }
  });
  it("a non-curated package keeps Dutch fallback facts with their original text", () => {
    const others = SCENARIOS.filter((s) => !CURATED.some((c) => c.scenarioId === s.id));
    expect(others.length).toBeGreaterThan(0);
    const pkg = buildPackage(slugForScenarioId(others[0].id))!;
    expect(pkg.facts.length).toBeGreaterThan(0);
    expect(pkg.facts.some((f) => !f.translated)).toBe(true);
    for (const f of pkg.facts) expect(f.textNl.length).toBeGreaterThan(0);
    expect(pkg.rules.some((r) => !r.translated)).toBe(true);
  });
});

describe("resident unknowns: case-specific first, demo-meta last", () => {
  const GENERIC_NL = [
    "Of een echte gemeente deze uitkomst ooit voor een echt besluit heeft gebruikt.",
    "Welke regelstappen een echte uitvoering zou doorlopen en welke gegevens daarbij doorslaggevend zijn.",
  ];
  const GENERIC_EN = [
    "Whether any real municipality ever used this outcome for a real decision.",
    "Which rule steps a real execution would pass through and which data items would be decisive.",
  ];

  it("the first unknown is the curated, case-specific one whenever the case has one", () => {
    for (const p of pkgs.filter((x) => x.domain === "gezag")) {
      const cur = CURATED.find((c) => c.scenarioId === p.scenarioId)!;
      if (cur.unknowns.length === 0) {
        // nothing case-specific to show: only the two generic items remain
        expect(p.unknowns.map((u) => u.nl), p.slug).toEqual(GENERIC_NL);
        continue;
      }
      expect(p.unknowns[0].nl, p.slug).toBe(cur.unknowns[0].nl);
      expect(p.unknowns[0].nl, p.slug).not.toBe(GENERIC_NL[0]);
    }
  });

  it("the two generic items are kept, last, in both languages", () => {
    for (const p of pkgs.filter((x) => x.domain === "gezag")) {
      const n = p.unknowns.length;
      expect(p.unknowns.slice(n - 2).map((u) => u.nl), p.slug).toEqual(GENERIC_NL);
      expect(p.unknowns.slice(n - 2).map((u) => u.en), p.slug).toEqual(GENERIC_EN);
    }
  });

  it("an uncurated case shows its not-curated note before the generic items", () => {
    const entry = listLibrary().find((e) => !e.curated && e.domain === "gezag")!;
    const p = buildPackage(entry.slug)!;
    expect(p.unknowns[0].nl).toContain("niet handmatig uitgewerkt");
    expect(p.unknowns.slice(-2).map((u) => u.nl)).toEqual(GENERIC_NL);
  });
});

