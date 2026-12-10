# BesluitLens — pitch deck (draft for the submitter)

**Status:** draft, written 10 December 2026. Not submitted anywhere; exporting to
PDF and the Alkemio entry stay with the team (the builder does not submit or
deploy on your behalf).

**Length:** 10 slides, script ≈ 3:00 in Dutch at a calm pace. Each slide has the
text that goes on screen and the words to say. Rehearse it out loud twice and
time it.

**Rule for every screenshot you paste in:** keep the fictitious-demo banner at the
top of the page in frame, or caption the image "fictief voorbeeld". Every screen in
this app carries that banner; cropping it out would be the one dishonest thing a
screenshot could do here.

**Do not open with the test counts.** They are on slide 9, as evidence that the
claims were checked, not as the point.

---

## Slide 1 — Het probleem

**On screen**

> "Wij kunnen uw aanvraag nog niet afhandelen."

Een motivering zegt meestal wát er is besloten. Bijna nooit welke rol een
algoritme daarbij speelde.

**Te zeggen (± 20 s)**
Een inwoner krijgt een besluit en een uitleg. Die uitleg vertelt wat er is
besloten, maar niet wat het algoritme deed, welke gegevens daar ingingen en welke
regel de doorslag gaf. Dat is precies het gat dat deze challenge benoemt. Wij
hebben dat gat niet proberen te dichten met meer tekst — we hebben het poging voor
poging zichtbaar gemaakt, en één zin toegevoegd die er echt ontbrak.

---

## Slide 2 — Wat de wet vraagt, en wat een inwoner nodig heeft

**On screen**

| Awb 3:46 / 3:47 — de vragen | In het product |
| --- | --- |
| Wat is besloten? | De uitkomst, in gewone taal |
| Welke gegevens? | De gegevens zoals het voorbeeld ze stelt, met bron |
| Welke regel? | De openbare regel, en de gegenereerde "waarom"-zin |
| Wat kan ik doen? | Controleren, corrigeren, bezwaar, hulp van een mens |

**Te zeggen (± 20 s)**
Wij claimen niet dat we aan deze artikelen voldoen — dat is nergens in de app te
lezen en een test faalt als die claim terugkomt. Wat we doen is de vier vragen
achter die artikelen als navigatie neerzetten, zodat een inwoner ze kan aflopen.
Rechtsgeleerdheid is niet onze rol; vindbaarheid wel.

---

## Slide 3 — Gezag is informatie, geen besluit

**On screen**

- RvIG leidt af wie gezag heeft — dat is **informatie**, geen beslissing.
- De **gemeente** neemt het besluit (bijv. een reisdocument voor een minderjarige).
- Deze demo **voert niets uit**: geen BRP-koppeling, geen productie-algoritme, geen
  uitvoeringsspoor. De uitkomst komt uit een openbaar testgeval.

**Te zeggen (± 25 s)**
Dit onderscheid is de ruggengraat van het hele product. Als je het weglaat,
vertel je een inwoner iets wat niet waar is: dat een algoritme over hem beslist
heeft. Daarom staat op elk scherm "niet uitgevoerd", en daarom is de uitkomst
gelabeld als verwachte uitkomst uit een testgeval. Zodra je dat één keer niet
zegt, is de rest van de uitleg misleidend.

---

## Slide 4 — Live: het inwonerscherm zoals een inwoner het leest

**On screen**

Screenshot: `/nl/case/gezag-niet-te-bepalen` — **standaardmodus** (geen chips, geen
stempels, geen scenario-id). Daarnaast, kleiner: dezelfde pagina met `?demo=1`,
waar de annotaties wél staan.

**Te zeggen (± 25 s)**
Dit is wat een inwoner ziet. Geen demo-labels in de leesroute — die staan achter
`?demo=1`, voor ons als makers. Wat blijft: de band bovenaan die zegt dat dit een
fictief voorbeeld is, en het label op de brief zelf. Vier kaarten, in de volgorde
waarin een mens ze stelt: wat is er uitgekomen, waarom, wat staat niet vast, wat
kan ik doen.

---

## Slide 5 — Van registerveld naar zin

**On screen**

> "Volgens de openbare regel «…» verwacht de regel bij deze gegevens: … —
> uitkomst: … Welk gegeven precies de doorslag gaf, weten we niet; klopt er iets
> niet, vraag de gemeente het te controleren."

Voor een niet-uitgewerkt testgeval, zonder de vaste casus-tekst:

> "Dit testgeval valt onder de regel «…». Verwachte uitkomst: … Welk gegeven
> precies de doorslag gaf, weten we niet; klopt er iets niet, vraag de gemeente
> het te controleren."

Daaronder: `regel` + `gegevens` + `uitkomst` als de drie invoeren, en
`doorslaggevend gegeven` expliciet **leeg**.

**Te zeggen (± 25 s)**
Dit is de zin die er ontbrak: de *reden*. Hij wordt niet per casus geschreven maar
gegenereerd uit het pakket — regel, gegevens, uitkomst — met twee vaste templates.
Eerlijk over de reikwijdte: voor de vier uitgewerkte casussen en Zorgtoeslag noemt
de zin de regel en de gegevens waar die over gaat, per casus getoetst met een test.
Voor de overige 290 testgevallen noemt hij alleen de regel waaronder het testgeval
staat en de verwachte uitkomst. Welk gegeven de doorslag gaf, weten we niet; de zin
zegt dat hardop.

---

## Slide 6 — De eigenaarsloop: dezelfde elf checks op twee echte registraties

**On screen**

| Registratie | Aanwezig | Ontbreekt | Aandacht | Mens |
| --- | --- | --- | --- | --- |
| Gezag (LARS 61781447) | 7 | 1 (`objection_procedure`) | 2 | 1 |
| Zorgtoeslag (LARS 39548375) | 5 | 1 (`objection_procedure`) | 4 | 1 |

Beide: ongewijzigde API-respons, opgeslagen met sha256 (gecontroleerd tegen de
live API op 10 december 2026). Concept-bericht: **niet verstuurd**, geen verzendknop.

Zorgtoeslag, check R06 (moet een mens lezen) — suggestie van een taalmodel, citaat
letterlijk gecontroleerd: *"Het besluit wordt helemaal automatisch over het recht op
en hoogte van de zorgtoeslag gedaan door het algoritme."* (veld `goal`) — terwijl het
veld `decision_making_process` leeg is. Een mens moet dit bevestigen.

**Te zeggen (± 25 s)**
De check is niet "wat vindt de maker". Het zijn elf veldaanwezigheidscontroles op
een momentopname van een openbare registratie, met de datum en de hash op het
scherm. Bij Gezag is het veld `objection_procedure` leeg in het registerrecord; wij
zeggen daarmee niet dat er geen bezwaarroute is. Voor Gezag, dat informatie is en
geen besluit, kan een leeg bezwaarveld verwacht zijn. Bij Zorgtoeslag, dat een
besluit is, is hetzelfde lege veld een echt gat in het register. Daar hoort ook
"vier velden vragen aandacht; één moet een mens lezen" bij. Daaruit volgt een
concept-bericht aan het contactadres in het register zelf. Niemand heeft het
gezien, niets is verstuurd, en de vierde staat — inhoudelijk beoordeeld door een
mens — blijft "Nee". Eén ding laten we een taalmodel wél doen: bij de check die een
mens moet lezen een passage voorstellen. Die passage moet letterlijk in het register
staan, anders tonen we niets. Bij Zorgtoeslag staat er zelf dat het besluit volledig
automatisch wordt genomen — terwijl het veld over het besluitvormingsproces leeg is.

---

## Slide 7 — Hergebruik als contract

**On screen**

- **De eigenaar levert**: registratievelden, bronlinks, een contactadres.
- **Een mens schrijft**: de motivering, de afweging, de uitzondering.
- **Wij genereren**: de zin die zegt wat de regel bij deze gegevens verwacht — en
  wat niet vaststaat.
- **Wij doen niet**: de motivering verzinnen, een organisatie tekenen, iets
  versturen.

**Te zeggen (± 20 s)**
Dit is wat een andere organisatie morgen kan hergebruiken: geen kopie van ons
voorbeeld, maar de vorm. Wie een registratie heeft, krijgt de check en de
uitlegstructuur. Wie een motivering heeft, houdt hem zelf.

---

## Slide 8 — Grenzen

**On screen**

Geen audit trail · geen BRP-koppeling · geen productie-algoritme · geen
chatbot-autoriteit (een antwoord is een samenvatting, geen besluit, geen juridisch
advies, geen inzage in een dossier) · geen oordeel over de kwaliteit van een
registratie.

De assistent: standaard vaste, gecontroleerde antwoorden. AI (GreenPT, EU-endpoint)
is optioneel en mag alleen uit het pakket citeren. Vragen over uw eigen zaak of
juridisch advies gaan op trefwoorden naar een mens — vóórdat er een model aan te pas komt.
Gemeten, op trefwoorden: router 30/30 op de eigen set en 21/28 op een na afloop deels afgestemde set (geen maat voor algemene betrouwbaarheid); live AI-run 24 vragen: 14 beantwoord, 6 naar een mens, 4 geweigerd (persoonsgegevens), en de 14 antwoorden doorstonden 5 automatische controles (geen kwaliteitsoordeel; de datumregel is na de run verfijnd: 12 → 14 van 14). Een extra Metis-controle is gemeten en staat standaard uit.

Wat productie nodig heeft: een echte koppeling met het dossier en een
LDV-vormig log — dat is bouwwerk, geen demo-werk.

**Te zeggen (± 20 s)**
Alles wat hier staat, staat ook in de app, op de plek waar het relevant is. Wij
hebben de grenzen niet in een disclaimer gestopt maar in de interface: bij de
uitkomst, bij de chat, bij de eigenaarscheck.

---

## Slide 9 — Wat we niet deden, en wat we als eerste zouden testen

**On screen**

**Niet gedaan** (bewust): test met inwoners en buitenlezers (W9).

**Wel gedaan en gemeten**: export van een provenance-spoor per casus als JSON met
content-hash (`/api/trace/[slug]`), before/after van één registergat (W6),
624 gedrags-/contracttests plus 1771 gegenereerde integriteitscontroles, 75
browsertests zonder sleutels, 7 met alle providers gemockt, build
zonder secrets, automatische QA (toetsenbord, print, Engelse pagina's). CI draait typecheck, lint, tests, build en beide browsersuites bij elke push.

**Als eerste te testen met echte inwoners**: begrijpt iemand na de vier kaarten
*waarom* de uitkomst verwacht wordt — en weet hij daarna wat hij kan doen?

**Te zeggen (± 25 s)**
We zijn niet klaar. De eenvoudiger-woorden-versies van de regels zijn door AI
opgesteld en staan als concept gelabeld; een mens moet ze nog lezen. Het
eerstvolgende is een test met echte inwoners. Wat we niet weten is of dit werkt voor iemand die het
besluit echt in de bus kreeg; dat is de test die je met vijf inwoners doet, niet
met nog een feature.

---

## Slide 10 — Vraag

**On screen**

Repo: `github.com/knarayanareddy/De-BesluitLens` · tag `v1.0.0`
Demo: (link) · Deck: dit document

**Onze vraag:** geef ons één registratie en één echte motivering, en wij laten
zien wat de inwoner leest — en wat er in het register moet staan om dat eerlijk
te kunnen zeggen.

**Te zeggen (± 15 s)**
Wij vragen geen mandaat om te publiceren. Wij vragen één echte casus, zodat we de
uitleg naast het besluit kunnen leggen en kunnen laten zien waar de grens van ons
werk ligt: bij de motivering die een mens moet schrijven.

---

## Voorbereiding (niet op de slides)

- **Duur:** 3:00. Bij 2:30 schrap je slide 7 en de laatste zin van slide 9.
- **Vragen die komen:** "Is dit juridisch advies?" → nee, en dat staat in de app
  met een test erachter. "Draait het echte algoritme?" → nee, nooit, en dat staat
  op elk scherm. "Waarom niet alle 294 testgevallen?" → dat is een rules engine,
  geen uitleg; zie slide 9.
- **Niet zeggen:** "voldoet aan 3:46", "is juridisch dekkend", "gegarandeerd".
  Een test faalt erop, en de jury mag weten dat die test bestaat.
