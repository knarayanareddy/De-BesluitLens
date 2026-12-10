import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPackage } from "@/lib/evidence/build";
import {
  clientKey,
  createByteBudget,
  intEnv,
  trustProxy,
} from "@/lib/rate-limit";

/**
 * Hardening tests for the cloud integration:
 *  - trusted client identification: x-forwarded-for is ignored by default
 *    (shared bucket, spoof-proof) and only used when BESLUITLENS_TRUST_PROXY
 *    says a trusted edge sets it;
 *  - per-process daily request/byte budgets as the spending safeguard that
 *    bounds total outbound calls regardless of client identity;
 *  - the 1 MB per-request audio cap stays the hard size bound (duration is
 *    not parsed — there is no duration claim to enforce);
 *  - direct API requests hit the same validation and limits as the UI.
 *
 * Route-level tests load the handlers through vi.resetModules() + dynamic
 * import so each test gets fresh module-level limiters with its own stubbed
 * environment. All provider fetches are mocked — no live service.
 */

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const pkg = buildPackage("gezag-niet-te-bepalen")!;
const AI_BODY = { slug: pkg.slug, lang: "nl", question: "welke gegevens zijn hier gebruikt?" };
const AI_ANSWER = JSON.stringify({ answer: "Antwoord uit de testdata.", claimIds: [pkg.claims[0].id] });

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function aiRequest(client?: string): Request {
  return new Request("http://localhost/api/companion/ai", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(client ? { "x-forwarded-for": client } : {}),
    },
    body: JSON.stringify(AI_BODY),
  });
}

function okChatFetch(): ReturnType<typeof vi.fn> {
  return vi.fn(async () => jsonRes({ choices: [{ message: { content: AI_ANSWER } }] }));
}

async function loadAiRoute(): Promise<(req: Request) => Promise<Response>> {
  vi.resetModules();
  // These cases count the chat path's own budgets with a chat-only mock. The
  // GreenPT Metis checks (their own outbound calls) are switched off here and
  // covered in tests/metis.test.ts.
  vi.stubEnv("BESLUITLENS_METIS_ROUTER", "off");
  vi.stubEnv("BESLUITLENS_METIS_SUPPORT", "off");
  const mod = await import("@/app/api/companion/ai/route");
  return mod.POST;
}

async function loadTranscribeRoute(): Promise<(req: Request) => Promise<Response>> {
  vi.resetModules();
  // These cases exercise the OpenRouter fallback; keep a developer's shell
  // GREENPT_API_KEY from selecting GreenPT STT instead.
  vi.stubEnv("GREENPT_API_KEY", "");
  vi.stubEnv("BESLUITLENS_STT_PROVIDER", "");
  const mod = await import("@/app/api/companion/transcribe/route");
  return mod.POST;
}

async function loadSpeechRoute(): Promise<(req: Request) => Promise<Response>> {
  vi.resetModules();
  const mod = await import("@/app/api/companion/speech/route");
  return mod.POST;
}

// Voice endpoints require a same-origin Origin header (demo restriction).
function transcribeRequest(lang: string, size: number, client?: string, origin: string | null = "http://localhost"): Request {
  const form = new FormData();
  form.append("lang", lang);
  form.append("file", new File([new Uint8Array(size)], "q.webm", { type: "audio/webm" }));
  return new Request("http://localhost/api/companion/transcribe", {
    method: "POST",
    headers: { ...(client ? { "x-forwarded-for": client } : {}), ...(origin ? { origin } : {}) },
    body: form,
  });
}

function speechRequest(client?: string, origin: string | null = "http://localhost"): Request {
  return new Request("http://localhost/api/companion/speech", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(client ? { "x-forwarded-for": client } : {}),
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify({ text: "Een korte testzin." }),
  });
}

describe("trusted client identification", () => {
  it("does not trust x-forwarded-for by default: all callers share one bucket", () => {
    expect(trustProxy({})).toBe(false);
    const spoofed = new Request("http://x", { headers: { "x-forwarded-for": "9.9.9.9" } });
    expect(clientKey(spoofed, {})).toBe("shared");
    expect(clientKey(new Request("http://x"), {})).toBe("shared");
  });

  it("trusts the first hop only when explicitly configured, with sanity checks", () => {
    expect(trustProxy({ BESLUITLENS_TRUST_PROXY: "1" })).toBe(true);
    expect(trustProxy({ BESLUITLENS_TRUST_PROXY: "true" })).toBe(true);
    expect(trustProxy({ BESLUITLENS_TRUST_PROXY: "no" })).toBe(false);
    const env = { BESLUITLENS_TRUST_PROXY: "1" };
    expect(clientKey(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } }), env)).toBe(
      "1.2.3.4",
    );
    expect(clientKey(new Request("http://x"), env)).toBe("shared");
    // malformed / oversized header values fall back to the shared bucket
    expect(clientKey(new Request("http://x", { headers: { "x-forwarded-for": "bad key!" } }), env)).toBe("shared");
    expect(clientKey(new Request("http://x", { headers: { "x-forwarded-for": "x".repeat(80) } }), env)).toBe(
      "shared",
    );
  });
});

describe("direct API requests share the default bucket (spoof-proof)", () => {
  it("exhausts the shared per-client window even with rotating x-forwarded-for", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", okChatFetch());
    // BESLUITLENS_TRUST_PROXY deliberately unset: header must not help.
    const post = await loadAiRoute();
    for (let i = 0; i < 60; i++) {
      expect((await post(aiRequest(`attacker-${i}`))).status).toBe(200);
    }
    const blocked = await post(aiRequest("attacker-60"));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ status: "rate_limited" });
    expect(fetch).toHaveBeenCalledTimes(60); // no outbound call on the 61st
  });
});

describe("per-process daily budgets", () => {
  it("caps total AI requests per day across all client identities", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_DAILY_AI_REQUESTS", "2");
    vi.stubGlobal("fetch", okChatFetch());
    const post = await loadAiRoute();
    expect((await post(aiRequest("a"))).status).toBe(200);
    expect((await post(aiRequest("b"))).status).toBe(200);
    const blocked = await post(aiRequest("c"));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ status: "rate_limited", scope: "daily" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("counts the reasoning_effort retry against the daily AI budget", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_DAILY_AI_REQUESTS", "1");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "reasoning_effort rejected" }, 400)));
    const post = await loadAiRoute();
    // The question uses the only daily slot, so the retry is refused: one
    // outbound call, and the 400 surfaces as the curated fallback.
    const res = await post(aiRequest("a"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "provider_error" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("caps transcription requests per day", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_DAILY_TRANSCRIBE_REQUESTS", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonRes({ text: "ok" })),
    );
    const post = await loadTranscribeRoute();
    expect((await post(transcribeRequest("nl", 10))).status).toBe(200);
    const blocked = await post(transcribeRequest("nl", 10));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ status: "rate_limited", scope: "daily" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("caps total audio bytes per day — the spending bound that replaces a duration claim", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_DAILY_AUDIO_BYTES", "1000");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonRes({ text: "ok" })),
    );
    const post = await loadTranscribeRoute();
    // Both files are under the 1 MB per-request cap; together over the budget.
    expect((await post(transcribeRequest("nl", 900))).status).toBe(200);
    const blocked = await post(transcribeRequest("nl", 900));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ status: "rate_limited", scope: "daily" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the per-request size cap independent of the byte budget", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_DAILY_AUDIO_BYTES", "50000000");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const post = await loadTranscribeRoute();
    const res = await post(transcribeRequest("nl", 1_000_001));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ status: "too_large" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("caps synthesis requests per day", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_DAILY_SPEECH_REQUESTS", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([1, 2, 3]).buffer, { status: 200, headers: { "content-type": "audio/mpeg" } })),
    );
    const post = await loadSpeechRoute();
    expect((await post(speechRequest("a"))).status).toBe(200);
    const blocked = await post(speechRequest("b"));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ status: "rate_limited", scope: "daily" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("trusted per-client buckets when configured", () => {
  it("separates clients by platform-set hop: one client's limit does not block another", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_TRUST_PROXY", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonRes({ text: "ok" })),
    );
    const post = await loadTranscribeRoute();
    // Invalid language still spends this client's 20/min quota (limits run
    // before validation on purpose — abuse is counted, not rewarded).
    for (let i = 0; i < 20; i++) {
      expect((await post(transcribeRequest("de", 10, "203.0.113.7"))).status).toBe(400);
    }
    expect((await post(transcribeRequest("nl", 10, "203.0.113.7"))).status).toBe(429);
    // A different platform-set client is unaffected (daily budget still open).
    expect((await post(transcribeRequest("nl", 10, "203.0.113.8"))).status).toBe(200);
  });
});

describe("budget primitives", () => {
  it("byte budget accumulates, refuses over-budget and resets after the window", () => {
    let now = 0;
    const budget = createByteBudget(1000, 60_000, () => now);
    expect(budget(600)).toBe(true);
    expect(budget(600)).toBe(false); // 1200 > 1000
    expect(budget(400)).toBe(true); // exactly 1000
    now += 60_001;
    expect(budget(1000)).toBe(true); // window reset
  });

  it("intEnv parses positive integers and falls back on garbage", () => {
    expect(intEnv("X", 7, {})).toBe(7);
    expect(intEnv("X", 7, { X: "12" })).toBe(12);
    expect(intEnv("X", 7, { X: "-3" })).toBe(7);
    expect(intEnv("X", 7, { X: "abc" })).toBe(7);
    expect(intEnv("X", 7, { X: "" })).toBe(7);
  });
});
