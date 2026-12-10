/**
 * Abuse and spending controls for the optional cloud endpoints.
 *
 * Two layers, both enforced **inside the API routes** so direct API requests
 * (curl, scripts, the UI) are covered identically:
 *
 * 1. Per-client window limits. Client identity comes from `clientKey`:
 *    - By default (`BESLUITLENS_TRUST_PROXY` unset) the `x-forwarded-for`
 *      header is **not** trusted and every caller shares one bucket
 *      ("shared"). That is deliberate: a spoofable header must not let a
 *      caller mint unlimited identities. Shared buckets trade per-client
 *      fairness for a hard ceiling on total outbound calls.
 *    - Set `BESLUITLENS_TRUST_PROXY=1` only when a trusted edge platform
 *      overwrites `x-forwarded-for` on every request (e.g. Vercel). Then the
 *      first hop is used as the per-client key (validated shape, lowercased).
 *      On a directly-exposed origin leave it unset.
 *
 * 2. Per-process daily budgets (requests + audio bytes) that bound total
 *    spending regardless of how many client identities appear. The values
 *    are env-tunable (`BESLUITLENS_DAILY_*`) and documented in the README.
 *
 * Remaining limits (documented, not hidden): counters live in process
 * memory, so they are per server process/instance — on serverless platforms
 * each instance counts separately and the effective ceiling scales with the
 * instance count; there is no shared store. State is lost on restart.
 * Nothing here logs keys, prompts, transcripts or audio.
 */

export type RateLimiter = (key: string) => boolean;

export function createRateLimiter(
  limit: number,
  windowMs: number,
  now: () => number = Date.now,
): RateLimiter {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(t);
    if (hits.size > 10_000) {
      // Opportunistic cleanup of expired keys so the map cannot grow forever.
      for (const [k, v] of hits) {
        if (v.every((x) => t - x >= windowMs)) hits.delete(k);
      }
    }
    hits.set(key, recent);
    return true;
  };
}

/**
 * Sliding-window byte budget for a single shared pool (e.g. all audio bytes
 * this process may forward per day). Returns false once `bytes` would push
 * the pool over `maxBytes` inside the window.
 */
export function createByteBudget(
  maxBytes: number,
  windowMs: number,
  now: () => number = Date.now,
): (bytes: number) => boolean {
  let used = 0;
  let windowStart = now();
  return (bytes: number): boolean => {
    const t = now();
    if (t - windowStart >= windowMs) {
      used = 0;
      windowStart = t;
    }
    if (used + bytes > maxBytes) return false;
    used += bytes;
    return true;
  };
}

/** Positive integer from env, or fallback (missing/garbage → fallback). */
export function intEnv(name: string, fallback: number, env: Record<string, string | undefined> = process.env): number {
  const v = Number(env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export { DAY_MS };

/** Daily per-process budgets (env-tunable; see README for the defaults). */
export function dailyLimiter(env: Record<string, string | undefined> = process.env): {
  ai: RateLimiter;
  transcribe: RateLimiter;
  speech: RateLimiter;
  audioBytes: (bytes: number) => boolean;
} {
  return {
    ai: createRateLimiter(intEnv("BESLUITLENS_DAILY_AI_REQUESTS", 300, env), DAY_MS),
    transcribe: createRateLimiter(intEnv("BESLUITLENS_DAILY_TRANSCRIBE_REQUESTS", 150, env), DAY_MS),
    speech: createRateLimiter(intEnv("BESLUITLENS_DAILY_SPEECH_REQUESTS", 300, env), DAY_MS),
    audioBytes: createByteBudget(intEnv("BESLUITLENS_DAILY_AUDIO_BYTES", 50_000_000, env), DAY_MS),
  };
}

/** Whether x-forwarded-for may be used for client identification. */
export function trustProxy(env: Record<string, string | undefined> = process.env): boolean {
  return /^(1|true|yes|on)$/i.test(env.BESLUITLENS_TRUST_PROXY?.trim() ?? "");
}

/**
 * Demo-grade access restriction for the voice endpoints: requests must
 * carry an `Origin` header that matches this request's own origin (scheme +
 * Host, or `req.url`'s host) or an entry in `BESLUITLENS_CLOUD_ORIGINS`
 * (comma-separated exact origins, for deployments behind a rewriting
 * proxy). Requests without an Origin (most non-browser clients) are denied.
 *
 * This keeps other websites' visitors from driving the demo's provider bill
 * and blocks casual curl use — it is **not authentication**: an Origin
 * header can be forged. The rate/size limits remain the substantive
 * control, and a public deployment needs the production requirements in
 * the README (real authz, decoded-duration validation, shared persistent
 * abuse controls).
 */
export function originAllowed(req: Request, env: Record<string, string | undefined> = process.env): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let host = req.headers.get("host");
  if (!host) {
    try {
      host = new URL(req.url).host;
    } catch {
      return false;
    }
  }
  if (origin === `http://${host}` || origin === `https://${host}`) return true;
  return (env.BESLUITLENS_CLOUD_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(origin);
}

/**
 * Client key for per-client limits. Never trusts a client-supplied header
 * unless `BESLUITLENS_TRUST_PROXY` says a trusted edge sets it; malformed or
 * missing headers fall back to the shared bucket.
 */
export function clientKey(req: Request, env: Record<string, string | undefined> = process.env): string {
  if (!trustProxy(env)) return "shared";
  const first = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!first || first.length > 64 || !/^[A-Za-z0-9._:-]+$/.test(first)) return "shared";
  return first.toLowerCase();
}
