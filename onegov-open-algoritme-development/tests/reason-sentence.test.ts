import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs, listLibrary } from "@/lib/evidence/build";
import { reasonSentence } from "@/lib/evidence/reason";
import { ZORG_SLUG } from "@/lib/evidence/domains/zorgtoeslag";

/**
 * W3 step 3: the "why" sentence is generated from the package (rule + data +
 * expected outcome) by one template, so it exists for every case and cannot be
 * a hand-written motivation. It also must not claim an execution: the rule
 * *expects* this at these data, and the decisive item is explicitly unknown.
 */

const EXECUTION_CLAIMS = [
  /is toegepast/i,
  /is uitgevoerd/i,
  /het algoritme bepaalde/i,
  /de uitkomst werd bepaald/i,
  /the algorithm applied/i,
  /the rule was applied/i,
];
// ("Which data item was decisive we do not know" is the opposite of a claim and
// is required by the template — asserted positively below.)

describe("generated reason sentence", () => {
  const slugs = curatedSlugs();

  it("exists for every curated case in both languages", () => {
    expect(slugs.length).toBeGreaterThan(0);
    for (const slug of slugs) {
      const pkg = buildPackage(slug)!;
      expect(pkg.reasonSentence.nl.length, slug).toBeGreaterThan(80);
      expect(pkg.reasonSentence.en.length, slug).toBeGreaterThan(80);
      // the parts the brief asks for: data, the reason itself, and the outcome
      expect(pkg.reasonSentence.nl, slug).toMatch(/uitkomst:/);
      expect(pkg.reasonSentence.nl, slug).toMatch(/Welk gegeven precies de doorslag gaf, weten we niet/);
      expect(pkg.reasonSentence.en, slug).toMatch(/Which data item was decisive we do not know/);
      if (pkg.rules.length) {
        // a rule is quoted only when the package has one
        expect(pkg.reasonSentence.nl, slug).toMatch(/Volgens de openbare regel «/);
        expect(pkg.reasonSentence.en, slug).toMatch(/Under the public rule/);
        expect(pkg.reasonSentence.nl, slug).toMatch(/verwacht de regel bij deze gegevens/);
      } else {
        expect(pkg.reasonSentence.nl, slug).not.toMatch(/«|Volgens de openbare regel/);
        expect(pkg.reasonSentence.en, slug).not.toMatch(/Under the public rule/);
        expect(pkg.reasonSentence.nl, slug).toMatch(/In dit voorbeeld worden deze gegevens genoemd: /);
      }
    }
  });

  it("is generated, not hardcoded: different cases give different sentences", () => {
    const a = buildPackage(slugs[0])!.reasonSentence.nl;
    const others = slugs.slice(1).map((s) => buildPackage(s)!.reasonSentence.nl);
    expect(others.some((t) => t !== a)).toBe(true);
    // the rule text of the case appears in its own sentence
    const first = buildPackage(slugs[0])!;
    if (first.rules[0]) {
      const rule = first.rules[0].textNl.replace(/\s+/g, " ").slice(0, 40);
      expect(first.reasonSentence.nl).toContain(rule.slice(0, 30));
    }
  });

  it("never claims an execution, in either language", () => {
    for (const slug of [...slugs, ZORG_SLUG]) {
      const pkg = buildPackage(slug)!;
      for (const text of [pkg.reasonSentence.nl, pkg.reasonSentence.en]) {
        for (const claim of EXECUTION_CLAIMS) {
          expect(text, `${slug}: ${claim}`).not.toMatch(claim);
        }
      }
    }
  });

  it("names the right organisation per domain and keeps the fictional boundary", () => {
    const gezag = buildPackage(slugs[0])!.reasonSentence.nl;
    const zorg = buildPackage(ZORG_SLUG)!.reasonSentence.nl;
    expect(gezag).toMatch(/vraag de gemeente het te controleren/);
    expect(zorg).toMatch(/vraag Dienst Toeslagen het te controleren/);
    expect(zorg).toMatch(/voorschot/);
    expect(buildPackage(ZORG_SLUG)!.reasonSentence.en).toMatch(/the Tax Administration/);
  });

  it("is additive in the schema: version stays 1.0.0", () => {
    expect(buildPackage(slugs[0])!.schemaVersion).toBe("1.0.0");
  });
});

/** The complete curated sentences, pinned byte-for-byte: no clipping, no "…", the template wording unchanged. */
const PINNED_SENTENCES: [string, { nl: string; en: string }][] = [
  ["gezamenlijk-ouderlijk-gezag", {
    nl: "Volgens de openbare regel «Als de ouders na de geboorte van minderjarige een periode met elkaar gehuwd zijn (geweest) of partnerschap hebben (gehad), dan hebben de ouders gezamenlijk ouderlijk gezag» verwacht de regel bij deze gegevens: Bert is 7 jaar geleden geboren, Gerda en Aart zijn 8 jaar geleden gehuwd en Bert heeft Aart en Gerda als ouders — uitkomst: gezamenlijk ouderlijk gezag. Welk gegeven precies de doorslag gaf, weten we niet; klopt er iets niet, vraag de gemeente het te controleren.",
    en: "Under the public rule “If the parents were married or in a registered partnership for a period after the child's birth, the parents have joint parental authority.”, these data lead the rule to expect: Bert was born 7 years ago, Gerda and Aart married 8 years ago and Bert has Aart and Gerda as parents — outcome: joint parental authority (gezamenlijk ouderlijk gezag). Which data item was decisive we do not know; if something is wrong, ask the municipality to check it.",
  }],
  ["gezag-niet-te-bepalen", {
    nl: "Volgens de openbare regel «een persoon die in RNI staat ingeschreven krijgt gezag niet te bepalen geleverd wanneer de leeftijd lager is dan 18 jaar» verwacht de regel bij deze gegevens: Mees is ingeschreven in de RNI en Mees is minderjarig — uitkomst: gezag niet te bepalen. Welk gegeven precies de doorslag gaf, weten we niet; klopt er iets niet, vraag de gemeente het te controleren.",
    en: "Under the public rule “A person registered in the RNI gets ‘gezag cannot be determined’ when their age is below 18.”, these data lead the rule to expect: Mees is registered in the RNI (register of non-residents) and Mees is a minor — outcome: gezag cannot be determined (gezag niet te bepalen). Which data item was decisive we do not know; if something is wrong, ask the municipality to check it.",
  }],
  ["voogdij-derde", {
    nl: "Volgens de openbare regel «Als er een gerechtelijke uitspraak is dat een voogd gezag heeft, dan is er sprake is van voogdij» verwacht de regel bij deze gegevens: in een gerechtelijke uitspraak is een derde tot voogd benoemd en de minderjarige persoon Bert met twee ouders Gerda en Aart die ten tijde van de geboorte van de minderjarige niet met elkaar gehuwd waren — uitkomst: voogdij. Welk gegeven precies de doorslag gaf, weten we niet; klopt er iets niet, vraag de gemeente het te controleren.",
    en: "Under the public rule “If there is a court ruling that a guardian holds gezag, this is guardianship (voogdij).”, these data lead the rule to expect: in a court ruling a third party was appointed guardian and the minor Bert has two parents, Gerda and Aart, who were not married to each other when Bert was born — outcome: guardianship (voogdij). Which data item was decisive we do not know; if something is wrong, ask the municipality to check it.",
  }],
  ["meerdere-uitkomsten", {
    nl: "Volgens de openbare regel «een gezagsbevraging voor een meerderjarige levert zijn gezagsrelatie met zijn niet overleden minderjarige kinderen» verwacht de regel bij deze gegevens: Laura is minderjarig, Laura heeft Hendrik als ouder 1 en Hendrik is meerderjarig — uitkomst: eenhoofdig ouderlijk gezag (en nog 2 andere uitkomsten). Welk gegeven precies de doorslag gaf, weten we niet; klopt er iets niet, vraag de gemeente het te controleren.",
    en: "Under the public rule “A gezag query for an adult returns that person's gezag relationships with their surviving minor children.”, these data lead the rule to expect: Laura is a minor, Laura has Hendrik as parent 1 and Hendrik is an adult — outcome: single-parent authority (eenhoofdig ouderlijk gezag) (and 2 more outcomes). Which data item was decisive we do not know; if something is wrong, ask the municipality to check it.",
  }],
  ["zorgtoeslag-voorschot-2026", {
    nl: "In dit voorbeeld worden deze gegevens genoemd: in de voorbeeldbrief staat een geschat jaarinkomen van € 32.000 voor 2026 en de brief noemt een voorschot voor 2026; er is nog geen definitieve berekening. Verwachte uitkomst: een voorschot; de definitieve berekening volgt later. Welk gegeven precies de doorslag gaf, weten we niet; klopt er iets niet, vraag Dienst Toeslagen het te controleren.",
    en: "In this example these data are stated: the fictional notice states an estimated annual income of € 32,000 for 2026 and the notice mentions an advance for 2026; there is no definitive calculation yet. Expected outcome: an advance; the final calculation follows later. Which data item was decisive we do not know; if something is wrong, ask the Tax Administration to check it.",
  }],
];

describe("curated reason sentences are complete and pinned", () => {
  it("pins the full NL and EN sentence of every curated case and Zorgtoeslag", () => {
    expect(PINNED_SENTENCES.map(([slug]) => slug).sort()).toEqual(curatedSlugs().sort());
    for (const [slug, expected] of PINNED_SENTENCES) {
      expect(buildPackage(slug)!.reasonSentence, slug).toEqual(expected);
    }
  });
});

describe("reason sentence cites the data the rule is about", () => {
  it("gezag-niet-te-bepalen cites Mees's RNI registration, not Mark's BRP background", () => {
    const { nl, en } = buildPackage("gezag-niet-te-bepalen")!.reasonSentence;
    expect(nl).toContain("Mees is ingeschreven in de RNI");
    expect(nl).toContain("Mees is minderjarig");
    expect(nl).not.toContain("Mark is ingeschreven in de BRP");
    expect(en).toContain("Mees is registered in the RNI");
    expect(en).not.toContain("Mark is registered in the BRP");
  });

  it("voogdij-derde cites the court ruling that appoints a guardian", () => {
    const { nl, en } = buildPackage("voogdij-derde")!.reasonSentence;
    expect(nl).toContain("gerechtelijke uitspraak is een derde tot voogd benoemd");
    expect(en).toContain("a third party was appointed guardian");
  });

  it("gezamenlijk-ouderlijk-gezag cites the marriage and the child's birth", () => {
    const { nl, en } = buildPackage("gezamenlijk-ouderlijk-gezag")!.reasonSentence;
    expect(nl).toContain("gehuwd");
    expect(nl).toContain("Bert is 7 jaar geleden geboren");
    expect(en).toContain("married 8 years ago");
  });

  it("meerdere-uitkomsten cites Laura's minority and parent, and names the extra outcomes", () => {
    const { nl, en } = buildPackage("meerdere-uitkomsten")!.reasonSentence;
    expect(nl).toContain("Laura is minderjarig");
    expect(nl).toContain("Laura heeft Hendrik als ouder 1");
    expect(nl).toContain("(en nog 2 andere uitkomsten)");
    expect(en).toContain("Laura is a minor");
    expect(en).toContain("(and 2 more outcomes)");
  });

  it("zorgtoeslag quotes no rule, has no stray period-join, and keeps its own facts", () => {
    const { nl, en } = buildPackage(ZORG_SLUG)!.reasonSentence;
    expect(nl).not.toContain("«");
    expect(nl).not.toContain("de openbare regel van Dienst Toeslagen");
    expect(nl).not.toContain(". en");
    expect(en).not.toContain("Under the public rule");
    expect(en).not.toContain(". and");
    expect(nl).toContain("In dit voorbeeld worden deze gegevens genoemd: ");
    expect(nl).toContain(". Verwachte uitkomst: ");
    expect(nl).toContain("een geschat jaarinkomen van € 32.000 voor 2026");
  });

  it("uncurated cases cite no data items: the sentence points to the facts shown on the case page", () => {
    // Upstream facts are not verified and were often clipped mid-fact, so the
    // safe template lists none of them (see tests/reason-scan.test.ts).
    const candidates = listLibrary().filter((e) => !e.curated && e.domain === "gezag").slice(0, 25);
    expect(candidates.length).toBeGreaterThan(0);
    for (const entry of candidates) {
      const pkg = buildPackage(entry.slug)!;
      expect(pkg.reasonSentence.nl, entry.slug).toContain("De gegevens van het testgeval staan hieronder");
      expect(pkg.reasonSentence.en, entry.slug).toContain("The data of the test case are shown below");
      for (const f of pkg.facts) expect(pkg.reasonSentence.nl, entry.slug).not.toContain(f.textNl.replace(/\.$/, ""));
    }
  });
});

describe("cited facts read as mid-sentence text", () => {
  const STOP_NL = ["De", "Het", "Een", "In", "Er", "Als", "Op", "Bij", "Dit", "Deze", "Volgens"];
  const STOP_EN = ["The", "A", "An", "In", "There", "If", "On", "At", "This", "These", "According"];
  const capitalisedStop = (words: string[]) => new RegExp(`(, | en | and )(${words.join("|")})\\b`);

  it("lowercases a stoplist first word of a cited fact, but never a name", () => {
    const out = reasonSentence({
      facts: [
        { nl: "De minderjarige persoon Bert heeft twee ouders.", en: "The minor Bert has two parents." },
        { nl: "Mees is minderjarig.", en: "Mees is a minor." },
        { nl: "In de voorbeeldbrief staat een bedrag.", en: "In the example letter an amount is stated." },
      ],
      outcome: { nl: "gezag", en: "authority" },
      actor: { nl: "de gemeente", en: "the municipality" },
    });
    expect(out.nl).toContain("genoemd: de minderjarige persoon Bert heeft twee ouders, Mees is minderjarig en in de voorbeeldbrief staat een bedrag.");
    expect(out.en).toContain("the minor Bert has two parents, Mees is a minor and in the example letter an amount is stated.");
    expect(out.nl).not.toMatch(/ De /);
  });

  it("no cited fact after the first starts with a capitalised stoplist word, in either language", () => {
    for (const slug of [...curatedSlugs(), ...listLibrary().filter((e) => !e.curated).slice(0, 25).map((e) => e.slug)]) {
      const pkg = buildPackage(slug)!;
      expect(pkg.reasonSentence.nl, slug).not.toMatch(capitalisedStop(STOP_NL));
      expect(pkg.reasonSentence.en, slug).not.toMatch(capitalisedStop(STOP_EN));
    }
  });
});


describe("negative example detection (uncurated template)", () => {
  const NEG = "maar de verwachte uitkomst is anders";
  const base = {
    uncurated: true,
    facts: [],
    outcome: { nl: "gezag niet te bepalen", en: "gezag cannot be determined" },
    actor: { nl: "de gemeente", en: "the municipality" },
  };
  const INDETERMINATE_RULE =
    "Het gezag kan (nog) niet worden bepaald voor een minderjarige, waarbij volgens de gegevens in de BRP van rechtswege eenhoofdig ouderlijk gezag zou worden bepaald";

  it("a rule with indeterminate wording is not negative when the outcome is niet_te_bepalen, even if it names another outcome", () => {
    const out = reasonSentence({ ...base, ruleNl: INDETERMINATE_RULE, outcomeTypes: ["niet_te_bepalen"] });
    expect(out.nl).not.toContain(NEG);
    expect(out.en).not.toContain("but the expected outcome is different");
  });

  it("a rule that names an outcome other than the package's is negative", () => {
    const out = reasonSentence({ ...base, ruleNl: "Als X, dan is er voogdij", outcomeTypes: ["gezamenlijk_ouderlijk_gezag"] });
    expect(out.nl).toContain(NEG);
    expect(out.en).toContain("but the expected outcome is different");
  });

  it("a rule with no recognisable outcome is not negative", () => {
    const out = reasonSentence({ ...base, ruleNl: "Als X, dan Y.", outcomeTypes: ["voogdij"] });
    expect(out.nl).not.toContain(NEG);
  });

  it("is not negative when the package outcome types are unknown", () => {
    const out = reasonSentence({ ...base, ruleNl: "Als X, dan is er voogdij" });
    expect(out.nl).not.toContain(NEG);
  });

  it("geen gezag and geen gezaghouder express the same outcome, so a rule naming either matches either", () => {
    const rule = "wordt geen gezag geleverd";
    expect(reasonSentence({ ...base, ruleNl: rule, outcomeTypes: ["geen_gezaghouder"] }).nl).not.toContain(NEG);
    expect(reasonSentence({ ...base, ruleNl: rule, outcomeTypes: ["geen_gezag"] }).nl).not.toContain(NEG);
  });
});
