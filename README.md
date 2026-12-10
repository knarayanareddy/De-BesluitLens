# De BesluitLens

De BesluitLens is a bilingual (NL/EN) Next.js prototype that makes the limits of an
algorithmic explanation visible. It explains, for one fictional decision, what an
algorithm contributed, which public sources back each statement, and what the
explanation does *not* establish, and it gives residents a way to ask better
questions about that decision.

> **Evidence boundary.** This is fixture-backed demo material: public starter
> test scenarios, explicitly fictional decision context and synthetic events.
> **No real decision was made, no government system (BRP, RvIG, …) was
> executed, and no audit trail of a real run exists.** The UI labels this
> explicitly and the machine-readable exports carry the same notice.

**Live demo:** TODO — URL to be added

## Quick start

Node.js 22 is the version CI runs on. No environment variables and no database are
needed.

```bash
cd onegov-open-algoritme-development
npm ci
npm run dev        # http://localhost:3000 → redirects to /nl
```

Other commands: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
`npm run test:e2e` and `npm run test:e2e:cloud` (see [Verification](#verification)).

### Optional provider keys

Without keys, the curated answers are the default and every AI surface shows an
honest "unavailable" state. Keys stay server-side.

- **GreenPT (EU endpoint)** — `GREENPT_API_KEY`: chat assistant and speech-to-text
  (dictation via `green-s`). Off unless a key is set.
- **Metis (GreenPT, opt-in)** — `BESLUITLENS_METIS_ROUTER=on` and/or
  `BESLUITLENS_METIS_SUPPORT=on` with `GREENPT_API_KEY`: a second-opinion router and
  a support check on answers. Off by default because a measured run cost correct
  answers (see `src/data/generated/ai-eval-metis.json`).
- **OpenRouter (optional)** — `OPENROUTER_API_KEY`: read-aloud. The browser voice is
  the default.

`npm run setup:keys` guides you through entering keys with hidden input and stores
them in a gitignored `.env.local`; `npm run ai:status` shows what is configured
without printing values. `.env.example` lists every variable.

The app README (`onegov-open-algoritme-development/README.md`) covers the
architecture, the provider wiring, and deployment in detail.

### Deployment

- **Render:** `render.yaml` is a blueprint with `rootDir` set to the app folder
  (*New → Blueprint*). It asks only for the optional keys.
- **Vercel:** `onegov-open-algoritme-development/vercel.json`; set the project's
  Root Directory to `onegov-open-algoritme-development`.

## Approach

- **One evidence package drives every surface.** The resident overview ("why"), the
  evidence layers, the guided question and correction draft, the simulated timeline,
  the reviewer workspace and the algorithm-owner registration check all read the same
  typed package, so they cannot disagree about what they claim.
- **Three sources, one sentence per claim.** The explanation is built from the public
  algorithm register record, the public rule, and the data of one case. Each sentence
  is generated from fixed templates; the "why" sentence does not come from a language
  model. Cases without a worked-out explanation get a shorter, honest sentence that only
  names the rule and the expected outcome. Four simplified rule texts were drafted with
  AI and are labelled as not yet checked by a person.
- **Register check and owner draft.** The prototype runs eleven presence checks on
  two stored register snapshots (Gezag, LARS 61781447; Zorgtoeslag, LARS 39548375).
  A finding becomes an unsent draft for the algorithm owner. The owner view keeps four
  states apart: capability, check run, field found, and human assessment.
- **Provenance trace.** Each case shows a trace from register field to rule, data,
  outcome, template and sentence, and breaks where no execution trace exists. Each
  step is labelled as read from upstream, derived, or absent, and the trace exports as
  JSON with a content hash.
- **Assistant with a boundary.** The optional assistant only answers from sources in
  the case package and rejects answers that cite claims from the reviewer-only
  material. Questions about the resident's own case or about legal advice are handed
  off to a person by a keyword/regex router (not a classifier); a question without a
  matching answer gets a safe fallback card instead of an invented answer.
- **Local by default.** The resident's guided question and correction draft is built
  locally and nothing is sent. AI calls happen only after a disclosure is shown and
  confirmed (tested in the mocked-cloud suite).

## Assumptions

- The explanation belongs to the decision itself, not only to the objection phase.
  This is our reading of the challenge brief and is not yet confirmed by the challenge
  owners. It is stated in the UI and in the docs.
- All persons, the municipality and the decision are fictional. The scenarios are the
  public RvIG test cases; the expected outcome is taken from them, not from a run of a
  government system.
- The two register records are read as they were retrieved and stored unmodified, with
  their sha256 recorded.
- Timing claims are qualified: the final calculation for 2026 follows after 1 July
  2027, and when a resident receives it depends on their situation.

## Limitations and what is simulated

- **Simulated:** persons, municipality, decision, case events and timeline. No
  government system (BRP, RvIG, Dienst Toeslagen) was executed, and no audit trail of a
  real run exists. The trace is not an audit trail and not LDV-conformant.
- **Expected outcomes, not results:** the outcome shown for each case is the expected
  outcome of the public RvIG test case.
- **Register check is presence only:** it checks whether fields are filled in on the two
  real registrations. It does not assess their quality.
- **Owner draft is not sent:** there is no channel and no send button.
- **Keyword router:** the hand-off router is keyword/regex-based. On the team's own set of 30
  phrasings it passed 30; on a second set of 28, written after the patterns were
  fixed, it passed 21. That says little about its general reliability.
- **AI is optional and off by default.** Metis is opt-in. Read-aloud via OpenRouter was
  not tested live (no key; the browser voice is the default). The one live GreenPT run
  (10 Dec 2026) covered chat in NL and EN and dictation, not read-aloud.
- **No resident test yet:** the prototype has not been tested with residents or with
  readers from outside the team.
- **Not legal advice:** the product does not claim that the explanation satisfies
  articles 3:46 or 3:47 Awb, has had no legal review, and has had no contact with RvIG
  or Dienst Toeslagen.
- **Access control:** the app is unauthenticated. The resident/reviewer boundary is a
  declared demo scope, not access control.
- **Rate limits** are in memory and per instance. On a multi-instance host the budget is
  per instance.

## Repository layout

| Path | What it is |
| --- | --- |
| [`onegov-open-algoritme-development/`](onegov-open-algoritme-development/) | The Next.js prototype: `src/` (app, components, evidence and companion logic, generated data), `tests/` (Vitest), `e2e/` (Playwright), `scripts/` (data generation, QA, walkthrough and key setup), `vendor/` (pinned OneGov starter). Its [README](onegov-open-algoritme-development/README.md) has the detail. |
| [`docs/walkthrough/`](docs/walkthrough/) | 22 screenshots (NL/EN, full page) of the resident journey, the evidence export and the owner view. |
| [`docs/qa-2026-12-10.md`](docs/qa-2026-12-10.md) | Automated QA report (keyboard, static accessibility, print, English pages, Python parity, gates). Not a screen-reader or user test. |
| [`docs/alkemio-submission.md`](docs/alkemio-submission.md) | Submission text (Dutch). |
| [`deck/besluitlens-pitch.md`](deck/besluitlens-pitch.md) | Pitch deck script (Dutch), ten slides. |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | CI: typecheck, lint, unit tests and build; then the two browser suites. |
| [`render.yaml`](render.yaml) | Render blueprint for the app. |

## Verification

Every gate assumes `npm ci` has run inside `onegov-open-algoritme-development/`.
A clone without that install fails `npm run typecheck` with `TS2307` naming the
missing package. That is a missing `node_modules`, not a code defect.

Results from a local run on 10 Dec 2026 (Node v26.10.0 locally; CI uses Node 22; browser: Playwright Chromium):

| Gate | Command | Result |
| --- | --- | --- |
| Install | `npm ci` | 433 packages, 0 vulnerabilities |
| Types | `npm run typecheck` | passes |
| Lint | `npm run lint` | passes |
| Unit / contract | `npm test` | 2395 tests in 48 files: 624 behavioural/contract tests and 1771 generated per-case id-resolution checks |
| Build | `npm run build` | passes without secrets |
| E2E, keyless | `npm run test:e2e` | 75 tests passed |
| E2E, mocked cloud | `npm run test:e2e:cloud` | 7 tests passed (every provider call mocked) |

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests and build on every
push to `main` and on every pull request. A second job runs both browser suites.

Nothing in CI or in the default test commands calls a real service. The only
live-provider check is `node scripts/smoke-cloud.mjs`; it prints `SKIP` and exits 0
when no keys are set.

## Licensing

- **Prototype code** (`src/`, `tests/`, `e2e/`, `scripts/`, build configuration):
  **Apache-2.0**. See `LICENSE` (root, a copy of the Apache-2.0 text) and
  `onegov-open-algoritme-development/LICENSE` and `NOTICE`.
- **Prototype-authored texts, templates and documentation** (this README, `docs/`,
  `deck/`, interface copy): **CC BY 4.0**. Full text in `LICENSE-TEXTS`.
- **Vendored OneGov starter** (pinned at `7fc88e3…`, in
  `onegov-open-algoritme-development/vendor/`): code Apache-2.0, texts and data CC BY 4.0.
  Reference licences are under `vendor/reference-licences/`.
- **RvIG test cases** (scenarios, rules): © RvIG 2022, **EUPL-1.2**.
- **Fonts** (via Fontsource): SIL OFL 1.1.

## Submission

- Submission text: [`docs/alkemio-submission.md`](docs/alkemio-submission.md)
- Pitch deck: [`deck/besluitlens-pitch.md`](deck/besluitlens-pitch.md)
- Release tag: `v1.0.0`
