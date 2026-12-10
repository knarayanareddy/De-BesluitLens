import { describe, expect, it } from "vitest";
import { buildPackage, curatedSlugs, listLibrary } from "@/lib/evidence/build";
import type { EvidencePackage } from "@/lib/evidence/types";
import {
  applicable,
  CARDS,
  cardById,
  fillAnswer,
  resolveEvidence,
  suggestFor,
  looksLikeIdentifier,
} from "@/lib/companion/answers";
import { routeQuestion } from "@/lib/companion/route";
import { canvasClaims, CANVAS_MAX } from "@/lib/canvas";
import { getRecognitionCtor, speechLang } from "@/lib/speech";

const curated = curatedSlugs().map((s) => buildPackage(s) as EvidencePackage);

function firstText(pkg: EvidencePackage, lang: "nl" | "en"): string {
  return `${pkg.headline[lang]} ${pkg.summary[lang]}`;
}

describe("curated answer cards", () => {
  it("every card is fully bilingual with non-empty question and answer", () => {
    for (const card of CARDS) {
      expect(card.question.nl.trim(), card.id).toBeTruthy();
      expect(card.question.en.trim(), card.id).toBeTruthy();
      expect(card.answer.nl.trim(), card.id).toBeTruthy();
      expect(card.answer.en.trim(), card.id).toBeTruthy();
      expect(card.answer.nl, `${card.id}: answers must differ between languages`).not.toBe(
        card.answer.en,
      );
      expect(card.id).toMatch(/^[a-z-]+$/);
    }
  });

  it("router fallbacks and the privacy interrupt exist with the right chips", () => {
    expect(cardById("clarification")?.chip).toBe("none");
    expect(cardById("no-match")?.chip).toBe("none");
    expect(cardById("privacy")?.chip).toBe("privacy");
    expect(cardById("clarification")?.hidden).toBe(true);
    expect(cardById("no-match")?.hidden).toBe(true);
  });

  it("case-isolation constraints are declared (slugs exist, outcome types valid)", () => {
    const knownSlugs = new Set(listLibrary().map((e) => e.slug));
    for (const card of CARDS) {
      for (const slug of card.slugs ?? []) expect(knownSlugs.has(slug), `${card.id}:${slug}`).toBe(true);
      for (const type of card.outcomeTypes ?? []) {
        expect(
          ["ouderlijk_gezag", "medebewind", "niet_te_bepalen", "gezag_derde", "voogdij"] as string[],
        ).toContain(type);
      }
    }
  });

  it("misconception cards are offered as suggestions on at least one curated case", () => {
    for (const id of ["nobody-gezag", "which-data", "not-real", "object", "human"]) {
      const card = cardById(id)!;
      expect(card.suggest, id).toBe(true);
      expect(curated.some((pkg) => applicable(card, pkg)), id).toBe(true);
    }
  });
});

describe("answer ↔ evidence linkage (every package, every applicable card)", () => {
  it("all 295 library packages (both domains) resolve real evidence ids and render placeholder-free answers", () => {
    const slugs = listLibrary().map((e) => e.slug);
    expect(slugs).toHaveLength(295);
    for (const slug of slugs) {
      const pkg = buildPackage(slug)!;
      for (const card of CARDS) {
        if (!applicable(card, pkg)) continue;
        const ev = resolveEvidence(card, pkg);
        for (const id of ev.claimIds) expect(pkg.claims.some((c) => c.id === id), `${slug}/${card.id}/${id}`).toBe(true);
        for (const id of ev.sourceIds) expect(pkg.sources.some((s) => s.id === id), `${slug}/${card.id}/${id}`).toBe(true);
        if (card.claimTypes || card.sourceIds?.length) {
          expect(
            ev.claimIds.length + ev.sourceIds.length,
            `${slug}/${card.id} must link at least one real evidence record`,
          ).toBeGreaterThan(0);
        }
        for (const lang of ["nl", "en"] as const) {
          const rendered = fillAnswer(card, pkg, lang);
          expect(rendered, `${slug}/${card.id}/${lang} placeholder left`).not.toMatch(/\{(term|facts|unknowns|rule)\}/);
          expect(rendered.trim().length).toBeGreaterThan(20);
        }
      }
    }
  });
});

describe("case isolation", () => {
  const indeterminate = buildPackage("gezag-niet-te-bepalen")!;
  const joint = buildPackage("gezamenlijk-ouderlijk-gezag")!;
  const guardian = buildPackage("voogdij-derde")!;

  it("the 'nobody has authority' card only applies to indeterminate packages", () => {
    const card = cardById("nobody-gezag")!;
    expect(applicable(card, indeterminate)).toBe(true);
    expect(applicable(card, joint)).toBe(false);
    expect(applicable(card, guardian)).toBe(false);
  });

  it("the guardian card only applies to its own case", () => {
    const card = cardById("gezag-holder")!;
    expect(applicable(card, guardian)).toBe(true);
    expect(applicable(card, joint)).toBe(false);
    expect(suggestFor(joint).some((c) => c.id === "gezag-holder")).toBe(false);
    expect(suggestFor(guardian).some((c) => c.id === "gezag-holder")).toBe(true);
  });

  it("multi-outcome cards only apply to multi-outcome cases", () => {
    const card = cardById("multiple-outcomes")!;
    expect(applicable(card, buildPackage("meerdere-uitkomsten")!)).toBe(true);
    expect(applicable(card, joint)).toBe(false);
  });

  it("routing never returns an inapplicable card", () => {
    const questions = ["betekent dit dat niemand gezag heeft", "waarom een voogd gezag", "waarom staan hier meerdere uitkomsten"];
    for (const pkg of curated) {
      for (const q of questions) {
        const routed = routeQuestion(pkg, q, "nl");
        expect(applicable(routed.card, pkg), `${pkg.slug} ← ${q}`).toBe(true);
      }
    }
    expect(routeQuestion(joint, "betekent dit dat niemand gezag heeft", "nl").card.id).not.toBe(
      "nobody-gezag",
    );
  });

  it("suggestions are non-empty, capped and case-appropriate", () => {
    for (const pkg of curated) {
      const s = suggestFor(pkg);
      expect(s.length, pkg.slug).toBeGreaterThanOrEqual(3);
      expect(s.length, pkg.slug).toBeLessThanOrEqual(7);
      for (const card of s) expect(applicable(card, pkg)).toBe(true);
    }
    expect(suggestFor(indeterminate).some((c) => c.id === "nobody-gezag")).toBe(true);
  });
});

describe("deterministic question routing", () => {
  const indeterminate = buildPackage("gezag-niet-te-bepalen")!;
  const joint = buildPackage("gezamenlijk-ouderlijk-gezag")!;

  it.each([
    ["nl", "welke gegevens zijn hier gebruikt?", "which-data"],
    ["nl", "is dit een echt besluit?", "not-real"],
    ["nl", "is het algoritme hier uitgevoerd?", "algorithm-ran"],
    ["nl", "kan ik bezwaar maken?", "object"],
    ["nl", "hoe krijg ik een mens te spreken?", "human"],
    ["nl", "wie beslist er uiteindelijk?", "who-decides"],
    ["en", "which data was used here?", "which-data"],
    ["en", "is this a real decision?", "not-real"],
    ["en", "can i object?", "object"],
    ["en", "how do i get a person involved?", "human"],
    ["en", "who actually decides?", "who-decides"],
  ] as const)("routes %s question %j to %s", (lang, q, expected) => {
    expect(routeQuestion(joint, q, lang).card.id).toBe(expected);
  });

  it("the indeterminate misconception routes only on the indeterminate case", () => {
    expect(routeQuestion(indeterminate, "betekent dit dat niemand gezag heeft", "nl").card.id).toBe(
      "nobody-gezag",
    );
    expect(routeQuestion(joint, "betekent dit dat niemand gezag heeft", "nl").card.id).not.toBe(
      "nobody-gezag",
    );
    expect(routeQuestion(indeterminate, "does this mean nobody has authority", "en").card.id).toBe(
      "nobody-gezag",
    );
  });

  it("identifier-looking input is interrupted by the privacy card before anything else", () => {
    expect(looksLikeIdentifier("mijn bsn is 123456789")).toBe(true);
    expect(looksLikeIdentifier("bel me op 0612345678")).toBe(true);
    for (const q of ["123456789", "BSN 123456789 hier", "wat betekent dit 987654321 dan?"]) {
      expect(routeQuestion(joint, q, "nl").card.id, q).toBe("privacy");
    }
  });

  it("detects personal data: BSN with separators, email, IBAN, phone, postcode and house number", () => {
    const positives = [
      "mijn bsn is 123 456 789",
      "mijn bsn is 123.456.789",
      "1234567",
      "mail me: jan.jansen@example.nl",
      "mijn IBAN is NL91 ABNA 0417 1643 00",
      "NL91ABNA0417164300",
      "bel me op 06-12345678",
      "bel me op 06 12 34 56 78",
      "bel 020-1234567",
      "bel +31 6 12345678",
      "woon ik op 1011 AB 12",
      "Hoofdstraat 12, 1011 AB Amsterdam",
    ];
    for (const q of positives) expect(looksLikeIdentifier(q), q).toBe(true);
  });

  it("detects lowercase postcodes, street + number (+ place) and dates of birth with context", () => {
    const positives = [
      "2511cv 12",
      "2511 cv 12",
      "ik woon op 2511 cv 12",
      "Kerkstraat 12 Den Haag",
      "ik woon in de Hoofdweg 3",
      "geboren 12-03-1985",
      "geboren 12/03/1985",
      "geboortedatum 12 maart 1985",
      "born 12-03-1985",
      "date of birth 12/03/1985",
    ];
    for (const q of positives) expect(looksLikeIdentifier(q), q).toBe(true);
  });

  it("does not flag a bare date, or a street-like word without a number", () => {
    const negatives = [
      "vanaf 12-03-1985",
      "per 12 maart 1985 gold de regel",
      "de markt is druk",
      "in de weg zit een probleem",
    ];
    for (const q of negatives) expect(looksLikeIdentifier(q), q).toBe(false);
  });

  it("does not flag years, amounts, durations or article numbers", () => {
    const negatives = [
      "wat betekent dit in 2026?",
      "wat is de uitkomst bij € 32.000 inkomen?",
      "vanaf 18 jaar",
      "na 6 weken",
      "zie artikel 3:46",
      "in 2026 en 3 weken",
      "wat gebeurt er bij 2 kinderen?",
      "gezag bij een kind van 12 jaar",
      "per 1 juli 2027 wat gebeurt er",
      "wat gebeurt er op 12 maart 2026?",
      "in 2026 en 3 weken",
      "12-03-1985 is een datum in het algemeen",
    ];
    for (const q of negatives) expect(looksLikeIdentifier(q), q).toBe(false);
  });

  it("detects separated postcode and house number, a labelled postcode, DOB formats and number-first English addresses", () => {
    const positives = [
      "Mijn postcode is 2511cv en mijn huisnummer is 12.",
      "Mijn postcode is 2511 CV en mijn huisnummer is 12.",
      "postcode 2511 CV, huisnummer 12",
      "mijn postcode is 2511cv",
      "postcode: 2511 CV",
      "DOB March 12 1985",
      "Date of birth: 1985-03-12",
      "born 1985-03-12",
      "geboren 1985-03-12",
      "My address is 12 High Street, London.",
      "I live at 12 high street.",
      "I live at 4 Elm Road",
    ];
    for (const q of positives) expect(looksLikeIdentifier(q), q).toBe(true);
  });

  it("does not flag grouped amounts written with euro or EUR, nor a bare word 'postcode'", () => {
    const negatives = [
      "Het bedrag is 1.250.000 euro.",
      "Het bedrag is 1.250.000 euro",
      "Het bedrag is EUR 1.250.000.",
      "Het bedrag is € 1.250.000.",
      "Wat is een postcode?",
      "wat is 2026?",
      "Vanaf 18 jaar",
      "zie artikel 3:46",
      "per 1 juli 2027",
      "I have 2 close friends",
    ];
    for (const q of negatives) expect(looksLikeIdentifier(q), q).toBe(false);
  });

  it("unmatched questions fall back to clarification or no-match — never an invented answer", () => {
    const short = routeQuestion(joint, "gezellig", "nl");
    expect(short.card.id).toBe("clarification");
    const long = routeQuestion(joint, "wat vindt u van de weersverwachting voor morgen in Delft", "nl");
    expect(long.card.id).toBe("no-match");
    expect(["clarification", "cannot_answer"]).toContain(long.card.status);
  });

  it("routing is deterministic for repeated input", () => {
    const a = routeQuestion(joint, "welke regel hoort hierbij?", "nl");
    const b = routeQuestion(joint, "welke regel hoort hierbij?", "nl");
    expect(a.card.id).toBe(b.card.id);
    expect(a.answer).toBe(b.answer);
  });
});

describe("boundary preservation in answers", () => {
  const joint = buildPackage("gezamenlijk-ouderlijk-gezag")!;

  it("no answer claims an execution of the algorithm", () => {
    for (const card of CARDS) {
      for (const lang of ["nl", "en"] as const) {
        expect(card.answer[lang], `${card.id}/${lang}`).not.toMatch(
          /algoritme (is|werd) hier uitgevoerd|algorithm was executed here/i,
        );
      }
    }
  });

  it("the not-a-real-decision and algorithm answers state the boundary in both languages", () => {
    for (const id of ["not-real", "algorithm-ran"]) {
      const card = cardById(id)!;
      expect(card.answer.nl).toMatch(/niet uitgevoerd|geen koppeling/i);
      expect(card.answer.en).toMatch(/not executed|no connection/i);
    }
  });

  it("the objection answer gives no deadline and points at the resident's own notice", () => {
    const card = cardById("object")!;
    expect(card.answer.nl).toMatch(/geen juridisch advies|geen datum/i);
    expect(card.answer.nl).toMatch(/besluitbrief/);
    expect(card.answer.en).toMatch(/no legal advice|no date/i);
    expect(card.answer.en).toMatch(/decision letter/i);
    expect(card.answer.nl).not.toMatch(/\b\d{1,2}\s+(dagen|werkdagen|weken)\b/i);
    expect(card.answer.en).not.toMatch(/\b\d{1,2}\s+(days|working days|weeks)\b/i);
  });

  it("answers do not contain BSN-like numbers", () => {
    for (const card of CARDS) {
      expect(card.answer.nl).not.toMatch(/(^|\D)\d{9}(\D|$)/);
      expect(card.answer.en).not.toMatch(/(^|\D)\d{9}(\D|$)/);
    }
  });

  it("the demo answers read as demo answers", () => {
    const rendered = fillAnswer(cardById("not-real")!, joint, "nl");
    expect(rendered).toMatch(/testvoorbeeld/);
    expect(firstText(joint, "nl").length).toBeGreaterThan(10);
  });
});

describe("decision canvas selection", () => {
  it.each(curatedSlugs())("%s yields 1..%d claims in reading order with resolvable links", (slug) => {
    const pkg = buildPackage(slug)!;
    const claims = canvasClaims(pkg);
    expect(claims.length).toBeGreaterThanOrEqual(1);
    expect(claims.length).toBeLessThanOrEqual(CANVAS_MAX);
    // outcome statements come first in the Gezag example; the Zorgtoeslag
    // canvas opens with the notice's stated facts (no outcomes there)
    if (pkg.domain === "zorgtoeslag") {
      expect(claims[0].type).toBe("facts");
      expect(claims[0].id.startsWith("zt.")).toBe(true);
    } else {
      expect(claims[0].type).toBe("outcome");
      expect(claims[0].id.startsWith("claim-")).toBe(true);
    }
    for (const claim of claims) {
      expect(pkg.claims.some((c) => c.id === claim.id)).toBe(true);
      expect(claim.text.nl.length).toBeGreaterThan(10);
      expect(claim.text.en.length).toBeGreaterThan(10);
      expect(claim.text.nl).not.toBe(claim.text.en);
    }
  });

  it("is deterministic for a fixed package", () => {
    const pkg = buildPackage("meerdere-uitkomsten")!;
    expect(canvasClaims(pkg).map((c) => c.id)).toEqual(canvasClaims(pkg).map((c) => c.id));
  });
});

describe("speech capability detection (never faked)", () => {
  it("returns null for windows without speech recognition", () => {
    expect(getRecognitionCtor(undefined)).toBe(null);
    expect(getRecognitionCtor({} as Window)).toBe(null);
    expect(getRecognitionCtor({ SpeechRecognition: 42 } as unknown as Window)).toBe(null);
  });

  it("returns the constructor when the browser exposes one", () => {
    class FakeRecognition {
      lang = "";
      interimResults = false;
      continuous = false;
      start() {}
      stop() {}
      onresult: null = null;
      onerror: null = null;
      onend: null = null;
    }
    const win = { webkitSpeechRecognition: FakeRecognition } as unknown as Window;
    const ctor = getRecognitionCtor(win);
    expect(ctor).toBe(FakeRecognition);
    expect(new ctor!()).toBeInstanceOf(FakeRecognition);
  });

  it("maps the UI language to a speech locale", () => {
    expect(speechLang("nl")).toBe("nl-NL");
    expect(speechLang("en")).toBe("en-US");
  });
});
