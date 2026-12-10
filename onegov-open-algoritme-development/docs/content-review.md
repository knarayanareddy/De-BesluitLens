# Content review sheet — the four curated evidence packages

Claim-by-claim review status for every curated case, generated from `GET /api/evidence/<slug>`
(the same API the UI renders) on 2026-12-07. **Nothing on this sheet has been reviewed by a domain
or legal expert** — every claim carries `reviewer: null`; the sheet exists to publish exactly that.

## How to read this sheet

| Column | Meaning |
|---|---|
| **Fixture check** | Whether the claim's quoted file/line and text are asserted against the hash-pinned `vendor/onegov3-open-algoritme/data/rvig-gezag/scenarios.json` by the automated suite (`tests/source-links.test.ts`, `tests/evidence.test.ts`). ✅ = the link and text equality pass in CI; — = the claim is not fixture-derived (locally authored). |
| **Claim review** | The claim's own `reviewStatus` from the package: `not_reviewed` or `needs_domain_review`. `needs_domain_review` marks claims a domain/legal expert must confirm before any real use. |
| **Links** | Typed links with their verb: `documents` (source of record), `supports` (backs the claim), `contradicts` (tension), `derived_from`, and `unknown` = **not established** (the target is genuinely unavailable — e.g. no execution trace exists). |

Source locations such as `features/specs/gezag-meerderjarige/meerderjarige-rni.feature:18` are
upstream RvIG files (EUPL-1.2, © 2022) that were **not** vendored; the line references are verified
against the pinned fixture's `source.file`/`source.line` and given-step lines by
`tests/source-links.test.ts`. Vendor integrity (sha256 of `scenarios.json`) is asserted in
`tests/evidence.test.ts`.

## gezag-niet-te-bepalen — fixture `gezag-meerderjarige/meerderjarige-rni:18`

Headline: Passport for Mees: the data are not enough

| Claim | Type | Claim text (EN) | Basis | Fixture check | Claim review | Links |
|---|---|---|---|---|---|---|
| `claim-outcome-0` | outcome | The test case expects this outcome: gezag cannot be determined (gezag niet te bepalen). The data in the BRP do not show who holds gezag over Mees. That does not mean nobody holds gezag. | fixture_expectation | outcome text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-fixture`; `documents` → is the source of record for `rule-0`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-facts` | facts | The test case lists 11 data items. These are facts as stated in the test case: not verified, and not established as decisive. | fixture_expectation | source steps == fixture (tested) | **not_reviewed** | `supports` → backs `fact-1`; `supports` → backs `fact-2`; `supports` → backs `fact-4`; `supports` → backs `fact-5`; `supports` → backs `fact-6`; `supports` → backs `fact-8`; `supports` → backs `fact-9`; `supports` → backs `fact-10`; `supports` → backs `fact-11`; `supports` → backs `fact-12`; `supports` → backs `fact-13` |
| `claim-rule` | rule | The public specification contains the rule shown below for this example. A rule label is not proof that the rule was executed. | public_statement | rule text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-rule`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-role` | algorithm_role | The algorithm ‘De informatievraag Gezag in de BRP API Personen’ of the government (Rijksdienst voor Identiteitsgegevens) determines who holds gezag. It does so with fixed, public rules and data from the Basisregistratie Personen (BRP). The algorithm does not take a decision itself. The decision itself is taken by an administrative body, such as a municipality. | public_statement | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-register` |
| `claim-consequence` | consequence | In the fictional example this means for the application: We therefore cannot establish who has to give consent. In this fictional example we would ask you for additional information. What a real request requires must be confirmed by the responsible organisation. | fictional_example | — (locally authored) | **needs_domain_review** | `derived_from` → derived from `src-decision`; `documents` → is the source of record for `src-law` |
| `claim-register` | register | The register describes this algorithm in general. It does not name the decisions the outcome is used for (R06) and describes no route for residents (R08). The link to this case comes from the example, not from the register. | local_check | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-check`; `documents` → is the source of record for `src-register` |
| `claim-boundary` | boundary | This is a public test output, not a decision by a municipality. No decision was taken, no BRP was consulted and no legal result was calculated. | boundary | — (locally authored) | **not_reviewed** | `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-t-rni-residence` | tension | The explanation attached to the outcome says the child does not live in the Netherlands. The test case's facts only mention RNI registration (and that the child was born in the Netherlands and never emigrated), not residence itself. The rule in the specification names RNI registration and an age under 18 as the reason. We do not resolve this or fill the gap: a substantive assessment belongs with a domain expert. | not_established | — (locally authored) | **needs_domain_review** | `contradicts` → tensions with `claim-outcome-0`; `contradicts` → tensions with `claim-facts`; `contradicts` → tensions with `claim-rule` |

Summary: 8 claims — 4 need domain review, 4 not reviewed, 0 domain-reviewed.

## gezamenlijk-ouderlijk-gezag — fixture `twee-ouders-met-relatie:19`

Headline: Passport for Bert: consent from two parents

| Claim | Type | Claim text (EN) | Basis | Fixture check | Claim review | Links |
|---|---|---|---|---|---|---|
| `claim-outcome-0` | outcome | The test case expects this outcome: joint parental authority (gezamenlijk ouderlijk gezag). Gerda and Aart share gezag over Bert. | fixture_expectation | outcome text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-fixture`; `documents` → is the source of record for `rule-0`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-facts` | facts | The test case lists 6 data items. These are facts as stated in the test case: not verified, and not established as decisive. | fixture_expectation | source steps == fixture (tested) | **not_reviewed** | `supports` → backs `fact-1`; `supports` → backs `fact-3`; `supports` → backs `fact-5`; `supports` → backs `fact-6`; `supports` → backs `fact-7`; `supports` → backs `fact-8` |
| `claim-rule` | rule | The public specification contains the rule shown below for this example. A rule label is not proof that the rule was executed. | public_statement | rule text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-rule`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-role` | algorithm_role | The algorithm ‘De informatievraag Gezag in de BRP API Personen’ of the government (Rijksdienst voor Identiteitsgegevens) determines who holds gezag. It does so with fixed, public rules and data from the Basisregistratie Personen (BRP). The algorithm does not take a decision itself. The decision itself is taken by an administrative body, such as a municipality. | public_statement | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-register` |
| `claim-consequence` | consequence | In the fictional example this means for the application: We therefore need consent from Gerda and Aart. | fictional_example | — (locally authored) | **needs_domain_review** | `derived_from` → derived from `src-decision`; `documents` → is the source of record for `src-law` |
| `claim-register` | register | The register describes this algorithm in general. It does not name the decisions the outcome is used for (R06) and describes no route for residents (R08). The link to this case comes from the example, not from the register. | local_check | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-check`; `documents` → is the source of record for `src-register` |
| `claim-boundary` | boundary | This is a public test output, not a decision by a municipality. No decision was taken, no BRP was consulted and no legal result was calculated. | boundary | — (locally authored) | **not_reviewed** | `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |

Summary: 7 claims — 3 need domain review, 4 not reviewed, 0 domain-reviewed.

## voogdij-derde — fixture `gerechtelijke-uitspraak:99`

Headline: Passport for Bert: gezag does not lie with the parents

| Claim | Type | Claim text (EN) | Basis | Fixture check | Claim review | Links |
|---|---|---|---|---|---|---|
| `claim-outcome-0` | outcome | The test case expects this outcome: guardianship (voogdij). Gezag over Bert lies with a guardian. | fixture_expectation | outcome text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-fixture`; `documents` → is the source of record for `rule-0`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-facts` | facts | The test case lists 4 data items. These are facts as stated in the test case: not verified, and not established as decisive. | fixture_expectation | source steps == fixture (tested) | **not_reviewed** | `supports` → backs `fact-1`; `supports` → backs `fact-3`; `supports` → backs `fact-4`; `supports` → backs `fact-5` |
| `claim-rule` | rule | The public specification contains the rule shown below for this example. A rule label is not proof that the rule was executed. | public_statement | rule text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-rule`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-role` | algorithm_role | The algorithm ‘De informatievraag Gezag in de BRP API Personen’ of the government (Rijksdienst voor Identiteitsgegevens) determines who holds gezag. It does so with fixed, public rules and data from the Basisregistratie Personen (BRP). The algorithm does not take a decision itself. The decision itself is taken by an administrative body, such as a municipality. | public_statement | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-register` |
| `claim-consequence` | consequence | In the fictional example this means for the application: We therefore need consent from a guardian. | fictional_example | — (locally authored) | **needs_domain_review** | `derived_from` → derived from `src-decision`; `documents` → is the source of record for `src-law` |
| `claim-register` | register | The register describes this algorithm in general. It does not name the decisions the outcome is used for (R06) and describes no route for residents (R08). The link to this case comes from the example, not from the register. | local_check | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-check`; `documents` → is the source of record for `src-register` |
| `claim-boundary` | boundary | This is a public test output, not a decision by a municipality. No decision was taken, no BRP was consulted and no legal result was calculated. | boundary | — (locally authored) | **not_reviewed** | `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |

Summary: 7 claims — 3 need domain review, 4 not reviewed, 0 domain-reviewed.

## meerdere-uitkomsten — fixture `gezag-meerderjarige/gezag-bij-overlijden:30`

Headline: One question, three outcomes: gezag over three children

| Claim | Type | Claim text (EN) | Basis | Fixture check | Claim review | Links |
|---|---|---|---|---|---|---|
| `claim-outcome-0` | outcome | The test case expects this outcome: single-parent authority (eenhoofdig ouderlijk gezag). Hendrik alone holds gezag over Laura. | fixture_expectation | outcome text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-fixture`; `documents` → is the source of record for `rule-0`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-outcome-1` | outcome | The test case expects this outcome: single-parent authority (eenhoofdig ouderlijk gezag). Hendrik alone holds gezag over Arjan. | fixture_expectation | outcome text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-fixture`; `documents` → is the source of record for `rule-0`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-outcome-2` | outcome | The test case expects this outcome: single-parent authority (eenhoofdig ouderlijk gezag). Hendrik alone holds gezag over Jan. | fixture_expectation | outcome text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-fixture`; `documents` → is the source of record for `rule-0`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-multi` | uncertainty | This test case has 3 outcomes. All 3 are shown; none of them is ‘the’ outcome. | fixture_expectation | — (locally authored) | **not_reviewed** | `supports` → backs `claim-outcome-0`; `supports` → backs `claim-outcome-1`; `supports` → backs `claim-outcome-2` |
| `claim-facts` | facts | The test case lists 13 data items. These are facts as stated in the test case: not verified, and not established as decisive. | fixture_expectation | source steps == fixture (tested) | **not_reviewed** | `supports` → backs `fact-1`; `supports` → backs `fact-3`; `supports` → backs `fact-4`; `supports` → backs `fact-5`; `supports` → backs `fact-6`; `supports` → backs `fact-8`; `supports` → backs `fact-9`; `supports` → backs `fact-10`; `supports` → backs `fact-11`; `supports` → backs `fact-13`; `supports` → backs `fact-14`; `supports` → backs `fact-15`; `supports` → backs `fact-16` |
| `claim-rule` | rule | The public specification contains the rule shown below for this example. A rule label is not proof that the rule was executed. | public_statement | rule text == fixture (tested) | **needs_domain_review** | `derived_from` → derived from `src-rule`; `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |
| `claim-role` | algorithm_role | The algorithm ‘De informatievraag Gezag in de BRP API Personen’ of the government (Rijksdienst voor Identiteitsgegevens) determines who holds gezag. It does so with fixed, public rules and data from the Basisregistratie Personen (BRP). The algorithm does not take a decision itself. The decision itself is taken by an administrative body, such as a municipality. | public_statement | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-register` |
| `claim-register` | register | The register describes this algorithm in general. It does not name the decisions the outcome is used for (R06) and describes no route for residents (R08). The link to this case comes from the example, not from the register. | local_check | — (locally authored) | **not_reviewed** | `derived_from` → derived from `src-check`; `documents` → is the source of record for `src-register` |
| `claim-boundary` | boundary | This is a public test output, not a decision by a municipality. No decision was taken, no BRP was consulted and no legal result was calculated. | boundary | — (locally authored) | **not_reviewed** | `unknown` → NOT ESTABLISHED (target unavailable) `src-execution` |

Summary: 9 claims — 4 need domain review, 5 not reviewed, 0 domain-reviewed.

## Publishing stance

- Untranslated material in non-curated packages is labelled "Original Dutch source text — not yet translated" in the UI (P1-8).
- `unknown` links are shown to users as *not established*; no claim is presented as verified.
- This sheet must be regenerated whenever a curated claim changes; `tests/source-links.test.ts` keeps the links and file/line references honest.
