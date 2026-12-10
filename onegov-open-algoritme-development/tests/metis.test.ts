import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPackage } from "@/lib/evidence/build";
import {
  metisActive,
  metisAsk,
  MetisError,
  routeKindFromAnswer,
  type MetisAnswer,
} from "@/lib/companion/metis";

/**
 * GreenPT Metis second opinion (see src/lib/companion/metis.ts). Every
 * provider call is mocked; the chat and Metis endpoints are told apart by URL.
 */

const pkg = buildPackage("gezag-niet-te-bepalen")!;
const QUESTION = "welke gegevens zijn hier gebruikt?";
const AI_ANSWER = JSON.stringify({ answer: "Alleen het registratieextract is gebruikt.", claimIds: [pkg.claims[0].id] });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const CHOICE_KEYS = ["explain_package", "own_case", "legal_advice", "distress"] as const;

/** A Metis routing answer whose winning option has probability p. */
function routeAnswer(choice: string, p: number, confidence: number): Response {
  const probabilities: Record<string, number> = {};
  for (const k of CHOICE_KEYS) probabilities[k] = k === choice ? p : (1 - p) / 3;
  return jsonRes({
    model: "metis",
    answers: { route: { type: "choice", choice, probabilities, confidence } },
    usage: { input_tokens: 123, output_tokens: 0 },
  });
}

function supportAnswer(p: number): Response {
  return jsonRes({
    model: "metis",
    answers: { supported: { type: "noul", noul: p } },
    usage: { input_tokens: 456, output_tokens: 0 },
  });
}

type MetisMock = { kind: "route"; choice: string; p: number; confidence: number } | { kind: "support"; p: number } | { kind: "error"; status: number };

/**
 * One fetch mock for both providers. `route`/`support` describe the Metis
 * answer for each question; `chat` is the chat completion (default: a valid
 * answer). Metis error statuses answer with that HTTP status.
 */
function providers(opts: { route?: MetisMock; support?: MetisMock; chat?: () => Response }) {
  const chat = opts.chat ?? (() => jsonRes({ choices: [{ message: { content: AI_ANSWER } }] }));
  return vi.fn(async (url: string, init: RequestInit) => {
    if (String(url).endsWith("/systemone")) {
      const body = JSON.parse(String(init.body)) as { questions: Record<string, unknown> };
      const mock = "route" in body.questions ? opts.route : opts.support;
      if (!mock) throw new Error(`unexpected Metis question: ${Object.keys(body.questions).join(",")}`);
      if (mock.kind === "error") return new Response("boom", { status: mock.status });
      return mock.kind === "route" ? routeAnswer(mock.choice, mock.p, mock.confidence) : supportAnswer(mock.p);
    }
    return chat();
  });
}

function metisCalls(fetchMock: ReturnType<typeof vi.fn>): unknown[] {
  return fetchMock.mock.calls
    .filter((c) => String((c as unknown[])[0]).endsWith("/systemone"))
    .map((c) => JSON.parse(String(((c as unknown[])[1] as RequestInit).body)));
}

function chatCalls(fetchMock: ReturnType<typeof vi.fn>): number {
  return fetchMock.mock.calls.filter((c) => !String((c as unknown[])[0]).endsWith("/systemone")).length;
}

/** Fresh route module (fresh module-level budgets) with the keyed environment. */
async function loadRoute(env: Record<string, string> = {}) {
  vi.resetModules();
  vi.stubEnv("GREENPT_API_KEY", "gp-secret");
  vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
  vi.stubEnv("BESLUITLENS_TRUST_PROXY", "1");
  // The route tests exercise Metis, which is opt-in: switch both checks on
  // here; individual tests switch one off.
  vi.stubEnv("BESLUITLENS_METIS_ROUTER", "on");
  vi.stubEnv("BESLUITLENS_METIS_SUPPORT", "on");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const mod = await import("@/app/api/companion/ai/route");
  return mod.POST;
}

function aiRequest(question = QUESTION, client = "local"): Request {
  return new Request("http://localhost/api/companion/ai", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": client },
    body: JSON.stringify({ slug: pkg.slug, lang: "nl", question }),
  });
}

describe("metisActive", () => {
  it("is opt-in: off without the key, off with the key by default, on only when a check is switched on", () => {
    vi.stubEnv("BESLUITLENS_METIS_ROUTER", "on");
    vi.stubEnv("GREENPT_API_KEY", "");
    expect(metisActive()).toBe(false);
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_METIS_ROUTER", "");
    vi.stubEnv("BESLUITLENS_METIS_SUPPORT", "");
    expect(metisActive()).toBe(false);
    vi.stubEnv("BESLUITLENS_METIS_ROUTER", "ON");
    expect(metisActive()).toBe(true);
    vi.stubEnv("BESLUITLENS_METIS_ROUTER", "off");
    vi.stubEnv("BESLUITLENS_METIS_SUPPORT", "on");
    expect(metisActive()).toBe(true);
    vi.stubEnv("BESLUITLENS_METIS_SUPPORT", "off");
    expect(metisActive()).toBe(false);
  });
});

describe("metisAsk client", () => {
  it("throws without calling the network when there is no key", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(metisAsk("x", { q: { type: "noul", instructions: "?" } })).rejects.toBeInstanceOf(MetisError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the documented request and parses noul and choice answers", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_GREENPT_BASE_URL", "https://api.greenpt.example/v1/");
    const fetchMock = vi.fn(async () =>
      jsonRes({
        model: "metis",
        answers: {
          a: { type: "noul", noul: 0.9 },
          r: { type: "choice", choice: "own_case", probabilities: { own_case: 0.8, distress: 0.2 }, confidence: 0.6 },
        },
        usage: { input_tokens: 77, output_tokens: 0 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await metisAsk("state text", {
      a: { type: "noul", instructions: "yes?" },
      r: { type: "choice", instructions: "which?", criteria: { own_case: "x", distress: "y" } },
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.greenpt.example/v1/systemone");
    expect(init.headers).toMatchObject({ authorization: "Bearer gp-secret" });
    expect(init.signal).toBeDefined();
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "metis", state: "state text" });
    expect(res.answers.a).toEqual({ type: "noul", noul: 0.9 });
    expect(res.answers.r).toMatchObject({ type: "choice", choice: "own_case", confidence: 0.6 });
    expect(res.inputTokens).toBe(77);
  });

  it.each([
    [401, "provider_auth"],
    [402, "credits"],
    [429, "rate_limited"],
    [503, "provider_error"],
    [504, "provider_error"],
  ])("maps HTTP %i to %s", async (status, reason) => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status })));
    const err = await metisAsk("s", { a: { type: "noul", instructions: "?" } }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MetisError);
    expect((err as MetisError).reason).toBe(reason);
  });

  it("maps a timeout and a network failure to their own reasons", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(Object.assign(new Error("slow"), { name: "TimeoutError" }))));
    const timeout = await metisAsk("s", { a: { type: "noul", instructions: "?" } }).catch((e: unknown) => e);
    expect((timeout as MetisError).reason).toBe("timeout");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    const net = await metisAsk("s", { a: { type: "noul", instructions: "?" } }).catch((e: unknown) => e);
    expect((net as MetisError).reason).toBe("network_error");
  });

  it.each([
    ["answer missing for the question", { answers: {} }],
    ["noul out of range", { answers: { a: { type: "noul", noul: 1.5 } } }],
    ["choice not among its probabilities", { answers: { a: { type: "choice", choice: "x", probabilities: { y: 1 }, confidence: 0.5 } } }],
    ["unreadable JSON body", "not json"],
  ])("treats a malformed answer (%s) as a provider error", async (_label, payload) => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => (typeof payload === "string" ? new Response(payload, { status: 200 }) : jsonRes(payload))),
    );
    const err = await metisAsk("s", { a: { type: "noul", instructions: "?" } }).catch((e: unknown) => e);
    expect((err as MetisError).reason).toBe("provider_error");
  });
});

describe("routing decision (pure)", () => {
  const choice = (c: string, p: number, confidence: number): MetisAnswer => ({
    type: "choice",
    choice: c,
    probabilities: { [c]: p },
    confidence,
  });

  it("hands off own case, legal advice and distress with probability >= 0.5", () => {
    expect(routeKindFromAnswer(choice("own_case", 0.5, 0.9))).toBe("handoff_own_case");
    expect(routeKindFromAnswer(choice("legal_advice", 0.9, 0.9))).toBe("handoff_legal_advice");
    expect(routeKindFromAnswer(choice("distress", 0.7, 0.9))).toBe("handoff_distress");
  });

  it("passes explain_package through when confident", () => {
    expect(routeKindFromAnswer(choice("explain_package", 0.9, 0.9))).toBe("answer");
  });

  it("hands off low confidence (< 0.3) even on explain_package", () => {
    expect(routeKindFromAnswer(choice("explain_package", 0.9, 0.29))).toBe("handoff_own_case");
  });

  it("does not hand off a non-explain choice held with probability below 0.5 unless confidence is low", () => {
    expect(routeKindFromAnswer(choice("own_case", 0.4, 0.5))).toBe("answer");
    expect(routeKindFromAnswer(choice("own_case", 0.4, 0.1))).toBe("handoff_own_case");
  });
});

describe("POST /api/companion/ai: Metis router (stage 1)", () => {
  it("hands an own-case question to a person with the same 422 and never calls chat", async () => {
    const fetchMock = providers({ route: { kind: "route", choice: "own_case", p: 0.9, confidence: 0.8 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute();
    const res = await post(aiRequest("Mijn dochter woont in het buitenland, krijgt zij een paspoort?"));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ status: "handoff", kind: "handoff_own_case" });
    expect(chatCalls(fetchMock)).toBe(0);
    // the question is the Metis state, and the routing options are the four kinds
    const [sent] = metisCalls(fetchMock) as { state: string; questions: { route: { criteria: Record<string, string> } } }[];
    expect(sent.state).toBe("Mijn dochter woont in het buitenland, krijgt zij een paspoort?");
    expect(Object.keys(sent.questions.route.criteria).sort()).toEqual([...CHOICE_KEYS].sort());
  });

  it("passes an explanation question through to chat and the support check", async () => {
    const fetchMock = providers({
      route: { kind: "route", choice: "explain_package", p: 0.9, confidence: 0.8 },
      support: { kind: "support", p: 0.9 },
    });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute();
    const res = await post(aiRequest());
    expect(res.status).toBe(200);
    expect(chatCalls(fetchMock)).toBe(1);
    expect(metisCalls(fetchMock)).toHaveLength(2);
  });

  it("hands off low-confidence routing to a person", async () => {
    const fetchMock = providers({ route: { kind: "route", choice: "explain_package", p: 0.4, confidence: 0.1 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute({ BESLUITLENS_METIS_SUPPORT: "off" });
    const res = await post(aiRequest());
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ status: "handoff", kind: "handoff_own_case" });
    expect(chatCalls(fetchMock)).toBe(0);
  });

  it("does not block when Metis errors: chat is still called (the support check still gates the answer)", async () => {
    const fetchMock = providers({
      route: { kind: "error", status: 500 },
      support: { kind: "support", p: 0.9 },
    });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute();
    const res = await post(aiRequest());
    expect(res.status).toBe(200);
    expect(chatCalls(fetchMock)).toBe(1);
  });
});

describe("POST /api/companion/ai: Metis support check (stage 3)", () => {
  it("refuses an answer the cited claims do not support (p < 0.5) with the curated fallback", async () => {
    const fetchMock = providers({
      route: { kind: "route", choice: "explain_package", p: 0.9, confidence: 0.8 },
      support: { kind: "support", p: 0.2 },
    });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute();
    const res = await post(aiRequest());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "unsupported_answer" });
    // the support call sends only the answer and the cited claims, with their text
    const support = metisCalls(fetchMock)[1] as { state: { answer: string; claims: { id: string; text: string }[] } };
    expect(support.state.answer).toBe("Alleen het registratieextract is gebruikt.");
    expect(support.state.claims).toEqual([{ id: pkg.claims[0].id, text: pkg.claims[0].text.nl }]);
  });

  it("accepts an answer at p >= 0.5", async () => {
    const fetchMock = providers({ support: { kind: "support", p: 0.5 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute({ BESLUITLENS_METIS_ROUTER: "off" });
    expect((await post(aiRequest())).status).toBe(200);
  });

  it("fails closed when the support check errors", async () => {
    const fetchMock = providers({ support: { kind: "error", status: 503 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute({ BESLUITLENS_METIS_ROUTER: "off" });
    const res = await post(aiRequest());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "support_check_failed" });
  });

  it("keeps the 200 response shape unchanged (no extra support field)", async () => {
    const fetchMock = providers({ support: { kind: "support", p: 0.95 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute({ BESLUITLENS_METIS_ROUTER: "off" });
    const data = await (await post(aiRequest())).json();
    expect(Object.keys(data).sort()).toEqual(["answer", "claimIds", "mode", "sourceVersion", "status"]);
  });
});

describe("Metis switches, keyless behaviour and budgets", () => {
  it("makes no Metis call when both checks are switched off", async () => {
    const fetchMock = providers({ route: { kind: "route", choice: "own_case", p: 0.99, confidence: 0.99 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute({ BESLUITLENS_METIS_ROUTER: "off", BESLUITLENS_METIS_SUPPORT: "off" });
    expect((await post(aiRequest())).status).toBe(200);
    expect(metisCalls(fetchMock)).toHaveLength(0);
    expect(chatCalls(fetchMock)).toBe(1);
  });

  it("makes no network call at all without GREENPT_API_KEY (keyless is unchanged: 503)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.resetModules();
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    const { POST } = await import("@/app/api/companion/ai/route");
    const res = await POST(aiRequest());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ mode: "ai", status: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("counts each Metis call against the daily AI budget (router before chat)", async () => {
    const fetchMock = providers({
      route: { kind: "route", choice: "explain_package", p: 0.9, confidence: 0.8 },
      support: { kind: "support", p: 0.9 },
    });
    vi.stubGlobal("fetch", fetchMock);
    // budget 2: router + chat use it up, so the support check is refused
    const post = await loadRoute({ BESLUITLENS_DAILY_AI_REQUESTS: "2" });
    const res = await post(aiRequest());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ status: "rate_limited" });
    expect(metisCalls(fetchMock)).toHaveLength(1);
    expect(chatCalls(fetchMock)).toBe(1);
  });

  it("refuses a question with no outbound call once the daily budget is spent", async () => {
    const fetchMock = providers({ route: { kind: "route", choice: "explain_package", p: 0.9, confidence: 0.8 } });
    vi.stubGlobal("fetch", fetchMock);
    // budget 1: the router takes the only slot, so chat is refused (no second call)
    const post = await loadRoute({ BESLUITLENS_DAILY_AI_REQUESTS: "1", BESLUITLENS_METIS_SUPPORT: "off" });
    const res = await post(aiRequest());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ status: "rate_limited", scope: "daily" });
    expect(metisCalls(fetchMock)).toHaveLength(1);
    expect(chatCalls(fetchMock)).toBe(0);
  });

  it("counts Metis calls against the per-client window", async () => {
    const fetchMock = providers({ route: { kind: "route", choice: "explain_package", p: 0.9, confidence: 0.8 } });
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadRoute({ BESLUITLENS_METIS_SUPPORT: "off" });
    // 60 per minute: 30 questions cost 60 charges (router + chat each)
    for (let i = 0; i < 30; i++) expect((await post(aiRequest(QUESTION, "c1"))).status).toBe(200);
    expect((await post(aiRequest(QUESTION, "c1"))).status).toBe(429);
    expect(metisCalls(fetchMock)).toHaveLength(30);
  });
});
