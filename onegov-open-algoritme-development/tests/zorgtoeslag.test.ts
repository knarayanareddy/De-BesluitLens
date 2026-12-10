/**
 * Zorgtoeslag second-domain contract (build brief gates 1–4).
 *
 * These tests pin the evidence boundaries: no execution, no calculation, no
 * amount, no case access, no Gezag leakage in either direction, and honest
 * bilingual copy. If one of these fails, the feature must be disabled rather
 * than misrepresented.
 */
import { describe, expect, it, test } from "vitest";
import { buildPackage, curatedSlugs, listLibrary, ZORG_SLUG } from "@/lib/evidence/build";
import type { EvidencePackage } from "@/lib/evidence/types";
import { buildZorgPackage } from "@/lib/evidence/domains/zorgtoeslag";
import registerSnapshot from "@/data/generated/register-snapshot-zorgtoeslag.json";
import { AS_OF, CHECKS, runChecks, ZORG_SNAPSHOT } from "@/lib/registration";
import { canvasClaims } from "@/lib/canvas";
import { applicable, cardById, CARDS, fillAnswer, resolveEvidence, suggestFor } from "@/lib/companion/answers";
import { routeQuestion } from "@/lib/companion/route";
import { getDict } from "@/lib/i18n";
import { buildHandoff } from "@/lib/handoff";
import type { L10n } from "@/lib/evidence/types";

const pkg = buildZorgPackage();
const ALL_CLAIM_IDS = [
  "zt.notice.income",
  "zt.notice.stage",
  "zt.general.calculation",
  "zt.general.final",
  "zt.boundary.trace",
  "zt.action.rights",
  "zt.general.timing",
  "zt.income.change",
];

/** every bilingual string in the package: present, non-empty, NL ≠ EN */
function l10nPairs(v: unknown, path = "$"): [L10n, string][] {
  const out: [L10n, string][] = [];
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.nl === "string" && typeof o.en === "string") out.push([o as unknown as L10n, path]);
    else for (const [k, child] of Object.entries(o)) out.push(...l10nPairs(child, `${path}.${k}`));
  } else if (Array.isArray(v)) v.forEach((child, i) => out.push(...l10nPairs(child, `${path}[${i}]`)));
  return out;
}

describe("zorgtoeslag package boundaries", () => {
  it("is built as its own domain, curated, and reachable only by its slug", () => {
    expect(pkg.domain).toBe("zorgtoeslag");
    expect(pkg.slug).toBe(ZORG_SLUG);
    expect(pkg.curated).toBe(true);
    // resolver: exact slug, no fallback the other way
    expect(buildPackage(ZORG_SLUG)?.domain).toBe("zorgtoeslag");
    expect(buildPackage("voogdij-derde")?.domain).toBe("gezag");
    expect(buildPackage("onbestaand-slug-123")).toBeNull();
    expect(buildPackage("")).toBeNull();
    const zorgEntries = listLibrary().filter((e) => e.domain === "zorgtoeslag");
    expect(zorgEntries).toHaveLength(1);
    expect(curatedSlugs()).toContain(ZORG_SLUG);
  });

  it("never claims an execution, an amount, an outcome or a real case", () => {
    expect(pkg.algorithmRole.mode).toBe("registered_not_executed");
    expect(pkg.algorithmRole.executed).toBe(false);
    expect(pkg.outcomes).toEqual([]);
    expect(pkg.events).toEqual([]);
    expect(pkg.rules).toEqual([]);
    expect(pkg.fixtureTags).toEqual({ tags: [], skipVerify: false, todo: false });
    // P1-3 (independent review): the scenario contains an illustrative
    // ADVANCE decision — that is still a decision. `applies` is therefore
    // true, while the simulation status records that no real decision was
    // ever issued (advance ≠ "not a decision").
    expect(pkg.decision.applies).toBe(true);
    expect(pkg.decision.reasonNotApplicable).toBeNull();
    expect(pkg.simulation.decisionStatus).toBe("fictional_example_no_real_decision");
    // no starter fixture provenance was borrowed from the Gezag domain
    expect(pkg.starter).toBeUndefined();
    expect(pkg.perspective).toBeUndefined();
    // the notice's € 32.000 is a stated fact, never an outcome or consequence
    const income = pkg.facts.find((f) => f.id === "zt.fact.income");
    expect(income?.status).toBe("stated_in_fictional_notice");
    expect(income?.verified).toBe(false);
    expect(income?.textNl).toContain("32.000");
    expect(pkg.outcomes).toHaveLength(0);
    // JSON must not contain a computed-amount claim anywhere
    const json = JSON.stringify(pkg);
    expect(json).not.toMatch(/aanspraak van|entitlement of|bedrag van €/i);
  });

  it("carries the brief claim ids, each linked to a real source", () => {
    expect(pkg.claims.map((c) => c.id).sort()).toEqual([...ALL_CLAIM_IDS].sort());
    for (const c of pkg.claims) {
      expect(c.links.length).toBeGreaterThan(0);
      for (const l of c.links) {
        expect(pkg.sources.some((s) => s.id === l.to), `${c.id} → ${l.to}`).toBe(true);
      }
      expect(c.reviewer).toBeNull();
      expect(c.reviewStatus).not.toBe("real_review");
    }
    const boundary = pkg.claims.find((c) => c.id === "zt.boundary.trace")!;
    expect(boundary.basis).toBe("boundary");
    expect(boundary.text.nl).toContain("niet uitgevoerd");
    expect(boundary.text.en).not.toBe(boundary.text.nl);
  });

  it("keeps register metadata apart from case evidence", () => {
    const reg = pkg.sources.find((s) => s.id === "src-register")!;
    expect(reg.kind).toBe("public_register_metadata");
    expect(reg.url).toContain("algoritmes.overheid.nl");
    // the note states how the snapshot was obtained; the sha is read from the stored file
    expect(reg.note.nl).toContain("https://algoritmes.overheid.nl/api/algoritme/NLD/39548375 op 2026-12-10");
    expect(reg.note.en).toContain("https://algoritmes.overheid.nl/api/algoritme/NLD/39548375 on 2026-12-10");
    expect(reg.note.nl + reg.note.en).toContain(registerSnapshot.sha256);
    expect(reg.note.nl + reg.note.en).not.toMatch(/build brief|re-fetched|opnieuw opgehaald/);
    // honest: no invented retrieval date or content hash for a page we did not fetch
    expect(reg.retrieved).toBeUndefined();
    expect(pkg.sources.find((s) => s.id === "src-trace")?.kind).toBe("unavailable");
    expect(pkg.sources.find((s) => s.id === "src-notice")?.accessClass).toBe("local_generated");
    // public sources are general guidance, never case rules
    for (const s of pkg.sources.filter((x) => x.kind === "public_guidance")) {
      expect(s.note.nl + s.note.en).toMatch(/algeme|general/i);
    }
    // The owner check DOES run here (W4): the same status the Gezag package uses
    // for its registration check, stated against the stored snapshot's date, and
    // consistent with what the owner page actually computes.
    const ownerCheck = pkg.capabilities.find((c) => c.id === "capability-owner-check");
    expect(ownerCheck?.status).toBe("actual_local_execution");
    expect(ownerCheck?.detail.nl).toContain(registerSnapshot.retrieved);
    expect(ownerCheck?.detail.en).toContain(registerSnapshot.retrieved);
    expect(ownerCheck?.detail.nl).toMatch(/elf veld-aanwezigheidschecks/);
    expect(ownerCheck?.detail.en).toMatch(/eleven field-presence checks/);
    expect(ownerCheck?.detail.nl).toMatch(/geen kwaliteit/);
    const ownerResults = runChecks(ZORG_SNAPSHOT.record, AS_OF, []);
    expect(CHECKS).toHaveLength(11);
    expect(ownerResults).toHaveLength(CHECKS.length);
    expect(pkg.capabilities.find((c) => c.id === "capability-gap-draft")?.status).toBe("implemented");
    expect(pkg.capabilities.find((c) => c.id === "capability-trace")?.status).toBe("unavailable");
  });

  it("is fully bilingual, including the mandatory fictional disclaimer", () => {
    for (const [pair, path] of l10nPairs(pkg)) {
      expect(pair.nl.trim().length, path).toBeGreaterThan(0);
      expect(pair.en.trim().length, path).toBeGreaterThan(0);
      expect(pair.nl, path).not.toBe(pair.en);
    }
    for (const f of pkg.facts) expect(f.translated).toBe(true);
    const t = getDict("nl");
    const tEn = getDict("en");
    expect(t.zorg.notice.note).toContain("fictief voorbeeld");
    expect(tEn.zorg.notice.note).toContain("fictional example");
    expect(t.zorg.overview.banner).toContain("verzonnen");
    expect(tEn.zorg.overview.banner).toContain("made up");
    expect(t.zorg.overview.banner).toContain("niet uitgevoerd");
    expect(tEn.zorg.overview.banner).toContain("was not executed");
    expect(t.zorg.overview.banner).toContain("juridisch advies");
    expect(tEn.zorg.overview.banner).toContain("legal advice");
    // en dict structurally mirrors nl for the zorg section
    expect(Object.keys(tEn.zorg).sort()).toEqual(Object.keys(t.zorg).sort());
    expect(Object.keys(tEn.domains).sort()).toEqual(Object.keys(t.domains).sort());
  });

  it("offers no wizard/timeline content and states it honestly instead", () => {
    const t = getDict("nl");
    expect(t.zorg.unsupported.problemText).toContain("wizard");
    expect(t.zorg.unsupported.timelineText).toContain("niet nagebootst");
    expect(getDict("en").zorg.unsupported.problemText).toContain("wizard");
    // handoff does not point a Zorgtoeslag user at the Gezag wizard
    const handoff = buildHandoff({
      pkg,
      lang: "nl",
      t,
      sel: { summary: true, question: true, evidence: false, unknowns: false },
      question: "",
      date: "2026-12-07",
    });
    expect(handoff).toContain(t.zorg.handoffQuestionEmpty);
    expect(handoff).not.toContain("Open de wizard");
  });
});

describe("zorgtoeslag canvas and companion", () => {
  it("canvas leads with the notice facts, includes the trace boundary, stays within the cap", () => {
    const claims = canvasClaims(pkg);
    expect(claims.length).toBeGreaterThanOrEqual(1);
    expect(claims.length).toBeLessThanOrEqual(5);
    expect(claims[0].type).toBe("facts");
    expect(claims.some((c) => c.type === "boundary")).toBe(true);
    for (const c of claims) {
      expect(pkg.claims.some((x) => x.id === c.id)).toBe(true);
      expect(c.text.nl).not.toBe(c.text.en);
    }
  });

  it("only offers cards that declare this domain; Gezag cards never apply", () => {
    for (const card of CARDS) {
      if (applicable(card, pkg)) {
        expect(card.domains, `${card.id} must declare domains to be applicable here`).toContain("zorgtoeslag");
      }
    }
    const suggested = suggestFor(pkg);
    expect(suggested.length).toBeGreaterThan(0);
    expect(suggested.length).toBeLessThanOrEqual(7);
    for (const card of suggested) {
      expect(card.id.startsWith("zt-"), `${card.id} suggested for zorg`).toBe(true);
    }
    // and the reverse: no zorg card answers for a Gezag package
    const gezag = buildPackage("voogdij-derde")!;
    for (const card of CARDS.filter((c) => c.id.startsWith("zt-"))) {
      expect(applicable(card, gezag)).toBe(false);
    }
  });

  it("routes the brief's questions to the right curated answers", () => {
    const calc = routeQuestion(pkg, "Hoe wordt mijn toeslag berekend?", "nl");
    expect(calc.card.id).toBe("zt-calculation");
    expect(calc.card.status).toBe("cannot_answer");
    const stage = routeQuestion(pkg, "Is this a definitive decision?", "en");
    expect(stage.card.id).toBe("zt-stage");
    const stageNl = routeQuestion(pkg, "Is dit een definitief besluit?", "nl");
    expect(stageNl.card.id).toBe("zt-stage");
    const rights = routeQuestion(pkg, "Kan ik bezwaar maken?", "nl");
    expect(rights.card.id).toBe("zt-rights");
    const privacy = routeQuestion(pkg, "mijn BSN is 123456789", "nl");
    expect(privacy.card.id).toBe("privacy");
    // long unknown question → honest fallback, still in-domain
    const noMatch = routeQuestion(pkg, "wat gebeurt er met mijn gegevens bij de belastingdienst precies?", "nl");
    expect(["no-match", "clarification"]).toContain(noMatch.card.id);
    // every applicable card renders placeholder-free in both languages
    for (const card of CARDS) {
      if (!applicable(card, pkg)) continue;
      const ev = resolveEvidence(card, pkg);
      for (const id of ev.claimIds) expect(pkg.claims.some((c) => c.id === id)).toBe(true);
      for (const id of ev.sourceIds) expect(pkg.sources.some((s) => s.id === id)).toBe(true);
      for (const lang of ["nl", "en"] as const) {
        const rendered = fillAnswer(card, pkg, lang);
        expect(rendered).not.toMatch(/\{(term|facts|unknowns|rule)\}/);
        expect(rendered.trim().length).toBeGreaterThan(20);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Independent review of PR #13: the three questions must route to their OWN
// cards (NL + EN + paraphrases), specific intent must beat generic keywords,
// and a keyword-only hit must never present itself as a full answer.
// ---------------------------------------------------------------------------
describe("review questions: exact routing (own card per question)", () => {
  const pkg = buildPackage(ZORG_SLUG) as EvidencePackage;

  test("NL question 1: waarom kan mijn toeslag later veranderen → zt-why-change (answered)", () => {
    const r = routeQuestion(pkg, "Waarom kan mijn toeslag later veranderen?", "nl");
    expect(r.card.id).toBe("zt-why-change");
    expect(r.card.status).toBe("answered");
    // cites the relevant claim, not a type-wide sweep
    expect(resolveEvidence(r.card, pkg).claimIds).toEqual(["zt.general.final"]);
  });

  test("NL question 1 paraphrase: waarom wijzigt mijn toeslag later → zt-why-change", () => {
    const r = routeQuestion(pkg, "Waarom wijzigt mijn toeslag later?", "nl");
    expect(r.card.id).toBe("zt-why-change");
  });

  test("NL question 2: wanneer komt de definitieve berekening → zt-final (NOT zt-stage)", () => {
    const r = routeQuestion(pkg, "Wanneer komt de definitieve berekening?", "nl");
    expect(r.card.id).toBe("zt-final");
    expect(r.card.status).toBe("partial"); // honest about dates for this case
  });

  test("NL question 3: hoe kan ik mijn inkomen corrigeren → zt-correct-income (NOT zt-income)", () => {
    const r = routeQuestion(pkg, "Hoe kan ik mijn inkomen corrigeren?", "nl");
    expect(r.card.id).toBe("zt-correct-income");
    expect(r.card.status).toBe("partial"); // general guidance, no case correction here
    expect(resolveEvidence(r.card, pkg).claimIds).toContain("zt.notice.income");
  });

  test("EN equivalents and a paraphrase route to the same own cards", () => {
    expect(routeQuestion(pkg, "Why can my allowance change later?", "en").card.id).toBe("zt-why-change");
    expect(routeQuestion(pkg, "Why can my allowance change later?", "en").card.status).toBe("answered");
    expect(routeQuestion(pkg, "When is the definitive calculation coming?", "en").card.id).toBe("zt-final");
    expect(routeQuestion(pkg, "How can I correct my income?", "en").card.id).toBe("zt-correct-income");
    expect(routeQuestion(pkg, "Why does my allowance differ later?", "en").card.id).toBe("zt-why-change");
  });

  test("specific intent beats a generic keyword: keyword-only hits never claim answered", () => {
    // a bare keyword with no concrete intent must not be dressed up as an
    // answered, relevant reply — clarify, or route to the right card, never mismatch
    const bare = routeQuestion(pkg, "inkomen", "nl");
    expect(["clarification", "zt-income", "zt-correct-income"]).toContain(bare.card.id);
    if (bare.card.id === "clarification") expect(bare.card.status).not.toBe("answered");

    // an unrelated question never reports answered via keyword overlap
    const unrelated = routeQuestion(pkg, "Hoe laat gaat de winkel open?", "nl");
    expect(["no-match", "clarification"]).toContain(unrelated.card.id);
    expect(unrelated.card.status).not.toBe("answered");
  });

  test("the three review questions are offered as suggestions and route to their own card", () => {
    const texts = suggestFor(pkg).map((c) => c.question.nl);
    expect(texts).toContain("Waarom kan mijn toeslag later veranderen?");
    expect(texts).toContain("Wanneer komt de definitieve berekening?");
    expect(texts).toContain("Hoe kan ik mijn inkomen corrigeren?");
    for (const card of suggestFor(pkg)) {
      const r = routeQuestion(pkg, card.question.nl, "nl");
      expect(r.card.id).toBe(card.id);
    }
  });

  test("claimIds citations are relevant and exist in the package (not id-validity alone)", () => {
    for (const id of [
      "zt-why-change",
      "zt-stage",
      "zt-final",
      "zt-correct-income",
      "zt-income",
      "zt-calculation",
      "zt-rights",
      "zt-no-execution",
      "zt-fictional",
    ]) {
      const card = cardById(id);
      expect(card, id).toBeDefined();
      const res = resolveEvidence(card!, pkg);
      expect(res.claimIds.length, id).toBeGreaterThan(0);
      for (const cid of res.claimIds) expect(pkg.claims.some((c) => c.id === cid)).toBe(true);
    }
    // the timing card cites ONLY the timing claim (relevant), not a type-wide
    // sweep of every public_guidance claim in the package
    expect(resolveEvidence(cardById("zt-final")!, pkg).claimIds).toEqual(["zt.general.timing"]);
    // the "why change" card cites the same relevant claim its answer relies on
    expect(resolveEvidence(cardById("zt-why-change")!, pkg).claimIds).toEqual(["zt.general.final"]);
  });
});

// ---------------------------------------------------------------------------
// Re-review P1: the final-calculation timing must be qualified — after
// 1 July 2027, situation-dependent, possibly later — in BOTH languages, and
// the unconditional "during 2027" claim must not survive anywhere.
// ---------------------------------------------------------------------------
describe("final-calculation timing (qualified, official wording)", () => {
  const pkg = buildPackage(ZORG_SLUG) as EvidencePackage;

  test("rejects the unconditional 'during 2027' claim in NL and EN", () => {
    const haystack =
      JSON.stringify(getDict("nl").zorg) +
      JSON.stringify(getDict("en").zorg) +
      JSON.stringify(cardById("zt-final")!.answer) +
      JSON.stringify(pkg);
    expect(haystack).not.toMatch(/in de loop van 2027/i);
    expect(haystack).not.toMatch(/during 2027/i);
    // no bare "in 2027"/"in 2027" calendar-year assertion either
    expect(haystack).not.toMatch(/\bin 2027\b/i);
  });

  test("carries the qualified wording everywhere the timing is stated (NL and EN)", () => {
    const nl = getDict("nl").zorg;
    const en = getDict("en").zorg;
    for (const nlText of [nl.overview.stage, nl.why.advance, cardById("zt-final")!.answer.nl]) {
      expect(nlText, "nl").toContain("na 1 juli 2027");
      expect(nlText, "nl").toContain("kan later zijn");
    }
    for (const enText of [en.overview.stage, en.why.advance, cardById("zt-final")!.answer.en]) {
      expect(enText, "en").toContain("after 1 July 2027");
      expect(enText, "en").toContain("may be later");
    }
    const claim = pkg.claims.find((c) => c.id === "zt.general.timing")!;
    expect(claim.text.nl).toContain("na 1 juli 2027");
    expect(claim.text.en).toContain("after 1 July 2027");
    // the answer links to the official timing explanation
    const res = resolveEvidence(cardById("zt-final")!, pkg);
    expect(res.sourceIds).toContain("src-timing");
    const timing = pkg.sources.find((x) => x.id === "src-timing")!;
    expect(timing.url).toContain("wanneer-krijg-ik-de-definitieve-berekening");
    expect(timing.kind).toBe("public_guidance");
    // and the claim links to that source (semantic relationship, not just ids)
    expect(claim.links.map((l) => l.to)).toContain("src-timing");
  });
});

// ---------------------------------------------------------------------------
// Re-review P2: the income-correction answer must be grounded in a direct,
// official income-change instruction with a narrowly scoped claim — tested
// semantically in both languages, not only by id presence.
// ---------------------------------------------------------------------------
describe("income correction: direct official source, narrow claim", () => {
  const pkg = buildPackage(ZORG_SLUG) as EvidencePackage;

  test("the claim is about reporting income changes and links to the income sources", () => {
    const claim = pkg.claims.find((c) => c.id === "zt.income.change")!;
    // semantic: both languages talk about changing/reporting income
    expect(claim.text.nl).toMatch(/wijzig/i);
    expect(claim.text.nl).toMatch(/inkomen/);
    expect(claim.text.en).toMatch(/change/i);
    expect(claim.text.en).toMatch(/income/i);
    const linkIds = claim.links.map((l) => l.to);
    expect(linkIds).toContain("src-income-change");
    // folder demoted from the answer grounding (dated March 2024): it stays
    // in the package evidence below but the current instruction page carries
    expect(linkIds).not.toContain("src-income-folder");
    const change = pkg.sources.find((x) => x.id === "src-income-change")!;
    expect(change.url).toContain("wijzigingen_doorgeven");
    expect(change.kind).toBe("public_guidance");
    // still listed in the package evidence, honestly dated
    const folder = pkg.sources.find((x) => x.id === "src-income-folder")!;
    expect(folder.url).toContain("Folder_DT_inkomensaanpassing_2024.pdf");
  });

  test("the answer cites the income sources and keeps the fictional-case boundary (NL+EN)", () => {
    const card = cardById("zt-correct-income")!;
    const res = resolveEvidence(card, pkg);
    expect(res.claimIds).toContain("zt.income.change");
    // the irrelevant final-calculation claim must no longer be cited here
    expect(res.claimIds).not.toContain("zt.general.final");
    expect(res.sourceIds).toContain("src-income-change");
    // folder demoted (dated March 2024): package listing only, not cited here
    expect(res.sourceIds).not.toContain("src-income-folder");
    expect(res.sourceIds).toContain("src-notice");
    // actionable route in both languages
    expect(card.answer.nl).toContain("Mijn toeslagen");
    expect(card.answer.nl).toContain("niets te corrigeren voor u");
    expect(card.answer.en).toContain("Mijn toeslagen");
    expect(card.answer.en).toContain("nothing for you to correct");
    // general-guidance disclaimer, no case-specific advice
    expect(card.answer.nl).toContain("geen advies over uw situatie");
    expect(card.answer.en).toContain("not advice about your situation");
  });
});
