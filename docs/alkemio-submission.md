BesluitLens is een werkend prototype (Next.js, Nederlands en Engels). Het laat zien hoe een algoritme heeft meegewerkt aan een besluit, en wat de uitleg wel en niet kan aantonen.

Repository: https://github.com/knarayanareddy/De-BesluitLens (tag v1.0.0)
Live demo: [LINK INVULLEN]
Pitchdeck (PDF): [PDF BIJVOEGEN]

## De situatie

Een ouder vraagt een paspoort aan voor het kind Mees. Dit is het fictieve voorbeeld uit de openbare testgevallen van RvIG. Mees, de ouders en de gemeente zijn verzonnen. Er is geen echt besluit genomen.

Bij de aanvraag gebruikt de gemeente de uitkomst van het gezag-algoritme: "gezag niet te bepalen". Een paspoort voor een kind heeft toestemming nodig van de ouders met gezag. Die toestemming kan de gemeente nu niet vragen, omdat de gegevens niet laten zien wie dat zijn. De brief zegt alleen dat er niet genoeg gegevens zijn. De ouder weet niet wat er mis is, of wat hij nu moet doen.

## De vraag

Hoe leggen we uit hoe een besluit tot stand kwam, als een algoritme heeft meegewerkt? De uitleg moet zo zijn dat een inwoner zonder voorkennis snapt wat er is gebeurd. Daarmee kan hij zelf kiezen of bezwaar zinvol is.

Onze aanpak: de uitleg komt uit drie bronnen. Dat zijn het registerrecord, de openbare regels en de gegevens van één geval. Elke zin moet terug te voeren zijn op één van die bronnen. Daarnaast controleert een tweede deel of het register de velden bevat die nodig zijn voor zo'n uitleg. Het maakt dan een concept-bericht voor de eigenaar van het algoritme.

Onze aanname: de uitleg hoort bij het besluit zelf, niet pas in de bezwaarfase. Dit is onze lezing van de opdracht. Die is nog niet bevestigd door de challenge owners.

## Wat al geprobeerd is

Wat er al is: een motivering in de besluitbrief zegt meestal wát er is besloten, niet welke rol een algoritme speelde. Het Algoritmeregister beschrijft algoritmes in het algemeen, niet één besluit. Chatbots van overheden (zoals Gem en de chatbot van Guichet.lu) beantwoorden algemene vragen, niet vragen over uw eigen besluit. Geen van drieën legt uit waarom een besluit voor deze persoon zo uitviel.

Wat wij probeerden en loslieten: een vaste zin die voor alle 294 testgevallen de gegevens noemt, gaf bij de niet-uitgewerkte gevallen afgekapte en soms tegenstrijdige zinnen. Die gevallen krijgen nu een eenvoudiger, eerlijker zin. Een extra AI-controle (GreenPT Metis) hebben we gemeten; die kostte goede antwoorden en staat daarom standaard uit.

Wat wij nu laten zien:

De register-check draait op twee registraties: Gezag (LARS 61781447) en Zorgtoeslag (LARS 39548375). Bij Zorgtoeslag zijn 5 velden aanwezig, 1 ontbreekt (objection_procedure), 4 vragen aandacht en 1 moet een mens lezen. Dat zijn 11 checks.

De uitleg bestaat uit vaste zinnen met twee templates. Het ene template is voor de vier uitgewerkte gevallen en Zorgtoeslag. Het andere is voor de overige 290 testgevallen en noemt alleen de regel en de verwachte uitkomst. De "waarom"-zin komt niet van een taalmodel. AI gebruiken we beperkt en zichtbaar: de optionele assistent (GreenPT, EU-endpoint, standaard uit) mag alleen antwoorden met bronnen uit het pakket; dicteren gaat via GreenPT green-s. Bij vier regels staat een eenvoudiger versie die door AI is opgesteld, met het label dat een mens die nog niet heeft gecontroleerd. Dat geldt ook voor één suggestie op de eigenaarspagina.

Vragen over de eigen zaak of over juridisch advies gaan met trefwoorden naar een mens. We gebruiken geen classificatiemodel. Op een eigen set van 30 zinnen ging dat 30 keer goed. Op een tweede set van 28 zinnen, geschreven nadat de regels klaar waren, ging 21 goed. Dat zegt niets over de betrouwbaarheid in het algemeen.

## Buiten scope

Alle personen, de gemeente en het besluit zijn fictief. Er is geen overheidssysteem uitgevoerd, zoals de BRP of een RvIG-systeem. De uitkomst is de verwachte uitkomst uit openbare testgevallen.

De register-check leest twee echte registraties. Hij kijkt alleen of velden zijn ingevuld. Hij beoordeelt de kwaliteit van de registratie niet.

Het concept-bericht aan de eigenaar is niet verstuurd. Er is geen verzendknop.

De assistent staat standaard uit. We hebben hem niet getest met inwoners. Ook hebben we nog geen test gedaan met lezers van buiten het team.

Dit is geen juridisch advies. We claimen niet dat de uitleg voldoet aan de artikelen 3:46 of 3:47 Awb, of aan een andere wet. We hebben geen contact gehad met RvIG of Dienst Toeslagen.

## Challenge owners

Challenge owners: Olaf Schoelink en Krijn de Jonge (Minbzk), Tjitske Buurman, Guido Enthoven en Willeke Klinker (ECP). Olaf Schoelink is op beide hackathon-dagen aanwezig voor vragen. Beschikbaarheid van de andere challenge owners: [INVULLEN]

Team BesluitLens: [NAMEN EN CONTACT INVULLEN]

Vragen over de hackathon: hack@govtechnl.nl
