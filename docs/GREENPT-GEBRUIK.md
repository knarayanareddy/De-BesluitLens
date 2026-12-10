# GreenPT-gebruik in BesluitLens

Datum: 10 december 2026. Bronnen: de repository `onegov-open-algoritme-development` en de GreenPT-documentatie, opgehaald op 2026-12-10. Waar iets niet te controleren was, staat "onverifieerbaar hier".

## 1. Wat is nu aangesloten

| Functie | GreenPT-onderdeel | Standaard | Bron |
|---|---|---|---|
| AI-antwoorden (chat) | `POST https://api.greenpt.ai/v1/chat/completions`, model `glm-5.3` | Aan zodra `GREENPT_API_KEY` is gezet | `cloud.ts`: `greenptConfig`, `greenptChat` |
| Dicteren (spraak naar tekst) | `POST /v1/listen`, model `green-s`, taal altijd meegegeven | GreenPT; OpenRouter alleen als fallback | `cloud.ts`: `greenptTranscribe`, `sttProvider`; `api/companion/transcribe/route.ts` |
| Metis-routering en steuncontrole | `POST /v1/systemone` | **Uit** (opt-in) | `metis.ts`: `metisFlag`; `api/companion/ai/route.ts` |

Niet gebruikt: embeddings, reranker, OCR of vision. Voorlezen loopt via OpenRouter/Fish Audio of de browser; GreenPT levert in de app geen TTS (`cloud.ts` kop; README).

**Chat-instellingen.** `reasoning_effort` is standaard `low`, `max_tokens` 1500, timeout 15 s. Bij HTTP 400 volgt één nieuwe poging zonder dat veld (`greenptChat`). Volgens de docs accepteert glm-5.3 `none` t/m `high`, en redeneertokens tellen mee als outputtokens ([reasoning](https://docs.greenpt.ai/reasoning), [pricing](https://docs.greenpt.ai/pricing)). De docs zeggen niet of `low` en `high` bij glm-5.3 verschillen: onverifieerbaar hier.

**Metis** geeft kansverdelingen en geen tekst ([systemone](https://docs.greenpt.ai/systemone)). De app gebruikt het om een vraag naar een mens door te sturen en om een antwoord af te wijzen dat de bronnen niet dekken (`metis.ts` kop). Het staat uit, omdat de eval (zie 4) meer goede antwoorden blokkeerde dan slechte vond.

## 2. Welke data verlaat de app

- **Chat:** de vraag (max. 500 tekens) plus het evidence-pakket van die casus. De bewoner krijgt geen reviewer-tegenstrijdigheden mee (`api/companion/ai/route.ts`; `reviewer-mode.ts`: `buildReviewerAiRequest`).
- **Dicteren:** de opname, max. 1 MB per verzoek. De duur wordt op de server niet gecontroleerd (`transcribe/route.ts`).
- **Toestemming:** elke functie toont eerst een venster met de provider en wat er verstuurd wordt (README, "Cloud voice and GreenPT chat").
- **Wat de app bewaart:** niets. Geen logs van vragen, antwoorden, audio of transcripten; geen database; limieten staan in het geheugen (README; `cloud.ts` kop).
- **Let op:** namen en vrije tekst worden niet automatisch gefilterd. Alleen BSN-achtige invoer wordt geweigerd (`looksLikeIdentifier`).

**Wat GreenPT zelf meldt** (geraadpleegd 2026-12-10):
- Prompts worden verwerkt in de regio van het endpoint dat je aanroept ([locaties](https://docs.greenpt.ai/privacy/locations)).
- EU is de standaard. Inferentie draait bij Scaleway (Parijs) en subverwerkers in Finland en Duitsland ([processors](https://docs.greenpt.ai/privacy/processor)).
- Spraak draait op Deepgram-modellen die GreenPT zelf host bij Scaleway. Audio wordt na transcriptie weggegooid en verlaat de EER niet. Deepgram Inc. is geen subverwerker ([processors](https://docs.greenpt.ai/privacy/processor)).
- De EU-subverwerkers hebben volgens de tabel "no training on your data". Dat is GreenPT's eigen bewering; hier niet onafhankelijk gecontroleerd.
- Het US-endpoint wordt door de app niet aangeroepen.
- De OpenRouter-fallback voor dicteren en voorlezen is **niet gegarandeerd in de EU** (README).

## 3. Gebruik bij de bouw (offline)

Deze scripts draaien niet in de app. Zonder sleutel printen ze `SKIP` en laten ze de uitvoerbestanden ongemoeid.

| Script | Resultaat | Status |
|---|---|---|
| `draft-plain-rules.mjs` | 4 plain-language regelteksten (glm-5.3, 2026-12-09). Twee daarvan zijn daarna door een AI-agent herschreven. | `humanReviewed: false`. Niet door een mens nagekeken. |
| `draft-owner-suggestions.mjs` | Suggesties voor check R06 bij twee registerrecords. Alleen de Zorgtoeslag-suggestie heeft een citaat dat letterlijk in het veld staat (`quoteVerified: true`). De Gezag-suggestie is `unclear`. | `humanConfirmed: false` |

Het citaat wordt mechanisch gecontroleerd. Staat het niet letterlijk in het veld, dan wordt de suggestie `unclear` en verdwijnt de tekst.

## 4. Meting

| Run | Datum | Vragen | Uitkomst |
|---|---|---|---|
| `ai-eval.json` (glm-5.3) | 2026-12-09 | 24 | 14 beantwoord, 6 doorgestuurd, 4 geweigerd. Routering 24/24 zoals verwacht. Alle 14 antwoorden halen de automatische checks. |
| `ai-eval-metis.json` (met Metis) | 2026-12-10 | 24 | 9 beantwoord, 9 doorgestuurd, 4 geweigerd, 2 afgewezen door de steuncontrole. Routering 21/24: 2 valse afwijzingen (nl-03, en-03) en 3 extra doorverwijzingen (nl-06, nl-07, en-07). |
| Routering, nieuwe formuleringen | n.v.t. | 28 | Eerste meting 17/28; na aanscherping 21/28 (`eval-cases-heldout.ts`, `dict/nl.ts`). |

Eerlijkheidsnotities:
- **Datumregel na de run aangescherpt.** Een datum die letterlijk in een geciteerde claim staat, telt niet meer als fout. De check ging daardoor van 12 naar 14 van 14. De antwoorden zijn offline opnieuw gescoord, niet opnieuw opgevraagd (`ai-eval.json` note; `en.ts`: `aiEvalRecheck`).
- **Lexicale overlap is geen bewijs.** De steuncheck telt gedeelde woorden. Dat bewijst niet dat een antwoord uit de claim volgt (`eval-ai.mjs` kop).
- **Het Metis-oordeel is van een agent, niet van een mens** (`eval-ai.mjs`: `JUDGEMENTS`, `judgedBy`).
- **De 21/28 is geen zuivere held-out meting meer**: de zinnen zijn na het bijstellen van de regels toegevoegd.
- **Live-test 2026-12-10:** tijdens die test slaagden chat NL/EN en dictatie (wav én webm, exacte transcriptie); voorlezen via OpenRouter is overgeslagen omdat er geen OpenRouter-sleutel was. De live chat- en STT-resultaten zijn vastgelegd in het log van die dag; ze zijn niet in de repository opgeslagen als herhaalbare test.

## 5. Kosten (ter info)

Volgens de [prijspagina](https://docs.greenpt.ai/pricing), EU, in EUR excl. btw: glm-5.3 kost €1,10 input en €4,40 output per miljoen tokens. `green-s` kost €0,23 per audiouur (batch). De extra's zijn tijdelijk gratis. De Metis-prijs staat niet op die pagina: onverifieerbaar hier.

De app begrenst de output. 1500 tokens × €4,40 per miljoen is maximaal €0,0066 per antwoord. De inputkosten hangen af van het evidence-pakket en zijn niet gemeten. GreenPT begrenst verder op 600 verzoeken per 5 minuten per account, gedeeld over alle endpoints ([audio](https://docs.greenpt.ai/audio-prerecorded)).

## 6. Waarom dit past

De AI formuleert alleen binnen een begrensd pakket, met bronnen. AI-concepten zijn gelabeld en worden door een mens bevestigd. Geen model bepaalt een recht of neemt een besluit.

| Gebruik | Data | Waarborg | Inspanning | Criterium |
|---|---|---|---|---|
| AI-antwoord op een vraag | vraag + evidence-pakket | toestemming, BSN-weigering, citatie-check, limieten | middel | uitlegbaarheid |
| Dicteren | audio ≤ 1 MB | toestemming, bewerkbare tekst, niets opgeslagen | laag | toegankelijkheid |
| Metis-routering (opt-in) | vraag | alleen doorsturen of afwijzen, fail-closed | laag | menselijke regie |
| Plain-language concepten | publieke regeltekst | woord- en getalcheck, `humanReviewed: false` | laag | transparantie |
| R06-suggestie | registerveld | citaat moet letterlijk voorkomen | laag | registratie-terugkoppeling |

De criteria zijn die uit het README; de challenge-criteria staan in `vendor/onegov3-open-algoritme/docs/judging-criteria.md`.

## 7. Wat we hierna zouden doen, en wat niet

**Volgende stap:** Metis pas aanzetten na een betere eval met menselijke beoordeling. Daarna meer taalvarianten.

**Bewust niet gedaan** (niet aanwezig in de gelezen code):
- geen RAG, embeddings of reranker;
- geen OCR of vision;
- geen beslismodel.
