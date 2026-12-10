# BesluitLens — prototype

A bilingual (NL/EN) Next.js prototype that shows **what an algorithmic outcome can
be explained with, and what the evidence does not prove**. Every surface is driven
by one typed *evidence package*: resident overview ("why"), evidence/source layers,
a guided question/correction draft flow, a simulated data-processing timeline, a
reviewer workspace and an algorithm-owner registration check.

> **Evidence boundary.** This is a fixture-backed demo. Cases come from public
> starter test scenarios; no real decision was made, no government system (BRP,
> RvIG, …) was executed, and no audit trail of a real run exists. The UI labels
> this explicitly and the machine-readable exports carry the same notice.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000 → redirects to /nl
```

**No configuration is required.** In particular you do **not** need
`DATABASE_URL` (or any database) to install, develop, test or build — see
"Optional database" below.

**Optional: the two provider keys.** Only needed if you want AI answers,
read-aloud or dictation. Either run the guided script — it prompts twice with
hidden input and writes a gitignored `.env.local` (mode 600):

```bash
npm run setup:keys            # GREENPT_API_KEY + OPENROUTER_API_KEY
npm run ai:status             # later: what is configured (never the values)
```

or set `GREENPT_API_KEY` / `OPENROUTER_API_KEY` in your host's environment
(Render: the blueprint asks for them; Vercel: *Settings → Environment Variables*).
By hand: copy `.env.example` to `.env.local`. `.env.local` is gitignored, so it
never appears in the repository — that is why you will not find the keys in a
diff or on GitHub. They are read server-side only and never reach the browser.

## Commands

| Command | Result (verified) |
| --- | --- |
| `npm ci` | installs the exact tree from `package-lock.json`, **including devDependencies** — run this once before any gate |
| `npm run dev` | development server |
| `npm run build` | production build — passes **without any secrets** |
| `npm run start` | serve the production build |
| `npm run setup:keys` | guided provisioning of `GREENPT_API_KEY` (chat) and `OPENROUTER_API_KEY` (TTS/STT) into `.env.local` (mode 600, hidden input); `-- --status` shows what is configured without printing values |
| `npm run typecheck` | `tsc --noEmit` — passes |
| `npm run lint` | ESLint (Next core-web-vitals + React Compiler rules) — passes |
| `npm test` | Vitest unit tests (2395 tests in 48 files: 624 behavioural/contract tests and 1771 generated per-case id-resolution checks) — passes (all provider calls mocked) |
| `npm run import:package -- <zip> [--dest …]` | imports an externally produced package (a .zip) as a folder — refuses absolute paths, `..` and symlinks, skips `__MACOSX/`/`.DS_Store`, strips the archive's single top folder, and writes `MANIFEST.md` with the archive's SHA-256; `--dry-run` lists what would land |
| `npm run test:e2e` | Playwright browser tests (75) — passes **keyless**; builds + serves the production app on `:3199` |
| `npm run test:e2e:cloud` | Cloud-mode Playwright (`E2E_CLOUD=1`, 7 tests): only `e2e/cloud.spec.ts`, server started with dummy keys, fake mic, **every provider call mocked in the browser** — no live service, no real key needed; serves on `:3201` |
| `node scripts/smoke-cloud.mjs` | The only **live-provider** test: NL/EN chat + TTS, the full synthetic journey **speak → transcript → GreenPT answer → Fish playback** (the TTS audio is the STT input), optional STT of a supplied clip (`SMOKE_AUDIO`); reports per-call provider, status, response time and failures; prints `SKIP` and exits 0 when no keys are set |

Gates assume `npm ci` has run. Cloned and pulled without reinstalling? A change
that adds a dependency will fail `npm run typecheck` with `TS2307` naming that
package — `yaml` (used only by `tests/deploy-config.test.ts`) is the current
example. That is a stale `node_modules`, not a code defect: run `npm ci` and the
gate goes green.

## Provider keys (optional) — chat + read-aloud

Two provider keys switch on the optional AI surfaces. **Both are optional**: without
them the curated answers and the honest "unavailable" states stay exactly as shipped.

| Variable | Unlocks | Where it is used |
| --- | --- | --- |
| `GREENPT_API_KEY` | chatbot answers ("Vraag het BesluitLens" with AI switched on) **and** dictation (STT, EU endpoint) | `POST /api/companion/ai` → GreenPT chat completions (`glm-5.3` by default); `POST /api/companion/transcribe` → GreenPT `/listen` (`green-s`) |
| `OPENROUTER_API_KEY` | read-aloud (TTS); dictation (STT) only as a fallback | `POST /api/companion/speech` → Fish Audio TTS; `POST /api/companion/transcribe` → Fish Audio STT (free variant by default) — used only when `GREENPT_API_KEY` is unset |

**Dictation routing:** GreenPT when `GREENPT_API_KEY` is set, otherwise OpenRouter/Fish Audio when `OPENROUTER_API_KEY` is set, otherwise dictation is unavailable. `BESLUITLENS_STT_PROVIDER=greenpt|openrouter` forces one (unavailable if its key is missing). `npm run setup:keys -- --status` shows the route in use. Read-aloud has no GreenPT option and stays on OpenRouter.

**Metis checks (opt-in):** with `BESLUITLENS_METIS_ROUTER=on` a GreenPT Metis classifier can hand an AI-mode question to a person before chat; with `BESLUITLENS_METIS_SUPPORT=on` it rejects an AI answer its cited claims do not support (the curated answer is shown instead). Metis can only hand off or reject — it never answers or decides. Both are **off by default**: in the live evaluation (`src/data/generated/ai-eval-metis.json`, shown on `/platform`) they cost 2 false rejections and 3 extra hand-offs on 14 answerable questions and caught nothing on that question set.

`BESLUITLENS_AI_REASONING_EFFORT` (optional, GreenPT only) sets the thinking budget sent as `reasoning_effort`: `none`, `minimal`, `low`, `medium`, `high`, or `omit` (send no field). Default `low`; unknown values also fall back to `low`. Reasoning tokens count toward `max_tokens`, and some models reject `none`/`minimal` with HTTP 400, in which case the request is retried once without the field. See https://docs.greenpt.ai/reasoning.

### Guided setup

```bash
npm run setup:keys          # asks for both keys, input hidden, writes .env.local
npm run setup:keys -- --status   # later: what is configured (never the values)
```

The script:

- writes **`.env.local`** next to `package.json` — gitignored, mode `600`;
- never echoes a key and never prints it back later (status shows length + last
  four characters only);
- replaces only the two assignments, leaving every other line, comment and
  optional override untouched, and is idempotent;
- rejects empty, whitespace-containing, line-breaking or implausibly short
  values instead of writing a broken file;
- masks input even when you paste (`*` per character).

Non-interactive equivalents (CI, or copying from a shell/Vercel environment):

```bash
npm run setup:keys -- --greenpt "$GREENPT" --openrouter "$OPENROUTER" --yes
npm run setup:keys -- --from-env          # copies both from the current environment
npm run setup:keys -- --file .env.production
```

Prefer editing by hand? Copy `.env.example` to `.env.local` and fill in the two
values — the template documents every optional override.

### Where the keys live (and where they never go)

- Read **server-side only**, inside the API routes; the browser never receives
  them and no `NEXT_PUBLIC_*` variable exposes them.
- Nothing is sent to a provider until a visitor switches AI on, presses
  read-aloud, or dictates — and the first use of each shows the cloud
  disclosure naming the provider, the non-EU caveat and the data that leaves.
- Prompts, questions and audio are never logged or stored; identifier-like
  input is refused before any network call.
- **Never commit `.env.local`.** `.gitignore` already covers `.env*` except
  `.env.example`.

### Deploying

Set the same two names in the host's environment settings — never in the repo —
then redeploy. `npm run setup:keys -- --status` reports a key supplied by the real
environment as `(from environment)`, which is what the server would actually use.
Do not paste keys into a browser console or a URL.

#### Render (blueprint included)

`render.yaml` in the **repository root** describes the whole service, including
the subdirectory the app lives in. It contains no secret values.

**Option A — blueprint (recommended).** Render dashboard → *New → Blueprint* →
pick the repository → *Apply*. Render creates one Node web service from
`render.yaml` and asks only for the values marked `sync: false`
(`GREENPT_API_KEY`, `OPENROUTER_API_KEY`, and the optional overrides). Leave the
keys empty to deploy without AI; the app is fully usable then.

**Option B — manual.** *New → Web Service*, then:

| Field | Value |
| --- | --- |
| Root Directory | `onegov-open-algoritme-development` |
| Runtime | Node |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Environment | `NODE_VERSION=22`, `BESLUITLENS_TRUST_PROXY=1` (+ the two keys) |

Notes that matter, all encoded in `render.yaml`:

- **`--include=dev` in the build command is not optional.** Render may build with
  `NODE_ENV=production`; `npm ci` would then skip `typescript`, `tailwindcss`,
  `postcss` and `eslint-config-next`, and `next build` fails on a missing module.
  Do not add `NODE_ENV` to the environment either — it applies to the build.
- **`BESLUITLENS_TRUST_PROXY=1`** because Render's proxy sets `x-forwarded-for` on
  every request; without it all visitors share one rate-limit bucket (safe, but a
  single burst throttles everyone). The per-process daily budget bounds provider
  spend either way — see `src/lib/rate-limit.ts`.
- **`NODE_VERSION=22`** — the version the test suite runs on.
- **Plan:** `free` is enough to look at it but spins down after ~15 minutes idle,
  so the first request after a pause is slow. Use `starter` on demo day. If the
  build is killed for memory on `free`, that is the plan limit, not the app.
- **Region:** `frankfurt` by default; make it explicit if a jury asks where it
  runs. Nothing in the app depends on it.
- **`DATABASE_URL`** is optional and unused by the demo; `/api/health` reports
  `database: { configured: false }` when it is absent.

Verify a deployment without opening a browser:

```bash
curl -s https://<service>.onrender.com/api/health   # {"ok":true,"service":"besluitlens","database":{"configured":false}}
curl -s https://<service>.onrender.com/api/evidence/<slug> | head -c 200
```

The blueprint is covered by `tests/deploy-config.test.ts`: it fails if the root
directory, scripts, health route or key handling drift from the code, or if a
secret value ever appears in the file.

The start path was verified locally with the same environment Render uses
(`NODE_ENV=production` build, `PORT` honoured, bound on `0.0.0.0`):

```bash
npm ci --include=dev && NODE_ENV=production npm run build
PORT=10000 BESLUITLENS_TRUST_PROXY=1 npm start
curl -s localhost:10000/api/health   # {"ok":true,"service":"besluitlens","database":{"configured":false}}
```

That run also confirms the two behaviours a host cares about: `/` answers
`307 → /nl`, and `/api/evidence/<slug>` serves the package JSON.

#### Vercel

`vercel.json` in **this** directory (the app, not the repo root — nothing at the
repo root is a buildable project) sets the framework, the install and build
commands, an EU region and a timeout for the one long route. Vercel reads it only
once the project's Root Directory points here.

1. *New Project* → import the repository → **Root Directory:
   `onegov-open-algoritme-development`**. Without this the build fails, because
   the repository root has no `package.json`.
2. *Settings → Environment Variables*: `GREENPT_API_KEY`, `OPENROUTER_API_KEY`
   (both optional) and `BESLUITLENS_TRUST_PROXY=1` — Vercel sets
   `x-forwarded-for` on every request, so per-client limits can key off it.
   `DATABASE_URL` is optional and unused by the demo.
3. *Settings → Functions → Region*: `ams1` (Amsterdam) or `fra1`. Some plans pin
   the region or ignore `regions` in `vercel.json`; if so, set it here. The app
   does not depend on the region, but a Dutch demo should not answer from
   Washington by default.
4. Deploy, then check `/api/health` on the deployment URL.

**There is no idle spin-down on Vercel** — a deployment stays live, and pages
come from the CDN. What Vercel does *not* give you is one long-lived process: each
API route runs in an instance that may be created on demand and discarded. One
consequence matters for honesty here — `src/lib/rate-limit.ts` keeps its counters
in module memory, so the per-client limits and the per-process daily budget that
bounds provider spend become **per instance** on Vercel, and a cold start resets
them. They still apply; the "bounded total spend" statement in that file is
strictly true only on a single long-lived server such as the Render service
above. Nothing else in the app keeps server-side state: the companion's
conversation memory is a browser-side store, and the evidence packages are read
from the build.

Vercel's Hobby plan is free and does not sleep, but it is intended for personal,
non-commercial use; check the current terms before using it for a municipal
demo, and check the function-duration limit for the streaming read-aloud route
(`/api/companion/speech`, the reason for the `maxDuration` entry).

### Verifying the wiring

```bash
GREENPT_API_KEY=... OPENROUTER_API_KEY=... npm run build && npm run start
# with keys:   /api/companion/ai → 200 (or 502 with a provider reason), speech → audio
# without keys: 503 {status:"unavailable"} — the honest default
node scripts/smoke-cloud.mjs   # the only live-provider check
```

Vendored starter tooling (separate Python test suite):

```bash
cd vendor/onegov3-open-algoritme/tooling
python3 -m pytest -q     # 46 passed (needs pytest, pyyaml, jsonschema)
```

Register drift check (manual, not in CI): `node scripts/check-register-drift.mjs`
fetches each stored register snapshot's `source` from the public Algoritmeregister
API and compares the sha256 of the response with the stored hash, the same recipe
the tests use. It prints MATCH per file, or DRIFT with the top-level fields that
differ, and exits 1 on drift. With no network it prints SKIP and exits 0; a SKIP
says nothing about whether the register changed. It only reads; it never rewrites
the snapshots. Re-snapshotting after a real change is a deliberate, reviewed step.

End-to-end browser tests cover the review's list: role switching, query
persistence across the language switch, wizard lifecycle (steps + local draft
save/restore, including unsaved input surviving a language switch), truthful
autosave status (shown when saving works, suppressed when it cannot, with the
copy/download rescue inside the blocked-storage warning — including the quota
split where small writes succeed but the larger draft payload is rejected),
exports (the
downloaded JSON is parsed and checked), case switching (path and query-only
`?case=`), multi-outcome rendering, timeline states, translation fallback
tags, actual external source links, denied local storage (explicit error,
autosave warning and a native leave confirmation when a draft cannot be
persisted), the client-side navigation guard over blocked storage — the
wizard's own "Terug" link, the main navigation and the language switch all
offer an explicit stay / download / leave choice, the text is retained when
navigation is cancelled, browser Back being undone into that same dialog
with the text kept, an approved history leave followed by Forward restoring
the in-memory draft, native Back/Forward with working storage, the native
leave-confirmation when Back leaves the document entirely, the dialog's
keyboard focus trap (Tab never escapes the modal), and ordinary navigation
stays untouched while saving works (including the quota split where small
writes succeed but the larger draft payload is rejected), the resident
start block and its action routes, the decision
canvas (statement → evidence, keyboard-operable, labelled as a map rather
than an execution trace), the curated companion (suggested questions, curated
answers with evidence links, clarification fallback, privacy interrupt for
identifier-like input, case isolation of misconception questions, and a
recorded proof that the default mode makes **no** network calls), capability
disclosures (AI unconfigured, speech input unavailable — nothing faked),
read-aloud (honest unavailable state and a stubbed play/pause/stop flow), the
help page (three distinct paths, official links, selective DEMO handoff sheet
preview + local download, no send affordance), the two-example comparison
(disclaimer that data was not changed and the algorithm was not run),
responsive layout, the health endpoint and the local-data erase control:

```bash
npm run test:e2e   # e2e/prepare-browser.mjs && playwright test
```

The browser binary is resolved by `e2e/prepare-browser.mjs`: Playwright's own
Chromium (`npx playwright install chromium`), or — in bare containers without
system libraries — `npm i --no-save @sparticuz/chromium` (self-contained
binary plus bundled shared libraries; deliberately not a project dependency).
An explicit `E2E_CHROMIUM_EXE` (+ `E2E_CHROMIUM_LIBS`) overrides both.

Regenerating the checked-in data (deterministic — output is byte-identical):

```bash
python3 scripts/generate-data.py   # needs pyyaml
```

## Layout

```
src/app/[lang]/…            bilingual routes (home, case, problem, timeline, review, owner, library, platform, about)
src/app/api/evidence/…      machine-readable evidence packages (JSON + content hash)
src/components/…            resident / reviewer / owner views, wizard, nav
src/lib/evidence/…          typed evidence model + package builder (types, build, labels)
src/lib/url-state.ts        validated ?view= / ?state= / ?step= parsers (server-side)
src/lib/library.ts          library tag-filter semantics
src/lib/registration.ts     local registration-check adaptation (AS_OF snapshot)
src/data/generated/         deterministic outputs of scripts/generate-data.py
vendor/onegov3-open-algoritme/   pinned upstream starter (scenarios, tooling, licences)
tests/                      Vitest unit tests
```

One data package feeds all surfaces, so the resident, reviewer and owner views
cannot drift apart in what they claim.

## URL state

Shareable and language-switch-safe query parameters (the language switch keeps
the full query string):

- `?view=overview|why|evidence` — resident disclosure level
- `?state=events|none|disconnected|unavailable|unknown` — timeline state
- `?step=1..4` — guided wizard step
- `?case=<slug>` — active case on `/owner` (and other path-less surfaces)
- `?demo=1` — demonstration annotations on a resident case page (the "fictional
  example" chip, fixture chip, scenario id, FICTIEF stamp, "expected in the test
  case" kicker and the start-fact counts). Off by default, because they are
  labels about this prototype rather than parts of the explanation; the global
  shell banner and the letter's own "fictional" label are visible in both modes

All of them are validated server-side on first render (`src/lib/url-state.ts`);
no client effect re-reads the URL to set state.

## Local data & privacy

The wizard ("keep draft locally"), reviewer activity log and owner judgements are
stored **only in this browser's `localStorage`** (prefix `besluitlens:`) — nothing
is sent anywhere in the default configuration (the optional cloud features
documented below send something only after explicit in-UI consent). "Clear local draft" removes both the stored copy and the visible
form; the About page discloses every kind of local data, warns against entering
real personal data and offers an erase-all control that removes every
`besluitlens:` key on the device (foreign keys are never touched) as well as
the in-memory draft copy kept for blocked-storage history navigation. Do not
enter real personal data; this is a demo with synthetic fixtures.

The companion conversation on the case page lives in component state only: it
is never written to `localStorage`, never sent anywhere in the default mode,
and "clear conversation" drops it from the page.

Autosave status, the blocked-storage warning and the leave confirmation are
based on the **result of writing the actual draft payload** (see
`src/lib/storage-status.ts`), never on a small storage probe: a probe write
can succeed while the larger draft is rejected by a quota, and in that case
the user is warned instead of told "saved", and can copy/download the text
from inside the warning. An E2E test reproduces exactly that split
(small writes pass, large draft fails).

`beforeunload` only fires for full-page unloads, so while the draft cannot
be persisted the wizard also guards **client-side navigation**: a
document-level click listener intercepts internal links that would leave the
wizard (its own "Terug" link, the main navigation, the language switch) and
offers an explicit choice — **stay and keep working, download the draft, or
leave anyway** — and the text is retained when navigation is cancelled.
Links inside the page (step links, the skip link) and external links are
never intercepted, and while saving works the listener is not installed at
all, so ordinary navigation is untouched.

Browser history is guarded as well (`src/lib/draft-memory.ts`). A history
step away from the wizard (Back) cannot be cancelled by the page — popstate
fires after the URL has already changed — so the guard keeps the draft in
memory first (module state for this tab, **not** `localStorage`), steps back
to the entry the resident came from, and shows the same stay / recover /
leave dialog. An approved leave performs the history step it interrupted,
and returning to the wizard (Forward) restores the in-memory text until the
tab is reloaded; the About-page erase-all drops that copy too. The listener
is registered from the initial bundle so it runs before Next.js's own
popstate handler (which can unmount the wizard mid-dispatch). If a browser
refuses the in-page undo, no dialog appears at Back time, but the draft is
still restored when the wizard is shown again. When the wizard was opened
by a **full page load**, Back swaps the entire document and no page script
can run — there the browser's native leave-confirmation (`beforeunload`)
applies, the same prompt that covers reload and tab close (verified in
Chromium).

## Resident companion, help, read-aloud and optional AI

The resident case page has four tabs (overview / why / evidence / ask):

- **Action-oriented overview** ("Wat u nu moet know"): what the example says,
  what is known vs unknown, why it is not a real decision, what to do next —
  with optional read-aloud of that same reviewed text.
- **Decision canvas** (top of the evidence tab): each statement opens an
  evidence record (basis, linked sources/facts/claims, what cannot be
  established, limitations). Keyboard- and screen-reader-operable disclosure
  buttons; explicitly labelled a map, never an execution trace.
- **Companion** ("Vragen"): suggested questions plus free text, routed
  **deterministically** to curated bilingual answers that cite real ids from
  the package (resolved per case, asserted by tests across all 294 fixtures).
  Unmatched questions get a clarification/no-match card; identifier-like input
  (e.g. a 9-digit BSN) is answered locally with a privacy interrupt and is
  refused by the AI route before any network call. Case isolation is tested:
  misconception cards only appear on the cases they apply to. Citation checks prove
  that a cited claim id exists in the case package, not that the claim supports the
  answer.
- **Help page** (`/…/case/<slug>/help`): three distinct real-world routes
  (digital-service help via the official IDO site, asking the organisation
  that made your own decision, legal help/objecting via Juridisch Loket /
  Rechtspraak — root domains only, no invented deadlines), plus a selective
  **demo handoff sheet**: choose sections, preview, print or download a
  `.txt` that always carries `DEMO — NOTHING SENT`. There is no send button
  anywhere in the app (asserted by tests).
- **Comparison** (`/nl/compare`, `/en/compare`): two existing fixtures side
  by side, with the standing disclaimer that data was not changed and the
  RvIG algorithm was not run — separate examples, not a counterfactual.

### Configuration: optional AI answers (off by default)

| Variable | Effect |
| --- | --- |
| `GREENPT_API_KEY` | GreenPT key — **chat only**. Set → AI questions are answered via GreenPT's documented chat-completions API. Unset/empty (default) → `/api/companion/ai` returns `503 unavailable` and curated answers only. Server-side only — never sent to the browser, never committed. |
| `BESLUITLENS_AI_MODEL` | Chat model. Default `glm-5.3` (GreenPT's recommendation) for GreenPT; passed through to a legacy endpoint when `BESLUITLENS_AI_ENDPOINT` is used instead. |
| `BESLUITLENS_GREENPT_BASE_URL` | Override the GreenPT base URL. Default `https://api.greenpt.ai/v1` (EU). |
| `BESLUITLENS_AI_ENDPOINT` | Legacy provider URL (used only when `GREENPT_API_KEY` is unset). Unset/empty (default) → `/api/companion/ai` returns `503 unavailable` and the UI says AI is not configured. |
| `BESLUITLENS_AI_KEY` | Optional bearer token for that legacy endpoint, sent only to it. |
| `OPENROUTER_API_KEY` | OpenRouter key — read-aloud (TTS) and, **only when `GREENPT_API_KEY` is unset**, dictation (STT fallback). Set → per-turn read-aloud can use cloud TTS; with no GreenPT key the cloud recording button appears too. Unset/empty (default) → off (browser dictation/TTS only). Server-side only. |
| `BESLUITLENS_STT_PROVIDER` | Optional: `greenpt` or `openrouter` forces the dictation provider (unavailable if that provider's key is missing). Unset, empty or any other value → automatic: GreenPT if its key is set, else OpenRouter. |
| `BESLUITLENS_METIS_ROUTER`, `BESLUITLENS_METIS_SUPPORT` | Optional, opt-in: `on` enables the Metis hand-off router / answer-support check (needs `GREENPT_API_KEY`). Any other value or unset → off. |
| `BESLUITLENS_GREENPT_STT_MODEL` | GreenPT speech-to-text model, sent exactly as configured. Default `green-s` (Dutch and English; `green-s-pro` is the other documented model). Uses `BESLUITLENS_GREENPT_BASE_URL` (EU, `/listen`). |
| `BESLUITLENS_STT_MODEL` | OpenRouter fallback transcription model sent **exactly as configured** (no silent swap to a paid model; an unknown slug fails as a provider error). Default `fish-audio/transcribe-2-pro:free` (Fish Audio via OpenRouter, zero cost, fair use — free endpoints are rate-limited by the provider). Not used when GreenPT STT is selected. |
| `BESLUITLENS_STT_BASE_URL` | Override the OpenRouter base URL for transcription. Default `https://openrouter.ai/api/v1`. |
| `BESLUITLENS_TTS_MODEL` | Text-to-speech model. Default `fish-audio/s3-pro:free` (zero cost, fair use — start here); set `fish-audio/s3-pro` for the paid model if your account has it. |
| `BESLUITLENS_TTS_VOICE` | Optional provider voice id. Unset (default) → the provider's default voice (Fish documents an empty voice as its default; an invalid id is rejected with 400 and the UI falls back). |
| `BESLUITLENS_TTS_BASE_URL` | Override the OpenRouter base URL. Default `https://openrouter.ai/api/v1`. |
| `BESLUITLENS_CLOUD_ORIGINS` | Comma-separated extra origins accepted by the voice endpoints' same-origin demo restriction (usually unset; for proxies that rewrite `Host`). |
| `BESLUITLENS_TRUST_PROXY` | `1`/`true` → per-client rate limits key off the first `x-forwarded-for` hop. **Only** set this behind an edge platform that overwrites the header on every request (e.g. Vercel). Unset (default) → the header is ignored and all callers share one bucket (spoof-proof, shared ceiling). |
| `BESLUITLENS_DAILY_AI_REQUESTS` | Per-process daily AI-request budget (default `300`). |
| `BESLUITLENS_DAILY_TRANSCRIBE_REQUESTS` | Per-process daily transcription-request budget (default `150`). |
| `BESLUITLENS_DAILY_AUDIO_BYTES` | Per-process daily total-audio-bytes budget (default `50000000`) — a request/byte budget only: it does **not** enforce audio duration and is **not** a global spending limit. |
| `BESLUITLENS_DAILY_SPEECH_REQUESTS` | Per-process daily synthesis-request budget (default `300`). |

The flag is read when pages render — in this checkout's keyless
`DATABASE_URL= npm run build` the `/[lang]/case/[slug]` route builds as
**dynamic**, while the language roots prerender; the exact rendering mode
depends on the hosting configuration, so treat "read at build time" as the
safe assumption and set the flag **before** `npm run build` (or use
`npm run dev`). The provider must
accept `POST { model, system, user, allowedClaimIds }` — the payload lists the
package's **actual allowed claim ids**, both as a field and as an in-context
line, and pairs **each allowed claim id directly with its claim text**
(`- {id} [{type}]: {text}` for every claim in the package, so the model can
select an informed citation) — and answer
`{"answer": string, "claimIds": string[]}`. An answer is
accepted only if it cites **at least one id that exists in this package**;
missing, non-array or invented/foreign ids reject the whole response
(HTTP 502 with a reason) and the client shows the curated answer with a
notice — invalid ids are never silently filtered into an unsourced
acceptance. Length is clamped. **ID validation proves only that the cited ids
exist in this package; it does not establish that the answer is factually
entailed by those claims** (no entailment check is performed — which is why
AI output is always labelled uncurated). The system prompt fences the fixture
data as untrusted and forbids invented sources, deadlines and claims of
execution. Questions and answers are never logged or stored by this app.

### Cloud voice and GreenPT chat (off by default)

Everything in this section is optional. With no keys the demo behaves exactly
as before: curated answers, editable browser-dictation transcript, browser
read-aloud. When keys are configured, **each cloud feature stays dark until
the resident confirms a disclosure sheet naming the provider and what is
sent** (per feature, remembered for the session; cancel leaves it off).

**What goes where (the disclosure shown before first use):**

| Feature | Provider & endpoint | What is sent | When |
| --- | --- | --- | --- |
| AI questions | GreenPT `POST /v1/chat/completions` (Bearer, EU base per provider docs) — or the legacy `BESLUITLENS_AI_ENDPOINT` | the question + fixture evidence text + allowed claim ids (system prompt fences fixture data as untrusted) | only after consent + toggle on; identifier-like questions are refused **before any call** |
| Cloud recording (GreenPT, when `GREENPT_API_KEY` is set) | GreenPT `POST {base}/listen` (`green-s`, EU endpoint; `Authorization: Token`, `model`, `language`, `punctuate`) | the raw recording bytes with its MIME type (the browser sends webm/opus — **accepted per Deepgram-style docs, not yet verified against the live endpoint**). The UI stops at 30 s — client-side only; the server enforces a 1 MB per-request cap and a daily byte budget and does **not** verify duration. Response transcript is read from `results.channels[0].alternatives[0].transcript` | only after consent; processed by GreenPT on its EU endpoint; the app does not store the recording; the transcript is returned as text only |
| Cloud recording (OpenRouter fallback, no GreenPT key) | OpenRouter `POST /audio/transcriptions` (Bearer) with `fish-audio/transcribe-2-pro:free` | the recording as multipart `file` + `model` + `language` hint (`nl`/`en`); documented formats wav, mp3, flac, m4a, ogg, webm, aac (the browser sends webm; the filename extension must match the bytes). The UI stops at 30 s — client-side only; the server enforces a 1 MB per-request cap and a daily byte budget and does **not** verify duration. Response is JSON `{text}` | only after consent; **not guaranteed to be processed in the EU**; audio is dropped after transcription and never stored here |
| Cloud read-aloud | OpenRouter `POST /api/v1/audio/speech` (Fish Audio S3 Pro, default `fish-audio/s3-pro:free`, mp3, default voice) | **exactly the displayed answer text** (qualifications included) | only after consent; **this path is not guaranteed to be processed in the EU** — stated in the UI, not claimed otherwise |

**Limits and spending controls — all enforced inside the API routes, so
direct API requests are covered exactly like the UI. The consent sheet is a
disclosure, not an access control.**

- **Demo access restriction (voice endpoints):** `/api/companion/transcribe`
  and `/api/companion/speech` require an `Origin` header matching the
  request's own origin (browsers send it automatically on POST) or an entry
  in `BESLUITLENS_CLOUD_ORIGINS`; anything else — including most
  non-browser clients — gets `403 {status:"origin_not_allowed"}`. This
  keeps other websites' visitors from driving the demo's provider bill. It
  is **demo-grade, not authentication**: an Origin header can be forged;
  the per-client windows and daily budgets below are the substantive
  control.
- **Per-client windows:** AI 60/min, transcription 20/min, synthesis 30/min
  (HTTP 429 `{status:"rate_limited"}`). Client identity is **not** taken
  from a client-supplied header by default: without configuration every
  caller shares one bucket, so a spoofed `x-forwarded-for` cannot mint
  unlimited identities. Set `BESLUITLENS_TRUST_PROXY=1` only behind an edge
  platform that overwrites `x-forwarded-for` on every request (e.g. Vercel)
  to enable per-client buckets from the platform-set first hop; on a
  directly-exposed origin leave it unset.
- **Per-process daily budgets** (HTTP 429 `{status:"rate_limited",
  scope:"daily"}`, env-tunable): `BESLUITLENS_DAILY_AI_REQUESTS` (default
  300), `BESLUITLENS_DAILY_TRANSCRIBE_REQUESTS` (150),
  `BESLUITLENS_DAILY_AUDIO_BYTES` (50 000 000), `BESLUITLENS_DAILY_SPEECH_REQUESTS`
  (300). They bound total outbound spend regardless of how many client
  identities appear.
- **Request-size caps:** question 500 chars, TTS 2000 chars, recording 1 MB
  per request. Audio **duration is not verified server-side** — the 30 s
  recorder stop is a client-side convenience; the spending safeguard is the
  1 MB per-request cap plus the daily audio-byte budget.
- **Other:** timeouts 15 s (chat) / 30 s (STT) / 25 s (TTS); chat answers
  capped at `max_tokens: 1500`; the default STT and TTS models are the free
  `:free` variants (free endpoints are rate-limited by the provider), and a
  monthly spending limit can be set in the OpenRouter dashboard.

**What these controls are *not*:** they do **not** enforce audio duration
(the byte cap bounds payload size, not seconds of audio) and they do **not**
constitute a global spending limit — the counters are per process. The
global lever for spend is the account-level credit/spending limit in the
OpenRouter dashboard (plus GreenPT's own limits for chat).

**Remaining (documented) limits and public-deployment requirements:** all
counters live in process memory — per server process/instance and lost on
restart. On serverless platforms each instance counts separately, so the
effective ceiling scales with the instance count; there is no shared store.
Nothing here logs keys, prompts, transcripts or audio. **For a public
deployment these demo controls are explicitly insufficient; the
requirements retained from review are: (1) decoded-duration validation —
decode the audio server-side and reject recordings above a maximum duration
before forwarding them — and (2) shared, persistent abuse controls — rate
limits and daily budgets in a store shared across all instances, not
per-process memory** — together with real authentication beyond the
same-origin check.

**Graceful degradation:** missing key → `503` and the feature simply is not
offered; provider 401/403 → `502 {status:"fallback",reason:"provider_auth"}`,
402 → `…:"credits"`, 429 → `429 {status:"rate_limited"}`, 5xx/timeouts/
network → `502` with the matching reason. On any AI failure the client shows
the **curated** answer with a notice; on any TTS failure it falls back to the
browser's speech synthesis with the same text; a failed transcription shows
an error and the resident types instead. The evidence boundary is unchanged:
claim ids are validated for **existence only — never entailment** — AI output
is labelled uncurated and is never presented as a real decision, execution
trace or legal advice. **No prompt, transcript or audio is logged or stored
by this app** — that claim covers only what this application controls.
Retention by GreenPT (chat text and, when dictation uses GreenPT, recordings),
by OpenRouter and Fish Audio (read-aloud text, and recordings only in the
no-GreenPT-key fallback), and any request logs kept by the hosting platform,
are governed by those providers' and the platform's own terms and are
outside this application. Only synthetic fixture examples are used.

**Tests:** `tests/cloud-providers.test.ts`, `tests/cloud-hardening.test.ts`
and `tests/ai-route.test.ts` (unit, mocked), `npm run test:e2e` (keyless
browser suite) and `npm run test:e2e:cloud` (cloud flows with all providers
mocked browser-side) use **no live services**. The only live test is
`node scripts/smoke-cloud.mjs` against a running server with real keys: NL/EN
chat + TTS, and the full synthetic journey *speak → transcript → GreenPT
answer → Fish playback* (the Fish TTS audio is fed back as Fish STT input, so
no real-person audio is ever involved), plus optional STT of a supplied clip
(`SMOKE_AUDIO`) to check another supported format. It reports the actual
provider calls, HTTP statuses, response times, failures and a word-recovery
comparison of the synthetic round trip — and exits 0 with `SKIP` when no keys
are set. Keys and transcripts are never printed.

### Local vs external processing

| Capability | Where it runs | External traffic |
| --- | --- | --- |
| Curated answers, routing, canvas, help, handoff sheet | This app, locally | none |
| Read-aloud (`speechSynthesis`) | Browser/OS speech engine | none by this app; how your browser implements voices (local or downloaded) is outside our control and is disclosed in the UI |
| Speech input (Web Speech API) | Browser; **only if the browser exposes it** — otherwise an "unavailable" state is shown, never simulated | depends on the browser/OS vendor; the app stores no audio or transcript, and the transcript must be edited and confirmed before it becomes a question |
| AI answers (opt-in) | GreenPT chat completions (or a legacy configured endpoint) | question + package evidence text only, only when enabled **and** consented; identifier-like questions are refused (HTTP 400) before any call; key server-side only |
| Cloud recording → transcript (opt-in) | GreenPT `green-s` on its EU endpoint (with `GREENPT_API_KEY`); otherwise OpenRouter / Fish Audio Transcribe 2 Pro (free) | only after in-UI consent: the recording (UI stops at 30 s; server bounds are the 1 MB/request cap + daily byte budget — duration not server-verified). GreenPT: processed on the EU endpoint; OpenRouter fallback: **not guaranteed to be processed in the EU**. Returns text only, editable + confirm-before-ask, nothing stored by this app |
| Cloud read-aloud (opt-in) | OpenRouter / Fish Audio S3 Pro | only after in-UI consent and only with `OPENROUTER_API_KEY`: the exact displayed answer text — **not guaranteed to be processed in the EU**; browser TTS is the fallback |

### Demo limitations (deliberate)

- Nothing is ever submitted by the wizard, help or handoff flows: no form,
  API or component there sends a resident's text to an organisation (tests
  scan the help/handoff sources). The companion's optional AI path is the
  single documented exception — disclosed in-UI, off by default, keys
  server-side (see the cloud section above).
- No legal advice, no deadlines, no authority contacts beyond linking to
  official public sites; "who decides" answers point at your own decision
  letter.
- The fixture-vs-execution boundary holds everywhere: no component claims the
  RvIG algorithm ran, that a synthetic timeline is a real log, or that the
  fixture proves causation for a person.
- Optional capabilities degrade honestly: no AI key → curated-only with a
  disclosure; no speech API → unavailable text; no TTS voices → unavailable
  text with the on-screen text still readable.

## Global "Ask BesluitLens" companion

A persistent launcher (`Vraag het BesluitLens` / `Ask BesluitLens`) sits
bottom-right on every NL/EN route (home, library, case + subroutes, compare,
timeline, problem wizard, help, review, owner, platform, about) — small,
above the safe area, and never covering primary controls. The dialog is a
real modal: focus moves in, Tab is trapped, Escape closes, focus returns to
the launcher, body scroll is locked while open.

The mode is derived strictly from the **validated current route** — never
from a default fixture:

- **General mode** (no example selected): answers come only from the
  reviewed, versioned site-help content set in
  `src/lib/companion/site-help.ts` (`SITE_HELP_VERSION`, shown with every
  answer). No case package, no model, no network — this layer works with no
  keys. Unknown questions get an honest fallback pointing at the example
  library and the about page; identifier-like input gets the local privacy
  interrupt.
- **Case mode**: activates only when the route's slug builds a real package
  (case/review routes or an explicit `?case=`); the chip names the example
  and answers come from that package only. Invalid slugs degrade to general
  mode — a fake default case is never attached.
- **Comparison mode**: on `/compare`, the user must explicitly choose
  **A, B or both** (sides come only from `?a=`/`?b=`); until then no answer
  panel is mounted. Answers are grounded in exactly the chosen fixtures and
  labelled with the part they came from.

Conversation state lives in an in-memory session store scoped by
language + context (`src/lib/companion/conversation.ts`): it deliberately
survives same-context client-side navigation, is never rendered under a
different case/language/comparison scope, is never written to
localStorage/sessionStorage, and a full reload starts empty (the UI says
so). Cloud consent is remembered per feature for the page session only.
The general panel never calls the network; the case panel sends a question
to the AI route only after the explicit AI toggle + disclosure, and wizard
drafts or other page state are never read by the companion.

## Optional database

The template ships a lazy PostgreSQL accessor (`src/db/index.ts`) used only by the
optional `/api/health` probe:

- without `DATABASE_URL`: health reports `database: { configured: false }` and the
  app is fully functional;
- with `DATABASE_URL`: health additionally reports whether the database is
  reachable.

The build never requires it. Nothing in the demo journey reads or writes a database.

## Licensing (decided)

- **This prototype's code** (`src/`, `tests/`, `e2e/`, `scripts/`, build
  configuration): **Apache-2.0** — see `LICENSE` and `NOTICE`.
- **Prototype-authored texts, templates and documentation** (English
  translations, interface copy, this README, `docs/`): **CC BY 4.0** — full text
  in `LICENSE-TEXTS`.
- **Vendored starter** (pinned at `7fc88e3…`): code Apache-2.0, texts/data
  CC BY 4.0; reference licences under `vendor/reference-licences/`.
- **RvIG test cases** (scenarios, rules): © RvIG 2022, **EUPL-1.2**.
- **Fonts** (via Fontsource): SIL OFL 1.1.

The UI footer states the same split; `NOTICE` carries the attributions. Licences
live next to the material they cover, and the repository root carries an identical
copy of each: `LICENSE` (Apache-2.0) and `LICENSE-TEXTS` (CC BY 4.0). The
repository root README states the same split in one place.

## Legal framing and what we do not claim

The resident overview ends with four questions — **what was decided, which data
were used, which rule applied, and what can you do or have it checked** — each one
a link to the part of the page where that answer lives. The same table is on
`/nl/platform` and in the root README. They are the questions behind articles
**3:46** and **3:47 Awb** (a sound statement of reasons, stating the grounds).

What this is:

- a frame for reading the page, and the reason the four disclosure tabs exist;
- a statement that the explanation belongs **with the decision itself**, not only
  in the objection phase — the position the challenge brief takes.

What this is **not**, and the tests enforce it (`tests/awb-framing.test.ts`):

- not a legal review, not a conformity statement and not advice;
- no string anywhere says the text, the package or the product
  "voldoet aan" / "complies with" the articles;
- ~~a claim that a real motivering in the wild is sufficient~~ — nothing here is
  checked against a real decision.

**Assumption carried openly:** the placement of the explanation with the decision
(not only in an objection) is our reading of the brief. It has not been confirmed
with the challenge owners, and the UI and the platform page say so in those words.

## Registration-feedback loop (challenge criterion)

The challenge's registration-feedback loop — **registration check →
evidenced finding → unsent owner draft** — runs on **both** worked examples:

1. the local registration check runs against a pinned snapshot
   (`src/lib/registration.ts`, fixed `AS_OF` date) and records field-level
   findings with their evidence. Two snapshots are stored, both unmodified API
   responses with their sha256: Gezag (LARS 61781447, retrieved 24 November 2026)
   and Zorgtoeslag (LARS 39548375, retrieved 10 December 2026);
2. those findings feed the owner view's *evidenced finding* list;
3. the owner workspace composes a **local, unsent** draft
   ("Concept van een verbetermelding") from those findings — addressed to the
   contact address in the record itself, editable, downloadable, never sent,
   never approved by anyone.

On the Zorgtoeslag record the pinned outcome is 5 fields present, 1 missing
(`objection_procedure`), 4 needing attention (no lawful-basis link, no
publiccode, DPIA named but not public, record last changed 621 days before the
assessment date) and 1 (`R06`) for a person to read. The API's `(null)` for an
empty nested field is kept in the check output for parity with the Python tool
and written as `(niet opgegeven)` wherever a person reads it.

The **Zorgtoeslag package-gap draft** (`src/lib/gap-feedback.ts`) is a
*package-level* note about what this demo package does not supply. It is
local and unsent too, but it is **not a register gap check**: it must not be
presented as proof that the register or an agency lacks information, and it
does not on its own satisfy the registration-feedback criterion. The two are
distinct on purpose — see the four-state legend on the Zorgtoeslag owner
page.

## Provenance trace and audit contract (W5)

Every case has a machine-readable trace: `/api/trace/<slug>` (schema
`besluitlens.motivering-trace` 0.2.0), with a download link on the resident
Evidence tab and the same seven steps on `/platform`. Each step carries its
origin — `read_from_upstream_artefact`, `derived_by_besluitlens` or `absent`.
Trace 0.2.0 renamed `observed_upstream_artefact` to `read_from_upstream_artefact`
and made the sentence step's `evidenceIds` source ids, like every other step:

1 register field → 2 rule → 3 data → 4 outcome → 5 template → 6 sentence →
7 **the break**: no execution trace, no link to an organisation's audit trail.
The absence is a step, not an omission.

`/platform` also carries the **audit contract**: six things a real execution
trace would have to contain (rule id + version, data element + source, timestamp,
acting organisation, deciding official, trace id), where each would live, and
which of them exist here (three are absent: timestamp, official, trace id).

What this is **not**: an audit trail, a signed log, a trusted timestamp or LDV
conformant. "LDV" is the Logboek Dataverwerkingen standard of Logius — normative
standard, published version 1.0.0, adopted in the PGDI on 9 April 2026, built on
OpenTelemetry and W3C Trace Context (checked 10 December 2026), with its read
extensions still in working version. Nothing here implements or validates against
it; the content hash in the export only shows whether two copies differ.

## One gap, before and after (W6)

Both owner workspaces show **R08** end to end — the one check that is missing in
both registrations (no `objection_procedure`):

- *what the resident reads now* — the sentence actually in the resident copy;
- *what the resident would read* — an illustration with a bracketed placeholder,
  `[inhoud van objection_procedure]`, so it can never be quoted as content;
- *what the field would have to contain* — four questions, unanswered, with no
  term and no procedure proposed (`src/lib/gap-delta.ts`);
- *what goes to the owner* — switching the illustration on appends a `VOORSTEL`
  section (skeleton + before/after) to the unsent draft; switching it off removes
  it again. Nothing is sent, and the section says it was written by this
  demonstration, not by the owner.

On the Zorgtoeslag page the toggle is its own control; on the Gezag page it is the
existing objection what-if, so the earlier "suppose the owner adds a route"
simulation and the before/after are the same switch rather than two that could
disagree.

## Resident/reviewer context boundary (W12)

The companion accepts `role: "resident" | "reviewer"` and defaults to **resident**
— a caller that forgets cannot get more than a resident sees. Reviewer-only
material is derived from fields that already exist: claims of type `tension` and
the `tensions` list (what the reviewer view shows as "contradictory or unclear").
No package field was added, so the additive promise stays at two fields.

Read this precisely. `role` is a **declared demo scope, not an authenticated
identity**: there is no authentication in this app, no accounts, no sessions, no
server-side identity, and the role switcher is client state. It is **not** access
control, RBAC or a security boundary. It is a context boundary, and it holds in
one direction only: a resident-scoped request is never assembled with
reviewer-only units, and a resident-scoped answer that cites one is rejected
whole (502 → curated fallback) rather than filtered into an unsourced acceptance.
The outbound provider payload is what the tests check — the wall is in the input,
not in what the model happens to return.

## Lined up next (W11)

Three things beyond the core, all derived from the same package and all labelled
as what they are:

- **Explanation envelope** — `/api/envelope/<slug>` (schema
  `besluitlens.explanation-envelope`): case reference, organisation, algorithm
  with its LARS number, rule provenance, data with their source, what is not
  established, and the objection route *marked as not established here*. For
  anyone who wants to attach an explanation to a decision without adopting the
  app.
- **LDV-shaped log lines** — `/api/ldv/<slug>` (schema
  `besluitlens.ldv-shaped-log`): the simulated timeline as lines shaped like the
  Logboek Dataverwerkingen (Logius, 1.0.0). `conformant: false`, every line
  `simulated: true`, `data_subject: "synthetic"`, deterministic ids. Nothing was
  logged, signed or submitted.
- **A paragraph on limited-explainability algorithms** on `/platform`: for models
  where there is no rule to point at, "which rule applied" has no honest answer —
  what remains useful is which data went in, who decides, what was examined, and
  where a person can go. The demo takes no position in that debate.

All three are linked from the method page.

## Known limitations

- No full accessibility audit has been completed (landmarks, labels, roles and
  keyboard flows — including the new canvas, companion and help components —
  are exercised in tests, but no screen-reader or expert audit; no WCAG
  conformance is claimed).
- English is complete for the four curated cases; some library material falls
  back to Dutch source text (marked with `translated: false` in the package).
- The registration check uses a pinned snapshot and a fixed `AS_OF` date.
- The provenance trace is derived from the package; it is not read from a real
  execution and cannot be, because nothing is executed. Its last step says so.
- The GreenPT chat path is wired but, without a key, unverified against a live
  provider: the tests mock every provider call.
- The resident/reviewer boundary is a context boundary in an unauthenticated
  demo, not an authorisation check. Anyone can post `role: "reviewer"`; the
  default and every UI surface use the resident scope.
- The LDV export is shaped after the standard, not validated against it; there is
  no logbook, no signing and no retained log. The explanation envelope is a
  derived summary, not a decision document.
- Simulated timeline, simulated statuses and a draft-only messaging flow are
  deliberate: no live integration is claimed or implied.
- AI answers are disabled by default and, when enabled, are uncurated
  provider output labelled as such; the curated route remains the baseline.
- Speech input depends on browser/OS support and network; where it is
  unsupported the UI says so instead of pretending to listen.
- The unsaved-draft guard covers in-page link clicks and same-document
  Back/Forward (stay / recover / leave dialog, in-memory restore on return).
  What it does **not** cover: if the wizard was opened by a full page load,
  Back swaps the whole document — no page script runs then and only the
  browser's native leave-confirmation applies (verified in Chromium; other
  browsers' history/bfcache behaviour is not tested). Very rapid repeated
  history steps can also outrun the in-page undo; the draft is still kept in
  memory and restored when the wizard is shown again. That in-memory copy
  lives only as long as the tab — a reload or close destroys it (while the
  wizard is open, `beforeunload` warns first and offers a download).
