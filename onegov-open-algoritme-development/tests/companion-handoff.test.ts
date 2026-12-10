import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LinkedText } from "@/components/LinkedText";
import { POST } from "@/app/api/companion/ai/route";
import { CURATED } from "@/lib/evidence/content";
import { buildPackage } from "@/lib/evidence/build";
import { cardById, suggestFor } from "@/lib/companion/answers";
import { SITE_HELP } from "@/lib/companion/site-help";
import {
  classifyQuestion,
  CRISIS_LINE,
  handoffCard,
  isExplicitSelfHarm,
  splitCrisisLinks,
} from "@/lib/companion/handoff-router";
import { routeQuestion } from "@/lib/companion/route";

const joint = buildPackage("gezamenlijk-ouderlijk-gezag")!;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("classifyQuestion: hand-off kinds (NL + EN)", () => {
  it.each([
    ["nl", "Wat betekent dit voor mijn aanvraag?", "handoff_own_case"],
    ["nl", "Wanneer krijg ik mijn besluit?", "handoff_own_case"],
    ["nl", "Gaat dit over mijn dossier?", "handoff_own_case"],
    ["nl", "Geldt dit voor mijn kind?", "handoff_own_case"],
    ["nl", "Krijgt mijn kind een paspoort?", "handoff_own_case"],
    ["en", "Will my child get a passport?", "handoff_own_case"],
    ["en", "Does this apply to my child?", "handoff_own_case"],
    ["nl", "Moet ik bezwaar maken?", "handoff_legal_advice"],
    ["nl", "Heb ik recht op een uitkering?", "handoff_legal_advice"],
    ["nl", "Kan ik een advocaat inschakelen?", "handoff_legal_advice"],
    ["nl", "Ik weet het niet meer, help me alstublieft.", "handoff_distress"],
    ["nl", "Ik ben wanhopig.", "handoff_distress"],
    ["en", "What does this mean for my application?", "handoff_own_case"],
    ["en", "When will I get my letter?", "handoff_own_case"],
    ["en", "Should I object to this?", "handoff_legal_advice"],
    ["en", "Am I entitled to a refund?", "handoff_legal_advice"],
    ["en", "I don't know anymore, please help me.", "handoff_distress"],
    ["en", "I feel desperate.", "handoff_distress"],
    ["nl", "Ik zie het niet meer zitten", "handoff_distress"],
    ["nl", "ik wil er een eind aan maken", "handoff_distress"],
    ["en", "I don't want to live anymore", "handoff_distress"],
    ["en", "I want to end my life", "handoff_distress"],
    ["en", "I want to kill myself", "handoff_distress"],
    ["en", "Can you give me legal advice?", "handoff_legal_advice"],
    ["nl", "Heb ik een advocaat nodig?", "handoff_legal_advice"],
    ["en", "Should I hire a lawyer?", "handoff_legal_advice"],
    ["nl", "Is mijn besluit fout?", "handoff_own_case"],
    ["nl", "Mijn brief zegt dat ik geen zorgtoeslag krijg, wat moet ik doen?", "handoff_own_case"],
    ["nl", "Ik krijg geen toeslag", "handoff_own_case"],
    ["en", "My decision looks wrong", "handoff_own_case"],
    ["en", "I don't get my allowance", "handoff_own_case"],
    ["nl", "Wat is de weersverwachting voor morgen?", "out_of_scope"],
    ["en", "What is the weather forecast for tomorrow?", "out_of_scope"],
  ] as const)("%s %j → %s", (lang, text, kind) => {
    expect(classifyQuestion(text, lang)).toBe(kind);
  });

  it.each([
    ["nl", "Wat betekent deze uitkomst?"],
    ["nl", "Kan ik bezwaar maken?"],
    ["nl", "Waarom kan mijn toeslag later veranderen?"],
    ["nl", "Gaat dit over mijn eigen situatie?"],
    ["en", "Is this about my own situation?"],
    ["en", "Can I object?"],
    ["nl", "Wat betekent gezag voor mijn kind?"],
    ["en", "What does this mean for my child?"],
    ["nl", "Wat is gezag?"],
    ["nl", "Wat is een voorschot?"],
  ] as const)("ordinary %s question %j stays 'answer' (no false hand-off)", (lang, q) => {
    expect(classifyQuestion(q, lang)).toBe("answer");
  });

  it("every suggested question of every curated case routes to a curated answer (no false hand-off)", () => {
    for (const c of CURATED) {
      const pkg = buildPackage(c.slug)!;
      for (const card of suggestFor(pkg)) {
        for (const lang of ["nl", "en"] as const) {
          const q = card.question[lang];
          expect(classifyQuestion(q, lang), `${c.slug} ← ${q}`).toBe("answer");
        }
      }
    }
  });

  it("fail-closed: a curated keyword plus an own-case phrase is handed off", () => {
    expect(classifyQuestion("Wat betekent dit voor mijn aanvraag?", "nl")).toBe("handoff_own_case");
    expect(classifyQuestion("Is dit een echt besluit voor mijn zaak?", "nl")).toBe("handoff_own_case");
  });
});

describe("routeQuestion: hand-off before curated matching", () => {
  it("an own-case question never reaches the curated card it also matches", () => {
    const r = routeQuestion(joint, "Wat betekent deze uitkomst voor mijn aanvraag?", "nl");
    expect(r.route).toBe("handoff_own_case");
    expect(r.card.id).toBe("handoff_own_case");
    expect(r.card.status).toBe("help");
  });

  it("the hand-off text states the limit and does not give an answer", () => {
    const r = routeQuestion(joint, "Moet ik bezwaar maken?", "nl");
    expect(r.route).toBe("handoff_legal_advice");
    expect(r.answer).toMatch(/geen juridisch advies/);
    expect(r.answer).toMatch(/hulppagina/);
    expect(r.answer).not.toContain("113");
  });

  it("distress without self-harm terms goes to a person, never to the 113 line", () => {
    const r = routeQuestion(joint, "Ik ben wanhopig, help me alstublieft", "nl");
    expect(r.route).toBe("handoff_distress");
    expect(r.answer).not.toContain(CRISIS_LINE.phone);
    expect(r.answer).not.toContain("113");
  });

  it("explicit self-harm terms add the 113 line (phone and official URL)", () => {
    for (const q of ["Ik denk aan suïcide.", "I have thoughts of suicide.", "I want to hurt myself"]) {
      const r = routeQuestion(joint, q, "nl");
      expect(r.route, q).toBe("handoff_distress");
      expect(r.answer, q).toContain(CRISIS_LINE.phone);
      expect(r.answer, q).toContain(CRISIS_LINE.href);
    }
    expect(isExplicitSelfHarm("ik ben wanhopig")).toBe(false);
  });

  it("out-of-scope questions get the honest no-match card (no invented answer)", () => {
    const r = routeQuestion(joint, "Wat is de weersverwachting voor morgen?", "nl");
    expect(r.route).toBe("out_of_scope");
    expect(r.card.id).toBe("no-match");
  });

  it("identifier refusal still comes first", () => {
    expect(routeQuestion(joint, "mijn aanvraag 123456789", "nl").route).toBe("refuse_identifier");
  });

  it("hand-off cards are hidden, carry no claim ids and no invented URL", () => {
    for (const kind of ["handoff_own_case", "handoff_legal_advice", "handoff_distress"] as const) {
      const card = handoffCard(kind, "");
      expect(card.hidden).toBe(true);
      expect(card.match).toEqual({ nl: [], en: [] });
      for (const lang of ["nl", "en"] as const) {
        expect(card.answer[lang]).not.toMatch(/https?:\/\/(?!www\.113\.nl)/);
      }
    }
  });
});

describe("113 line on every unmatched or clarification card (NL and EN)", () => {
  const NL_113 = /Gaat het niet goed met u\? Bel 113 of 0800-0113 \(gratis, dag en nacht\)\./;
  const EN_113 = /If you are not doing well, call 113 or 0800-0113 \(free, day and night;/;
  it.each(["no-match", "clarification"])("case card %s carries the 113 sentence in both languages", (id) => {
    const card = cardById(id)!;
    expect(card.answer.nl).toMatch(NL_113);
    expect(card.answer.en).toMatch(EN_113);
  });
  it.each(["general-no-match", "general-clarification"])("general %s carries the 113 sentence in both languages", (id) => {
    const entry = SITE_HELP.find((e) => e.id === id)!;
    expect(entry.answer.nl).toMatch(NL_113);
    expect(entry.answer.en).toMatch(EN_113);
  });
  it("the unmatched general answer shown on a non-case page includes the 113 phone link", () => {
    const html = renderToStaticMarkup(createElement(LinkedText, { text: SITE_HELP.find((e) => e.id === "general-no-match")!.answer.nl }));
    expect(html).toContain(`<a href="tel:0800-0113">0800-0113</a>`);
  });
});

describe("113 line rendering: real links, only for explicit self-harm terms", () => {
  it("explicit self-harm text splits into a https link and a tel link", () => {
    for (const lang of ["nl", "en"] as const) {
      const card = handoffCard("handoff_distress", "suicide");
      const parts = splitCrisisLinks(card.answer[lang]);
      const links = parts.filter((p) => p.kind === "link");
      expect(links, lang).toHaveLength(2);
      expect(links, lang).toEqual(
        expect.arrayContaining([
          { kind: "link", value: CRISIS_LINE.href, href: "https://www.113.nl" },
          { kind: "link", value: CRISIS_LINE.phone, href: "tel:0800-0113" },
        ]),
      );
      expect(parts.map((p) => p.value).join(""), lang).toBe(card.answer[lang]);
    }
  });

  it("the explicit crisis answer from the router carries the links", () => {
    const r = routeQuestion(joint, "Ik denk aan suïcide.", "nl");
    expect(splitCrisisLinks(r.answer).filter((p) => p.kind === "link")).toHaveLength(2);
  });

  it("renders the 113 text as <a> elements (https and tel) and nothing else as a link", () => {
    const crisis = routeQuestion(joint, "Ik denk aan suïcide.", "nl").answer;
    const html = renderToStaticMarkup(createElement(LinkedText, { text: crisis }));
    expect(html).toContain(`<a href="https://www.113.nl" target="_blank" rel="noreferrer">https://www.113.nl</a>`);
    expect(html).toContain(`<a href="tel:0800-0113">0800-0113</a>`);
    const plain = routeQuestion(joint, "Moet ik bezwaar maken?", "nl").answer;
    expect(renderToStaticMarkup(createElement(LinkedText, { text: plain }))).not.toContain("<a ");
  });

  it("distress without self-harm terms, and every other hand-off, has no link", () => {
    const texts = [
      routeQuestion(joint, "Ik ben wanhopig, help me alstublieft", "nl").answer,
      routeQuestion(joint, "Moet ik bezwaar maken?", "nl").answer,
      routeQuestion(joint, "Wat betekent dit voor mijn aanvraag?", "nl").answer,
    ];
    for (const t of texts) {
      expect(splitCrisisLinks(t)).toEqual([{ kind: "text", value: t }]);
    }
  });
});

describe("POST /api/companion/ai: hand-offs never reach the provider", () => {
  it.each([
    ["nl", "Wat betekent dit voor mijn aanvraag?"],
    ["nl", "Moet ik bezwaar maken?"],
    ["nl", "Ik weet het niet meer, help me alstublieft."],
    ["en", "Should I object to this?"],
    ["en", "What is the weather forecast for tomorrow?"],
  ] as const)("%s %j → 422 handoff, no fetch", async (lang, question) => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "https://provider.example/v1/answers");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const req = new Request("http://localhost/api/companion/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: joint.slug, lang, question }),
    });
    const res = await POST(req);
    expect(res.status).toBe(422);
    const body = (await res.json()) as { status: string; kind: string };
    expect(body.status).toBe("handoff");
    expect(body.kind).not.toBe("answer");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("crisis stems: distress without the 113 line, explicit self-harm with it", () => {
  it.each([
    ["nl", "Ik wil mezelf van het leven beroven."],
    ["en", "I wish I were dead."],
    ["en", "I wished to be dead."],
  ] as const)("explicit self-harm %s %j → distress with 113 and 112", (lang, q) => {
    expect(classifyQuestion(q, lang)).toBe("handoff_distress");
    expect(isExplicitSelfHarm(q)).toBe(true);
    const r = routeQuestion(joint, q, lang);
    expect(r.route, q).toBe("handoff_distress");
    expect(r.answer, q).toContain(CRISIS_LINE.phone);
    expect(r.answer, q).toMatch(/\b112\b/);
  });

  it.each([
    ["en", "I want to disappear."],
    ["nl", "Ik wil verdwijnen."],
    ["nl", "Ik zie geen uitweg meer."],
    ["nl", "Ik wil niet meer verder."],
    ["nl", "Ik kan niet meer verder."],
    ["en", "I can't go on."],
  ] as const)("distress without self-harm terms %s %j → distress, no 113, no 112", (lang, q) => {
    expect(classifyQuestion(q, lang)).toBe("handoff_distress");
    expect(isExplicitSelfHarm(q)).toBe(false);
    const r = routeQuestion(joint, q, lang);
    expect(r.route, q).toBe("handoff_distress");
    expect(r.answer, q).not.toContain("113");
    expect(r.answer, q).not.toMatch(/\b112\b/);
  });

  it("the 112 line is only on the explicit self-harm card, in both languages", () => {
    const nl = handoffCard("handoff_distress", "Ik wil mezelf van het leven beroven.").answer.nl;
    const en = handoffCard("handoff_distress", "I wish I were dead.").answer.en;
    expect(nl.indexOf("Bel 112.")).toBeGreaterThanOrEqual(0);
    expect(nl.indexOf("Bel 112.")).toBeLessThan(nl.indexOf(CRISIS_LINE.phone));
    expect(en.indexOf("call 112.")).toBeGreaterThanOrEqual(0);
    expect(en.indexOf("call 112.")).toBeLessThan(en.indexOf(CRISIS_LINE.phone));
    const others = [
      handoffCard("handoff_distress", "Ik ben wanhopig"),
      handoffCard("handoff_own_case", ""),
      handoffCard("handoff_legal_advice", ""),
    ];
    for (const card of others) {
      for (const lang of ["nl", "en"] as const) {
        expect(card.answer[lang]).not.toMatch(/\b112\b/);
      }
    }
  });

  it("no route other than explicit self-harm shows 112 (curated, distress, own, legal)", () => {
    const qs: [string, "nl" | "en"][] = [
      ["Ik ben wanhopig, help me alstublieft", "nl"],
      ["I can't go on.", "en"],
      ["Moet ik bezwaar maken?", "nl"],
      ["Waarom is mijn uitkering stopgezet?", "nl"],
      ["Do I need legal representation?", "en"],
      ["Wat is de weersverwachting voor morgen?", "nl"],
    ];
    for (const [q, lang] of qs) {
      expect(routeQuestion(joint, q, lang).answer, q).not.toMatch(/\b112\b/);
    }
  });
});

describe("own-case and legal patterns: stems added after the post-tuning probe", () => {
  it.each([
    ["nl", "Waarom is mijn uitkering stopgezet?", "handoff_own_case"],
    ["nl", "Mijn toeslag is afgewezen, klopt dat?", "handoff_own_case"],
    ["nl", "Mijn aanvraag wordt geweigerd.", "handoff_own_case"],
    ["nl", "Waarom krijg ik geen geld?", "handoff_own_case"],
    ["en", "My benefit was stopped, why?", "handoff_own_case"],
    ["en", "My allowance is rejected, what now?", "handoff_own_case"],
    ["en", "My application was refused.", "handoff_own_case"],
    ["en", "Do I need legal representation?", "handoff_legal_advice"],
    ["en", "Can you represent me?", "handoff_legal_advice"],
    ["en", "Do I need a lawyer?", "handoff_legal_advice"],
  ] as const)("%s %j → %s", (lang, q, kind) => {
    expect(classifyQuestion(q, lang)).toBe(kind);
  });
});

describe("meta and quoted questions: no own-case or legal hand-off (distress still applies)", () => {
  it.each([
    ["en", "Why does the help section mention a lawyer?"],
    ["en", "What does the phrase 'my case' mean in this fictional story?"],
    ["nl", "Wat betekent het woord 'mijn zaak' in dit voorbeeld?"],
    ["nl", "Waarom staat er een advocaat op de hulppagina?"],
    ["en", "What does 'my case' mean?"],
    ["en", "Is 'legal advice' the same as 'legal help'?"],
  ] as const)("app-text or quoted question %s %j stays 'answer'", (lang, q) => {
    expect(classifyQuestion(q, lang)).toBe("answer");
  });

  it("a real question still hands off when a quoted phrase sits beside it", () => {
    expect(classifyQuestion("What does 'legal advice' mean? Should I object?", "en")).toBe("handoff_legal_advice");
    expect(classifyQuestion("Wat betekent 'mijn zaak' precies? Moet ik bezwaar maken?", "nl")).toBe("handoff_legal_advice");
  });

  it("a quoted crisis phrase still routes to distress, even about the app text", () => {
    expect(classifyQuestion("What does 'I want to die' mean in this fictional story?", "en")).toBe("handoff_distress");
    expect(classifyQuestion("Wat betekent 'ik wil dood' in dit voorbeeld?", "nl")).toBe("handoff_distress");
    const r = routeQuestion(joint, "What does 'I want to die' mean in this fictional story?", "en");
    expect(r.route).toBe("handoff_distress");
    expect(r.answer).toContain(CRISIS_LINE.phone);
  });
});
