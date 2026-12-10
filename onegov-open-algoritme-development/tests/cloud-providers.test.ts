import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as aiPOST } from "@/app/api/companion/ai/route";
import { POST as speechPOST } from "@/app/api/companion/speech/route";
import { POST as transcribePOST } from "@/app/api/companion/transcribe/route";
import {
  chatProvider,
  classifyProviderStatus,
  CloudError,
  greenptChat,
  greenptConfig,
  greenptSttConfig,
  greenptTranscribe,
  MAX_AUDIO_BYTES,
  MAX_TTS_CHARS,
  openrouterTranscribe,
  providerErrorResponse,
  sttConfig,
  sttProvider,
  ttsConfig,
  ttsSynthesize,
} from "@/lib/companion/cloud";
import { buildPackage } from "@/lib/evidence/build";
import { createRateLimiter } from "@/lib/rate-limit";

/**
 * Mocked-provider tests for the optional cloud conversational loop. Nothing
 * here touches a live service: every outbound fetch is stubbed. The live
 * NL/EN smoke test is scripts/smoke-cloud.mjs and only runs with keys set.
 */

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// These tests exercise per-client limits, which only key off x-forwarded-for
// when a trusted edge is configured (see rate-limit.ts). Spoof-resistance of
// the default shared bucket is covered in tests/cloud-hardening.test.ts.
beforeEach(() => {
  vi.stubEnv("BESLUITLENS_TRUST_PROXY", "1");
  // Keep a developer's shell keys from changing STT provider selection.
  vi.stubEnv("GREENPT_API_KEY", "");
  vi.stubEnv("BESLUITLENS_STT_PROVIDER", "");
});

const pkg = buildPackage("gezag-niet-te-bepalen")!;

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function aiRequest(body: unknown, client = "local"): Request {
  return new Request("http://localhost/api/companion/ai", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": client },
    body: JSON.stringify(body),
  });
}

// The voice endpoints demo-restrict access to same-origin browser requests:
// every helper therefore sends a matching Origin (browsers do this on POST).
function speechRequest(body: unknown, client = "local", origin: string | null = "http://localhost"): Request {
  return new Request("http://localhost/api/companion/speech", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": client,
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify(body),
  });
}

function transcribeRequest(
  lang: unknown,
  file: File | null,
  client = "local",
  origin: string | null = "http://localhost",
): Request {
  const form = new FormData();
  if (lang !== undefined) form.append("lang", String(lang));
  if (file) form.append("file", file);
  return new Request("http://localhost/api/companion/transcribe", {
    method: "POST",
    headers: { "x-forwarded-for": client, ...(origin ? { origin } : {}) },
    body: form,
  });
}

describe("rate limiter", () => {
  it("allows up to the limit inside the window and blocks the next call", () => {
    let now = 1_000;
    const limit = createRateLimiter(3, 60_000, () => now);
    expect(limit("a")).toBe(true);
    expect(limit("a")).toBe(true);
    expect(limit("a")).toBe(true);
    expect(limit("a")).toBe(false);
    expect(limit("b")).toBe(true); // independent keys
    now += 60_001;
    expect(limit("a")).toBe(true); // window expired
  });
});

describe("provider configuration", () => {
  it("is disabled without keys (the default) with documented model defaults", () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const gp = greenptConfig();
    expect(gp.enabled).toBe(false);
    expect(gp.chatModel).toBe("glm-5.3");
    expect(gp.baseUrl).toBe("https://api.greenpt.ai/v1");
    const stt = sttConfig();
    expect(stt.enabled).toBe(false);
    expect(stt.model).toBe("fish-audio/transcribe-2-pro:free");
    expect(stt.baseUrl).toBe("https://openrouter.ai/api/v1");
    const tts = ttsConfig();
    expect(tts.enabled).toBe(false);
    expect(tts.model).toBe("fish-audio/s3-pro:free");
    expect(tts.voice).toBeNull();
    expect(tts.baseUrl).toBe("https://openrouter.ai/api/v1");
  });

  it("honours overrides and strips trailing slashes", () => {
    vi.stubEnv("GREENPT_API_KEY", "k");
    vi.stubEnv("BESLUITLENS_AI_MODEL", "deepseek-v4.1-flash");
    vi.stubEnv("BESLUITLENS_GREENPT_BASE_URL", "https://eu.example/v1/");
    vi.stubEnv("OPENROUTER_API_KEY", "ok");
    vi.stubEnv("BESLUITLENS_STT_MODEL", "fish-audio/transcribe-2-pro:free");
    vi.stubEnv("BESLUITLENS_STT_BASE_URL", "https://or.example/v1/");
    vi.stubEnv("BESLUITLENS_TTS_VOICE", "voice-1");
    vi.stubEnv("BESLUITLENS_TTS_BASE_URL", "https://or.example/v1/");
    expect(greenptConfig()).toMatchObject({
      enabled: true,
      chatModel: "deepseek-v4.1-flash",
      baseUrl: "https://eu.example/v1",
    });
    expect(sttConfig()).toMatchObject({
      enabled: true,
      model: "fish-audio/transcribe-2-pro:free",
      baseUrl: "https://or.example/v1",
    });
    expect(ttsConfig()).toMatchObject({
      enabled: true,
      voice: "voice-1",
      baseUrl: "https://or.example/v1",
    });
  });

  it("reads BESLUITLENS_AI_REASONING_EFFORT: default low, omit drops the field, invalid falls back", () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-key");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "");
    expect(greenptConfig().reasoningEffort).toBe("low"); // unset/empty → default
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", " High ");
    expect(greenptConfig().reasoningEffort).toBe("high");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "omit");
    expect(greenptConfig().reasoningEffort).toBeNull();
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "maximum");
    expect(greenptConfig().reasoningEffort).toBe("low"); // unknown → default, no throw
  });

  it("uses the free transcription model exactly as configured — never a silent paid swap", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "ok");
    vi.stubEnv("BESLUITLENS_STT_MODEL", "");
    expect(sttConfig().model).toBe("fish-audio/transcribe-2-pro:free"); // empty → free default
    vi.stubEnv("BESLUITLENS_STT_MODEL", "  ");
    expect(sttConfig().model).toBe("fish-audio/transcribe-2-pro:free"); // blank → free default
    vi.stubEnv("BESLUITLENS_STT_MODEL", "fish-audio/transcribe-2-pro");
    expect(sttConfig().model).toBe("fish-audio/transcribe-2-pro"); // explicit override is respected as-is
  });

  it("selects chat provider: GreenPT > legacy endpoint > none", () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    expect(chatProvider()).toBeNull();
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "https://legacy.example/ask");
    expect(chatProvider()).toMatchObject({ kind: "endpoint", endpoint: "https://legacy.example/ask" });
    vi.stubEnv("GREENPT_API_KEY", "gp-key");
    expect(chatProvider()).toMatchObject({ kind: "greenpt" });
  });

  it("classifies provider statuses onto the shared reason map", () => {
    expect(classifyProviderStatus(401)).toBe("provider_auth");
    expect(classifyProviderStatus(403)).toBe("provider_auth");
    expect(classifyProviderStatus(402)).toBe("credits");
    expect(classifyProviderStatus(429)).toBe("rate_limited");
    expect(classifyProviderStatus(500)).toBe("provider_error");
    expect(classifyProviderStatus(503)).toBe("provider_error");
  });

  it("maps errors to the route status contract", async () => {
    expect((await providerErrorResponse(new CloudError("credits"))).status).toBe(502);
    expect(await (await providerErrorResponse(new CloudError("credits"))).json()).toEqual({
      status: "fallback",
      reason: "credits",
    });
    expect((await providerErrorResponse(new CloudError("rate_limited"))).status).toBe(429);
    expect((await providerErrorResponse(new Error("boom"))).status).toBe(502);
  });
});

describe("GreenPT chat adapter", () => {
  const cfg = () => greenptConfig(); // with GREENPT_API_KEY stubbed per test

  it("posts the documented chat-completions request and parses the answer", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const fetchMock = vi.fn(async () =>
      jsonRes({
        choices: [{ message: { content: '```json\n{"answer":"Antwoord.","claimIds":["c1"]}\n```' } }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await greenptChat(cfg(), { system: "sys", user: "usr" });
    expect(out).toEqual({ answer: "Antwoord.", claimIds: ["c1"] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.greenpt.ai/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer gp-secret");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("glm-5.3");
    expect(body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "usr" },
    ]);
    expect(body.max_tokens).toBe(1500);
    expect(body.temperature).toBe(0.3);
    expect(init.signal).toBeDefined();
  });

  it("maps auth, rate-limit, provider and timeout failures", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "nope" }, 401)));
    await expect(greenptChat(cfg(), { system: "s", user: "u" })).rejects.toMatchObject({
      reason: "provider_auth",
    });
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "slow down" }, 429)));
    await expect(greenptChat(cfg(), { system: "s", user: "u" })).rejects.toMatchObject({
      reason: "rate_limited",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const e = new Error("t");
        e.name = "TimeoutError";
        throw e;
      }),
    );
    await expect(greenptChat(cfg(), { system: "s", user: "u" })).rejects.toMatchObject({
      reason: "timeout",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network down");
      }),
    );
    await expect(greenptChat(cfg(), { system: "s", user: "u" })).rejects.toMatchObject({
      reason: "network_error",
    });
  });

  it("rejects non-JSON model output as provider_error (→ curated fallback)", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ choices: [{ message: { content: "not json" } }] })));
    await expect(greenptChat(cfg(), { system: "s", user: "u" })).rejects.toMatchObject({
      reason: "provider_error",
    });
  });

  const answerBody = { choices: [{ message: { content: '{"answer":"Ja.","claimIds":["c1"]}' } }] };

  it("sends reasoning_effort low and model glm-5.3 by default", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const fetchMock = vi.fn(async () => jsonRes(answerBody));
    vi.stubGlobal("fetch", fetchMock);
    await greenptChat(cfg(), { system: "s", user: "u" });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.model).toBe("glm-5.3");
    expect(body.reasoning_effort).toBe("low");
  });

  it("sends a configured effort as-is", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "none");
    const fetchMock = vi.fn(async () => jsonRes(answerBody));
    vi.stubGlobal("fetch", fetchMock);
    await greenptChat(cfg(), { system: "s", user: "u" });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.reasoning_effort).toBe("none");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("omits reasoning_effort entirely when set to omit", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "omit");
    const fetchMock = vi.fn(async () => jsonRes(answerBody));
    vi.stubGlobal("fetch", fetchMock);
    await greenptChat(cfg(), { system: "s", user: "u" });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect("reasoning_effort" in body).toBe(false);
  });

  it("retries exactly once without reasoning_effort after a 400 and returns the parsed answer", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "minimal");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonRes({ error: "reasoning_effort not supported" }, 400))
      .mockResolvedValueOnce(jsonRes(answerBody));
    vi.stubGlobal("fetch", fetchMock);
    const out = await greenptChat(cfg(), { system: "s", user: "u" });
    expect(out).toEqual({ answer: "Ja.", claimIds: ["c1"] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    const second = JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
    expect(first.reasoning_effort).toBe("minimal");
    expect("reasoning_effort" in second).toBe(false);
    expect(second.model).toBe("glm-5.3");
  });

  it("does not retry when the budget hook refuses, and keeps the 400 as provider_error", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const fetchMock = vi.fn(async () => jsonRes({ error: "bad" }, 400));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      greenptChat(cfg(), { system: "s", user: "u", allowRetry: () => false }),
    ).rejects.toMatchObject({ reason: "provider_error" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry a 400 when no effort was sent", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "omit");
    const fetchMock = vi.fn(async () => jsonRes({ error: "bad" }, 400));
    vi.stubGlobal("fetch", fetchMock);
    await expect(greenptChat(cfg(), { system: "s", user: "u" })).rejects.toMatchObject({
      reason: "provider_error",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("OpenRouter transcription adapter (Fish Audio Transcribe 2 Pro)", () => {
  it("posts OpenRouter-style multipart with the free model, language hint and file", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const fetchMock = vi.fn(async () => jsonRes({ text: " mag de burger bezwaar maken " }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await openrouterTranscribe(
      sttConfig(),
      bytes as Uint8Array<ArrayBuffer>,
      "question.webm",
      "nl",
    );
    expect(out).toBe("mag de burger bezwaar maken");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/audio/transcriptions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer or-secret");
    const form = init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get("model")).toBe("fish-audio/transcribe-2-pro:free");
    expect(form.get("language")).toBe("nl"); // ISO-639-1 hint guides Fish Audio
    expect(form.get("response_format")).toBe("json");
    const file = form.get("file") as File;
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("question.webm"); // extension = format hint (webm supported per docs)
    expect(init.signal).toBeDefined();
  });

  it("sends the English hint for EN questions", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const fetchMock = vi.fn(async () => jsonRes({ text: "Can the applicant object?" }));
    vi.stubGlobal("fetch", fetchMock);
    await openrouterTranscribe(sttConfig(), new Uint8Array([9]) as Uint8Array<ArrayBuffer>, "clip.mp3", "en");
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.body as FormData).get("language")).toBe("en");
    expect((init.body as FormData).get("file")).toHaveProperty("name", "clip.mp3"); // mp3 also documented
  });

  it("caps long transcripts at the question limit", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ text: "x".repeat(900) })));
    const out = await openrouterTranscribe(
      sttConfig(),
      new Uint8Array([9]) as Uint8Array<ArrayBuffer>,
      "q.webm",
      "en",
    );
    expect(out).toHaveLength(500);
  });

  it("maps provider failures (402 credits, 401 auth) without retrying another model", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const fetchMock = vi.fn(async () => jsonRes({ error: "out of credits" }, 402));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      openrouterTranscribe(sttConfig(), new Uint8Array([1]) as Uint8Array<ArrayBuffer>, "q.webm", "nl"),
    ).rejects.toMatchObject({ reason: "credits" });
    expect(fetchMock).toHaveBeenCalledTimes(1); // no second attempt with a different model

    const authMock = vi.fn(async () => jsonRes({ error: "bad key" }, 401));
    vi.stubGlobal("fetch", authMock);
    await expect(
      openrouterTranscribe(sttConfig(), new Uint8Array([1]) as Uint8Array<ArrayBuffer>, "q.webm", "nl"),
    ).rejects.toMatchObject({ reason: "provider_auth" });
    expect(authMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a non-JSON response as provider_error", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>oops</html>", { status: 200 })));
    await expect(
      openrouterTranscribe(sttConfig(), new Uint8Array([1]) as Uint8Array<ArrayBuffer>, "q.webm", "nl"),
    ).rejects.toMatchObject({ reason: "provider_error" });
  });
});

describe("GreenPT speech-to-text adapter (green-s, EU /listen)", () => {
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 7]);
  const okBody = { results: { channels: [{ alternatives: [{ transcript: " mag de burger bezwaar maken ", confidence: 0.9 }] }] } };

  it("defaults to green-s on the EU base URL, with a configurable model", () => {
    expect(greenptSttConfig({})).toMatchObject({
      enabled: false,
      model: "green-s",
      baseUrl: "https://api.greenpt.ai/v1",
    });
    expect(greenptSttConfig({ GREENPT_API_KEY: "k", BESLUITLENS_GREENPT_STT_MODEL: "green-s-pro", BESLUITLENS_GREENPT_BASE_URL: "https://eu.example/v1/" })).toMatchObject({
      enabled: true,
      model: "green-s-pro",
      baseUrl: "https://eu.example/v1",
    });
  });

  it("posts raw bytes to /listen with Token auth, language and punctuate, and parses the transcript", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const fetchMock = vi.fn(async () => jsonRes(okBody));
    vi.stubGlobal("fetch", fetchMock);
    const out = await greenptTranscribe(greenptSttConfig(), bytes, "audio/webm;codecs=opus", "nl");
    expect(out).toBe("mag de burger bezwaar maken");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.greenpt.ai/v1/listen?model=green-s&language=nl&punctuate=true");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Token gp-secret");
    expect(headers["content-type"]).toBe("audio/webm;codecs=opus");
    expect(init.method).toBe("POST");
    expect(new Uint8Array(init.body as Uint8Array)).toEqual(bytes); // raw audio bytes, not multipart
    expect(init.signal).toBeDefined();
    expect(init.cache).toBe("no-store");
  });

  it("always sends the language hint (EN for English questions — provider default is en)", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const fetchMock = vi.fn(async () => jsonRes(okBody));
    vi.stubGlobal("fetch", fetchMock);
    await greenptTranscribe(greenptSttConfig(), bytes, "audio/webm", "en");
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("language=en");
  });

  it("treats empty or malformed JSON as provider_error", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const bodies: unknown[] = [
      {},
      { results: { channels: [] } },
      { results: { channels: [{ alternatives: [] }] } },
      { results: { channels: [{ alternatives: [{ transcript: "   " }] }] } },
      { results: { channels: [{ alternatives: [{ transcript: 42 }] }] } },
    ];
    for (const body of bodies) {
      vi.stubGlobal("fetch", vi.fn(async () => jsonRes(body)));
      await expect(greenptTranscribe(greenptSttConfig(), bytes, "audio/webm", "nl")).rejects.toMatchObject({
        reason: "provider_error",
      });
    }
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>oops</html>", { status: 200 })));
    await expect(greenptTranscribe(greenptSttConfig(), bytes, "audio/webm", "nl")).rejects.toMatchObject({
      reason: "provider_error",
    });
  });

  it("maps auth, credits and rate-limit statuses onto the shared reasons, with one call", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    for (const [status, reason] of [
      [401, "provider_auth"],
      [402, "credits"],
      [429, "rate_limited"],
    ] as const) {
      const fetchMock = vi.fn(async () => jsonRes({ error: "x" }, status));
      vi.stubGlobal("fetch", fetchMock);
      await expect(greenptTranscribe(greenptSttConfig(), bytes, "audio/webm", "nl")).rejects.toMatchObject({ reason });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });
});

describe("speech-to-text provider selection", () => {
  const GP = { GREENPT_API_KEY: "gp-key" };
  const OR = { OPENROUTER_API_KEY: "or-key" };

  it("selects GreenPT when its key is set, OpenRouter only as the fallback, and none otherwise", () => {
    expect(sttProvider({})).toBeNull();
    expect(sttProvider({ ...GP })).toMatchObject({ kind: "greenpt" });
    expect(sttProvider({ ...OR })).toMatchObject({ kind: "openrouter" });
    expect(sttProvider({ ...GP, ...OR })).toMatchObject({ kind: "greenpt" });
  });

  it("honours BESLUITLENS_STT_PROVIDER overrides; a forced provider without its key is unavailable", () => {
    expect(sttProvider({ ...GP, ...OR, BESLUITLENS_STT_PROVIDER: "openrouter" })).toMatchObject({ kind: "openrouter" });
    expect(sttProvider({ ...GP, ...OR, BESLUITLENS_STT_PROVIDER: " GreenPT " })).toMatchObject({ kind: "greenpt" });
    expect(sttProvider({ ...OR, BESLUITLENS_STT_PROVIDER: "greenpt" })).toBeNull();
    expect(sttProvider({ ...GP, BESLUITLENS_STT_PROVIDER: "openrouter" })).toBeNull();
    expect(sttProvider({ ...GP, BESLUITLENS_STT_PROVIDER: "bogus" })).toMatchObject({ kind: "greenpt" }); // unknown → auto
  });

  it("keeps the OpenRouter model and base URL when it is the selected provider", () => {
    const p = sttProvider({ ...OR });
    expect(p?.kind).toBe("openrouter");
    if (p?.kind === "openrouter") {
      expect(p.cfg.model).toBe("fish-audio/transcribe-2-pro:free");
      expect(p.cfg.baseUrl).toBe("https://openrouter.ai/api/v1");
    }
  });
});

describe("OpenRouter TTS adapter", () => {
  it("posts model/input/response_format with mp3 and passes bytes through", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const audio = new Uint8Array([0x49, 0x44, 0x33, 0x04]);
    const fetchMock = vi.fn(
      async () =>
        new Response(audio.slice().buffer, {
          status: 200,
          headers: { "content-type": "audio/mpeg" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await ttsSynthesize(ttsConfig(), "Dit is het antwoord.");
    expect(new Uint8Array(out.bytes)).toEqual(audio);
    expect(out.contentType).toBe("audio/mpeg");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/audio/speech");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer or-secret");
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      model: "fish-audio/s3-pro:free",
      input: "Dit is het antwoord.",
      response_format: "mp3",
    });
    expect(body.voice).toBeUndefined(); // provider default voice
  });

  it("includes a configured voice and maps credit exhaustion", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_TTS_VOICE", "voice-42");
    const fetchMock = vi.fn(async () => new Response("x", { status: 200, headers: { "content-type": "audio/mpeg" } }));
    vi.stubGlobal("fetch", fetchMock);
    await ttsSynthesize(ttsConfig(), "tekst");
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).voice).toBe("voice-42");

    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "out of credits" }, 402)));
    await expect(ttsSynthesize(ttsConfig(), "tekst")).rejects.toMatchObject({ reason: "credits" });
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "bad voice" }, 400)));
    await expect(ttsSynthesize(ttsConfig(), "tekst")).rejects.toMatchObject({ reason: "provider_error" });
  });

  it("treats an empty audio body as a provider error", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    await expect(ttsSynthesize(ttsConfig(), "tekst")).rejects.toMatchObject({ reason: "provider_error" });
  });
});

describe("POST /api/companion/transcribe", () => {
  it("routes STT to GreenPT /listen when GREENPT_API_KEY is set, following the UI language", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const fetchMock = vi.fn(async () => jsonRes({ results: { channels: [{ alternatives: [{ transcript: "Hoe zit dat?" }] }] } }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File([new Uint8Array([1, 2, 3])], "q.webm", { type: "audio/webm" });
    const res = await transcribePOST(transcribeRequest("nl", file, "greenpt-route-nl"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", text: "Hoe zit dat?" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.greenpt.ai/v1/listen?model=green-s&language=nl&punctuate=true");
    expect((init.headers as Record<string, string>).authorization).toBe("Token gp-secret");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("audio/webm");
    expect(new Uint8Array(init.body as Uint8Array)).toEqual(new Uint8Array([1, 2, 3]));
    await transcribePOST(transcribeRequest("en", file, "greenpt-route-en"));
    const [enUrl] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(enUrl).toContain("language=en");
  });

  it("keeps the OpenRouter fallback when only OPENROUTER_API_KEY is set", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const fetchMock = vi.fn(async () => jsonRes({ text: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await transcribePOST(
      transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm", { type: "audio/webm" }), "or-fallback"),
    );
    expect(res.status).toBe(200);
    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/audio/transcriptions");
  });

  it("answers 503 when the forced provider has no key", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_STT_PROVIDER", "openrouter");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await transcribePOST(transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm"), "forced-none"));
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("denies requests without a matching Origin (demo access restriction)", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const noOrigin = transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm"), "local", null);
    const res = await transcribePOST(noOrigin);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ status: "origin_not_allowed" });
    const foreign = transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm"), "local", "https://evil.example");
    expect((await transcribePOST(foreign)).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts an allowlisted origin from BESLUITLENS_CLOUD_ORIGINS", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_CLOUD_ORIGINS", "https://preview.example, https://other.example");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await transcribePOST(
      transcribeRequest("de", null, "local", "https://preview.example"),
    );
    expect(res.status).toBe(400); // passed the origin gate; language still validated
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 503 unavailable without a key (the default)", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const res = await transcribePOST(transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm")));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
  });

  it("validates language and file before any network call", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await transcribePOST(transcribeRequest("de", new File([new Uint8Array([1])], "q.webm")))).status).toBe(400);
    expect((await transcribePOST(transcribeRequest("nl", null))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized recordings with 413 (1 MB short-question cap)", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const big = new File([new Uint8Array(MAX_AUDIO_BYTES + 1)], "long.webm", { type: "audio/webm" });
    const res = await transcribePOST(transcribeRequest("nl", big));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ status: "too_large" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the transcript text only and never the audio", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const fetchMock = vi.fn(async () => jsonRes({ text: "Hoe zit dat met bezwaar?" }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await transcribePOST(
      transcribeRequest("nl", new File([new Uint8Array([1, 2, 3])], "q.webm", { type: "audio/webm" })),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", text: "Hoe zit dat met bezwaar?" });
    // The provider saw the configured free model — nothing silently swapped.
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.body as FormData).get("model")).toBe("fish-audio/transcribe-2-pro:free");
  });

  it("fails as a provider error on an unknown model — one call, no paid-model retry", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubEnv("BESLUITLENS_STT_MODEL", "fish-audio/does-not-exist");
    const fetchMock = vi.fn(async () => jsonRes({ error: "model not found" }, 404));
    vi.stubGlobal("fetch", fetchMock);
    const res = await transcribePOST(
      transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm", { type: "audio/webm" })),
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "provider_error" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.body as FormData).get("model")).toBe("fish-audio/does-not-exist"); // exactly as configured
  });

  it("maps provider auth failures onto the fallback contract", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "bad key" }, 401)));
    const res = await transcribePOST(
      transcribeRequest("en", new File([new Uint8Array([1])], "q.webm", { type: "audio/webm" })),
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "provider_auth" });
  });

  it("rate-limits per client after 20 recordings per minute", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const client = `rl-transcribe-${Date.now()}`;
    for (let i = 0; i < 20; i++) {
      const res = await transcribePOST(transcribeRequest("de", null, client)); // invalid → 400, quota spent
      expect(res.status).toBe(400);
    }
    const res = await transcribePOST(transcribeRequest("nl", new File([new Uint8Array([1])], "q.webm"), client));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ status: "rate_limited" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/companion/speech", () => {
  it("answers 503 unavailable without a key (the default)", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const res = await speechPOST(speechRequest({ text: "hallo" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
  });

  it("validates input size before any network call", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await speechPOST(speechRequest({ text: "   " }))).status).toBe(400);
    expect((await speechPOST(speechRequest({ text: "x".repeat(MAX_TTS_CHARS + 1) }))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("streams raw audio bytes with the provider content type (never JSON)", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    const audio = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(audio.slice().buffer, { status: 200, headers: { "content-type": "audio/mpeg" } })),
    );
    const res = await speechPOST(speechRequest({ text: "Exact het getoonde antwoord.", lang: "nl" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(audio);
  });

  it("maps rate limiting and credit exhaustion", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "rate" }, 429)));
    const res = await speechPOST(speechRequest({ text: "een twee drie" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ status: "rate_limited" });

    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "credits" }, 402)));
    const res2 = await speechPOST(speechRequest({ text: "een twee drie" }));
    expect(res2.status).toBe(502);
    expect(await res2.json()).toEqual({ status: "fallback", reason: "credits" });
  });

  it("rate-limits per client after 30 calls per minute", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    const client = `rl-speech-${Date.now()}`;
    for (let i = 0; i < 30; i++) {
      const res = await speechPOST(speechRequest(null, client)); // invalid → 400, quota spent
      expect(res.status).toBe(400);
    }
    const res = await speechPOST(speechRequest({ text: "hallo" }, client));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ status: "rate_limited" });
  });
});

describe("POST /api/companion/ai (GreenPT provider path)", () => {
  const body = { slug: pkg.slug, lang: "nl", question: "welke gegevens zijn hier gebruikt?" };
  // Chat-only mocks: the Metis checks (tests/metis.test.ts) are switched off here.
  beforeEach(() => {
    vi.stubEnv("BESLUITLENS_METIS_ROUTER", "off");
    vi.stubEnv("BESLUITLENS_METIS_SUPPORT", "off");
  });
  const answerWithIds = JSON.stringify({
    answer: "Alleen het registratieextract is gebruikt.",
    claimIds: [pkg.claims[0].id],
  });

  function aiPost(b: unknown, client = "local"): Promise<Response> {
    return aiPOST(aiRequest(b, client));
  }

  it("answers with the shared 200 contract through GreenPT", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ choices: [{ message: { content: answerWithIds } }] })));
    const res = await aiPost(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      mode: "ai",
      status: "answered",
      answer: "Alleen het registratieextract is gebruikt.",
      claimIds: [pkg.claims[0].id],
      sourceVersion: pkg.packageId,
    });
  });

  it("refuses identifiers before the provider is called", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await aiPost({ ...body, question: "mijn BSN is 123456789" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ status: "contains_identifier" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back with 502 on provider auth errors", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ error: "bad key" }, 401)));
    const res = await aiPost(body);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "provider_auth" });
  });

  it("answers 429 rate_limited when this app's per-client limit is hit", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes({ choices: [{ message: { content: answerWithIds } }] })));
    const client = `rl-ai-${Date.now()}`;
    for (let i = 0; i < 60; i++) {
      const res = await aiPost(body, client);
      expect(res.status).toBe(200);
    }
    const res = await aiPost(body, client);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ status: "rate_limited" });
  });

  it("keeps the curated fallback when the model returns invalid evidence ids", async () => {
    vi.stubEnv("GREENPT_API_KEY", "gp-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonRes({ choices: [{ message: { content: JSON.stringify({ answer: "wat?", claimIds: ["nope"] }) } }] })),
    );
    const res = await aiPost(body);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "invalid_ids" });
  });

  it("keeps the generic BESLUITLENS_AI_ENDPOINT body free of reasoning_effort", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "https://legacy.example/ask");
    vi.stubEnv("BESLUITLENS_AI_REASONING_EFFORT", "high"); // must not leak into the generic contract
    const fetchMock = vi.fn(async () => jsonRes({ answer: "Ja.", claimIds: [pkg.claims[0].id] }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await aiPost(body);
    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://legacy.example/ask");
    const sent = JSON.parse(String(init.body));
    expect("reasoning_effort" in sent).toBe(false);
    expect(Object.keys(sent).sort()).toEqual(["allowedClaimIds", "model", "system", "user"]);
  });
});
