/**
 * Server-side configuration and adapters for the optional cloud providers
 * behind the companion's conversational loop.
 *
 * - GreenPT: documented OpenAI-compatible chat completions
 *   (POST {baseUrl}/chat/completions, Bearer auth).
 * - Speech-to-text (dictation): GreenPT `POST {baseUrl}/listen` (EU, Deepgram-
 *   compatible, green-s) when GREENPT_API_KEY is set; otherwise the OpenRouter
 *   fallback below. See sttProvider.
 * - OpenRouter speech, both directions through Fish Audio (read-aloud is
 *   OpenRouter-only; there is no GreenPT TTS):
 *   - transcription (fallback): POST {baseUrl}/audio/transcriptions (OpenAI-style
 *     multipart `file` + `model` + `language`, Bearer auth) with
 *     fish-audio/transcribe-2-pro:free — JSON response `{text}`; supported
 *     formats per docs: wav, mp3, flac, m4a, ogg, webm, aac;
 *   - text-to-speech: POST {baseUrl}/audio/speech (Fish Audio S3 Pro) — the
 *     standard untimed response is raw audio bytes, not JSON; errors are
 *     JSON with a non-2xx status.
 * The configured model is used exactly as-is; there is no automatic retry
 * with a different (e.g. paid) model on failure.
 *
 * Everything here is optional. API keys live only in environment variables
 * and never reach the browser; without keys the routes answer 503 and the
 * companion keeps its curated answers and browser TTS. No prompt, transcript
 * or audio is ever written to logs by this app.
 *
 * Spending controls: per-client rate limits (see rate-limit) plus
 * per-process daily request/byte budgets, capped max_tokens on chat, a 1 MB
 * per-request cap on recordings (duration itself is not parsed — the
 * browser's 30 s recorder limit is client-side only) and a 2000-character
 * cap on TTS input; the default TTS model is the free `:free` variant and
 * operators can set a monthly limit in the OpenRouter dashboard.
 */
import { MAX_ANSWER_CHARS, MAX_QUESTION_CHARS } from "./ai";

export type ProviderReason =
  | "provider_auth"
  | "credits"
  | "rate_limited"
  | "provider_error"
  | "timeout"
  | "network_error";

/** Thrown by adapters; the routes map `reason` onto their status contract. */
export class CloudError extends Error {
  readonly reason: ProviderReason;
  constructor(reason: ProviderReason) {
    super(reason);
    this.reason = reason;
    this.name = "CloudError";
  }
}

export function classifyProviderStatus(status: number): ProviderReason {
  if (status === 401 || status === 403) return "provider_auth";
  if (status === 402) return "credits"; // exhausted credits (OpenRouter / Fish)
  if (status === 429) return "rate_limited";
  return "provider_error";
}

type Env = Record<string, string | undefined>;

export interface GreenptConfig {
  enabled: boolean;
  apiKey: string | null;
  chatModel: string;
  baseUrl: string;
  /** Thinking budget sent as `reasoning_effort`; null means do not send the field. */
  reasoningEffort: ReasoningEffort | null;
}

const GREENPT_DEFAULT_BASE = "https://api.greenpt.ai/v1";

/**
 * GreenPT `reasoning_effort` values (https://docs.greenpt.ai/reasoning).
 * Thinking is ON by default at the provider and its tokens count toward
 * max_tokens, so the default here is "low": it leaves room for the answer.
 * Not every documented model accepts it: mistral-medium-3.5-128b accepts only
 * none/high, so it gets HTTP 400 for "low" and other models may reject
 * none/minimal. greenptChat retries once without the field in that case.
 */
export const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high"] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];
const REASONING_DEFAULT: ReasoningEffort = "low";

/** Empty or unknown values fall back to the default; "omit" drops the field. */
function reasoningEffortFromEnv(raw: string | undefined): ReasoningEffort | null {
  const value = raw?.trim().toLowerCase() ?? "";
  if (value === "omit") return null;
  return (REASONING_EFFORTS as readonly string[]).includes(value)
    ? (value as ReasoningEffort)
    : REASONING_DEFAULT;
}

export function greenptConfig(env: Env = process.env): GreenptConfig {
  const apiKey = env.GREENPT_API_KEY?.trim() || null;
  return {
    enabled: Boolean(apiKey),
    apiKey,
    // Model selection is operator-configurable; glm-5.3 is GreenPT's
    // documented recommendation for chat completions.
    chatModel: env.BESLUITLENS_AI_MODEL?.trim() || "glm-5.3",
    baseUrl: (env.BESLUITLENS_GREENPT_BASE_URL?.trim() || GREENPT_DEFAULT_BASE).replace(/\/$/, ""),
    reasoningEffort: reasoningEffortFromEnv(env.BESLUITLENS_AI_REASONING_EFFORT),
  };
}

export interface TtsConfig {
  enabled: boolean;
  apiKey: string | null;
  model: string;
  voice: string | null;
  baseUrl: string;
}

const OPENROUTER_DEFAULT_BASE = "https://openrouter.ai/api/v1";

export function ttsConfig(env: Env = process.env): TtsConfig {
  const apiKey = env.OPENROUTER_API_KEY?.trim() || null;
  return {
    enabled: Boolean(apiKey),
    apiKey,
    // Free variant by default (zero cost, fair-use); operators can point at
    // the paid fish-audio/s3-pro by setting the model explicitly.
    model: env.BESLUITLENS_TTS_MODEL?.trim() || "fish-audio/s3-pro:free",
    // Optional provider voice id; when unset the provider's default voice is
    // used (Fish documents empty/default as its default voice).
    voice: env.BESLUITLENS_TTS_VOICE?.trim() || null,
    baseUrl: (env.BESLUITLENS_TTS_BASE_URL?.trim() || OPENROUTER_DEFAULT_BASE).replace(/\/$/, ""),
  };
}

export interface SttConfig {
  enabled: boolean;
  apiKey: string | null;
  model: string;
  baseUrl: string;
}

/**
 * Speech-to-text configuration for the OpenRouter fallback: Fish Audio's
 * Transcribe 2 Pro (free variant by default — zero cost, fair-use; free
 * endpoints are rate-limited by the provider). The model is sent exactly as
 * configured; there is no silent substitution of a paid model. Used only
 * when GreenPT STT is not configured (see sttProvider).
 */
export function sttConfig(env: Env = process.env): SttConfig {
  const apiKey = env.OPENROUTER_API_KEY?.trim() || null;
  return {
    enabled: Boolean(apiKey),
    apiKey,
    model: env.BESLUITLENS_STT_MODEL?.trim() || "fish-audio/transcribe-2-pro:free",
    baseUrl: (env.BESLUITLENS_STT_BASE_URL?.trim() || OPENROUTER_DEFAULT_BASE).replace(/\/$/, ""),
  };
}

export interface GreenptSttConfig {
  enabled: boolean;
  apiKey: string | null;
  model: string;
  baseUrl: string;
}

/**
 * GreenPT speech-to-text (Deepgram-compatible pre-recorded API, EU endpoint;
 * https://docs.greenpt.ai/audio-prerecorded). Uses the same key and base URL
 * as chat. `green-s` supports Dutch and English.
 */
export function greenptSttConfig(env: Env = process.env): GreenptSttConfig {
  const apiKey = env.GREENPT_API_KEY?.trim() || null;
  return {
    enabled: Boolean(apiKey),
    apiKey,
    model: env.BESLUITLENS_GREENPT_STT_MODEL?.trim() || "green-s",
    baseUrl: (env.BESLUITLENS_GREENPT_BASE_URL?.trim() || GREENPT_DEFAULT_BASE).replace(/\/$/, ""),
  };
}

export type SttProvider =
  | { kind: "greenpt"; cfg: GreenptSttConfig }
  | { kind: "openrouter"; cfg: SttConfig }
  | null;

/**
 * Which speech-to-text path records answer questions:
 *   - BESLUITLENS_STT_PROVIDER=greenpt|openrouter forces that provider (null
 *     when its key is missing); any other value means automatic selection;
 *   - automatic: GreenPT when GREENPT_API_KEY is set (EU), otherwise the
 *     OpenRouter/Fish Audio fallback when OPENROUTER_API_KEY is set,
 *     otherwise none (503).
 */
export function sttProvider(env: Env = process.env): SttProvider {
  const override = env.BESLUITLENS_STT_PROVIDER?.trim().toLowerCase();
  const gp = greenptSttConfig(env);
  const or = sttConfig(env);
  const greenpt: SttProvider = gp.enabled ? { kind: "greenpt", cfg: gp } : null;
  const openrouter: SttProvider = or.enabled ? { kind: "openrouter", cfg: or } : null;
  if (override === "greenpt") return greenpt;
  if (override === "openrouter") return openrouter;
  return greenpt ?? openrouter;
}

export type ChatProvider =
  | { kind: "greenpt"; cfg: GreenptConfig }
  | { kind: "endpoint"; endpoint: string; apiKey: string | null; model: string | null }
  | null;

/**
 * Which chat path answers questions when AI is switched on: the GreenPT
 * adapter when its key is present, otherwise the operator's generic endpoint
 * (the pre-existing BESLUITLENS_AI_* contract), otherwise none (503 — the
 * curated route remains the answer).
 */
export function chatProvider(env: Env = process.env): ChatProvider {
  const gp = greenptConfig(env);
  if (gp.enabled) return { kind: "greenpt", cfg: gp };
  const endpoint = env.BESLUITLENS_AI_ENDPOINT?.trim() || null;
  if (!endpoint) return null;
  return {
    kind: "endpoint",
    endpoint,
    apiKey: env.BESLUITLENS_AI_KEY?.trim() || null,
    model: env.BESLUITLENS_AI_MODEL?.trim() || null,
  };
}

export const CHAT_TIMEOUT_MS = 15_000;
/** Short clips only; the docs put the upstream provider timeout at 60 s. */
export const STT_TIMEOUT_MS = 30_000;
export const TTS_TIMEOUT_MS = 25_000;
/**
 * Per-request size cap on recordings: the server-enforced bound this route
 * will accept. Audio duration is not parsed server-side; the UI's 30 s
 * recorder stop is a client-side convenience, and total spend is bounded by
 * the per-request cap plus the daily audio-byte budget (rate-limit.ts).
 */
export const MAX_AUDIO_BYTES = 1_000_000;
/** TTS input cap — the displayed answers are already ≤ MAX_ANSWER_CHARS. */
export const MAX_TTS_CHARS = MAX_ANSWER_CHARS;

/** Strip a stray markdown fence before parsing a model's JSON answer. */
function parseModelJson(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fall through to fenced/unwrapped attempts */
  }
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      /* fall through */
    }
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      /* give up */
    }
  }
  throw new CloudError("provider_error");
}

/**
 * Chat-completions call to GreenPT (documented OpenAI-compatible schema).
 * Returns the parsed assistant JSON payload ({answer, claimIds}) for the
 * shared validateAiAnswer contract — id validation happens in the route and
 * proves existence only, never factual entailment.
 */
export async function greenptChat(
  cfg: GreenptConfig,
  opts: {
    system: string;
    user: string;
    /**
     * Consulted before the single retry that drops `reasoning_effort` after a
     * 400. The route passes its spending budgets here so the retry is counted
     * like any other outbound call. Returning false keeps the 400 as a
     * provider_error (curated fallback).
     */
    allowRetry?: () => boolean;
  },
): Promise<unknown> {
  // One timeout covers the first attempt and the optional retry together.
  const signal = AbortSignal.timeout(CHAT_TIMEOUT_MS);
  const send = (reasoningEffort: ReasoningEffort | null): Promise<Response> =>
    fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.chatModel,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        // Spending cap: answers are ≤100 words; thinking models get a bounded
        // budget and anything longer falls back to the curated route.
        max_tokens: 1500,
        temperature: 0.3,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      }),
      signal,
      cache: "no-store",
    });
  let res: Response;
  try {
    res = await send(cfg.reasoningEffort);
    // Some models reject "none"/"minimal" (or a value) with HTTP 400. Retry
    // once without the field so the answer is not lost to a config mismatch.
    if (res.status === 400 && cfg.reasoningEffort && (opts.allowRetry?.() ?? true)) {
      res = await send(null);
    }
  } catch (e) {
    throw toCloudError(e);
  }
  if (!res.ok) throw new CloudError(classifyProviderStatus(res.status));
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new CloudError("provider_error");
  }
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]
    ?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new CloudError("provider_error");
  return parseModelJson(content);
}

/**
 * Pre-recorded transcription through OpenRouter's documented
 * `POST /audio/transcriptions` (OpenAI-style multipart): the audio file,
 * the configured model slug, and the ISO-639-1 language hint that guides
 * Fish Audio's Transcribe 2 Pro for Dutch/English. Supported formats per
 * the provider docs: wav, mp3, flac, m4a, ogg, webm, aac — the filename
 * extension must match the actual bytes (the browser sends webm). The JSON
 * response carries the transcript in `text`, which is capped at the
 * question limit and returned for editing — never stored.
 *
 * The configured model is used exactly once per request: an unknown/invalid
 * model (provider 404/400) surfaces as a fallback error — never a silent
 * retry against a different, possibly paid, model.
 */
export async function openrouterTranscribe(
  cfg: SttConfig,
  bytes: Uint8Array<ArrayBuffer>,
  filename: string,
  lang: "nl" | "en",
): Promise<string> {
  const form = new FormData();
  form.append("model", cfg.model);
  form.append("language", lang);
  form.append("response_format", "json");
  form.append("file", new Blob([bytes.slice().buffer as ArrayBuffer]), filename);
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: form,
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw toCloudError(e);
  }
  if (!res.ok) throw new CloudError(classifyProviderStatus(res.status));
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new CloudError("provider_error");
  }
  const transcript = (data as { text?: unknown })?.text;
  if (typeof transcript !== "string") throw new CloudError("provider_error");
  return transcript.trim().slice(0, MAX_QUESTION_CHARS);
}

/**
 * Pre-recorded transcription through GreenPT's Deepgram-compatible
 * `POST {base}/listen`: raw audio bytes as the body (Content-Type = the
 * recording's MIME type), `Authorization: Token <key>`, and query params
 * `model`, `language` (always passed — the provider defaults to "en") and
 * `punctuate`. The transcript is read from
 * results.channels[0].alternatives[0].transcript; empty or malformed → provider_error.
 *
 * Audio format: the docs list "WAV, MP3, FLAC, etc."; the browser records
 * audio/webm (opus). webm/opus was verified live on 2026-12-10 (a synthetic
 * Dutch clip transcribed exactly); WAV likewise.
 */
export async function greenptTranscribe(
  cfg: GreenptSttConfig,
  bytes: Uint8Array<ArrayBuffer>,
  contentType: string,
  lang: "nl" | "en",
): Promise<string> {
  const query = new URLSearchParams({ model: cfg.model, language: lang, punctuate: "true" });
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/listen?${query.toString()}`, {
      method: "POST",
      headers: {
        authorization: `Token ${cfg.apiKey}`,
        "content-type": contentType,
      },
      body: bytes,
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw toCloudError(e);
  }
  if (!res.ok) throw new CloudError(classifyProviderStatus(res.status));
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new CloudError("provider_error");
  }
  const transcript = (
    data as {
      results?: { channels?: Array<{ alternatives?: Array<{ transcript?: unknown }> }> };
    }
  )?.results?.channels?.[0]?.alternatives?.[0]?.transcript;
  if (typeof transcript !== "string" || !transcript.trim()) throw new CloudError("provider_error");
  return transcript.trim().slice(0, MAX_QUESTION_CHARS);
}

/**
 * Text-to-speech through OpenRouter's /api/v1/audio/speech. The untimed
 * response is raw audio bytes (Content-Type audio/mpeg for mp3), not JSON —
 * we pass the bytes through and only parse JSON on error statuses.
 */
export async function ttsSynthesize(
  cfg: TtsConfig,
  text: string,
): Promise<{ bytes: ArrayBuffer; contentType: string }> {
  const body: Record<string, string> = {
    model: cfg.model,
    input: text,
    response_format: "mp3",
  };
  if (cfg.voice) body.voice = cfg.voice;
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/audio/speech`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw toCloudError(e);
  }
  if (!res.ok) throw new CloudError(classifyProviderStatus(res.status));
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength === 0) throw new CloudError("provider_error");
  return {
    bytes,
    contentType: res.headers.get("content-type") || "audio/mpeg",
  };
}

function toCloudError(e: unknown): CloudError {
  const name = typeof e === "object" && e !== null ? (e as { name?: string }).name : undefined;
  if (name === "TimeoutError" || name === "AbortError") return new CloudError("timeout");
  return new CloudError("network_error");
}

/**
 * Shared route error mapping:
 *   429 {status:"rate_limited"}  — this app's limit or the provider's
 *   502 {status:"fallback", reason} — auth / credits / provider / timeout /
 *       network; the client falls back (curated answer, browser TTS, typing)
 */
export function providerErrorResponse(e: unknown): Response {
  const reason = e instanceof CloudError ? e.reason : "network_error";
  if (reason === "rate_limited") {
    return Response.json({ status: "rate_limited" }, { status: 429 });
  }
  return Response.json({ status: "fallback", reason }, { status: 502 });
}
