# Interviewprep: ROI-calculator

## 10 verwachte vragen
1. **Wat doet het en waarom?** Het rekent een businesscase voor automatisering door, en maakt onderscheid tussen vrijgekomen capaciteit en echte kostenbesparing.
2. **Wat is de realisatiefactor?** Het deel van de bespaarde uren dat echt geld oplevert (minder ingehuurde uren, geen overwerk, vermeden aanname). Anders is het capaciteitswinst.
3. **Hoe is de terugverdientijd berekend?** Implementatiekosten / netto jaarbaten × 12. Bij netto ≤ 0 is er geen terugverdientijd (null).
4. **Wat is ROI hier?** (Totale baten − totale kosten) / totale kosten over de horizon.
5. **Wat is break-even?** Het besparingspercentage waarbij het nettoresultaat 0 is; boven 100% is het onhaalbaar (null).
6. **Waarom drie scenario's?** Omdat invoer onzeker is; de factoren staan in `SCENARIO_FACTORS` en zijn aannames, geen metingen.
7. **Wat toont de gevoeligheidsanalyse?** Elke invoer beweegt over een eigen realistische bandbreedte (bijv. realisatiefactor 0,4×–1,6×, AI-kosten 0,5×–3×). Zo zie je welke aanname het resultaat het meest beïnvloedt. Met een vaste ±20% zijn alle vermenigvuldigende invoeren precies even belangrijk, dat zegt niets. De bandbreedtes zijn mijn inschatting, geen meting.
8. **Waarom rekenlogica los van de UI?** Testbaar, uitlegbaar, herbruikbaar (bijv. in de website).
9. **Wat zijn de beperkingen?** Lineair model, geen contante waarde, geen opstartfase, immateriële baten ontbreken.
10. **Wat zou je als volgende stap doen?** NPV, deelbare URL, PDF-export.

## Moet je zelf kunnen demonstreren en uitleggen
- Eén berekening met de hand narekenen (zie testcase `base` in `tests/roi.test.ts`)
- Waarom 22 tests: randgevallen (nul kosten, onhaalbare break-even, negatieve baten)
- Verschil tussen capaciteitswinst en kostenbesparing
- Waarom de balken verschillen: de bandbreedtes per invoer en waarom ik die zo koos (`SENSITIVITY_RANGES`)
- Invoer in minuten per taak: delen door 60 in `calculateRoi`
- CI/CD: wat `ci.yml` en `deploy.yml` doen

---

# Interviewprep: Automation Opportunity Scanner

## 8 verwachte vragen
1. **Waarom opbrengst/inspanning (impact/effort) en niet alleen ROI?** ROI sorteert op één getal en verbergt de afweging. De PICK-grafiek toont twee dimensies: wat levert het op (netto jaarvoordeel) en wat kost het aan inspanning (50% implementatiekosten, 50% complexiteit uit vijf haalbaarheidsscores). Daaruit komen vier beslissingen: Implement, Challenge, Possible, Kill. De gewichten (50/50) zijn mijn aanname, niet gekalibreerd op echte projecten.
2. **Waarom mediaan en niet gemiddelde?** Procestijden zijn scheef verdeeld: één taak van 38 minuten tussen taken van 5 minuten trekt het gemiddelde omhoog. De mediaan is robuust. Dezelfde logica geldt voor de drempels van de PICK-grafiek: standaard de mediaan van de portefeuille, zodat één groot proces ze niet verschuift. Je kunt ze aanpassen.
3. **Hoe ga je om met uitschieters?** Met de 1,5×IQR-regel (Tukey) markeer ik ze, ik verwijder ze nooit stilletjes. De gebruiker ziet ze en kan ze weer meenemen. Daarna volgt het oordeel: is het een fout in de meting of een echte uitzondering die de automatisering moet kunnen afhandelen?
4. **Wat doe je bij grote spreiding?** Variatiecoëfficiënt (standaarddeviatie gedeeld door gemiddelde) boven 0,30 betekent: er is geen standaardmanier van werken. Dan krijgt het proces de vlag "standardise first": eerst standaardiseren, dan automatiseren. Onder de 5 metingen krijgt het label "indicatief". De 0,30 is een vuistregel, geen wet.
5. **Waarom staat de API-sleutel niet in de browser?** Alles wat in de browser draait kan iedereen uitlezen (DevTools, bundle). Een sleutel hoort op een server of lokale proxy die hem uit `.env` leest. In deze tool werkt de assistent in demo-modus zonder sleutel; de live-modus is gedocumenteerd maar niet gebouwd.
6. **Waarom schat de AI geen tijden of bedragen?** Een taalmodel verzint plausibele getallen. Die zouden de business case besmetten met schijnzekerheid. De assistent stelt alleen vragen, stelt haalbaarheidsscores voor met een reden, en zegt wat gemeten moet worden. Alle getallen komen van metingen of expliciete aannames van de gebruiker. Elke AI-uitvoer moet bovendien door een schema, anders naar handmatige controle.
7. **Hoe zet je dit in bij een klant?** Stap 1: processen inventariseren met de klant (workshop). Stap 2: een week à twee weken echte metingen per kandidaat (minimaal 5 cases). Stap 3: haalbaarheid samen scoren. Stap 4: PICK-grafiek en roadmap bespreken, drempels samen vaststellen. Stap 5: het eenpagina-rapport als besluitdocument. Het is een gespreksinstrument, geen waarheidsmachine.
8. **Waarom zit iets met 5 jaar terugverdientijd niet in je aanbeveling?** De horizon is 3 jaar (36 maanden). Een proces met een terugverdientijd van ~60 maanden (Service request dispatching in de demo) verdient zichzelf binnen de horizon niet terug, ook al zit het in het kwadrant Challenge. De aanbeveling rangschikt op kwadrant, dan snelste terugverdientijd, dan opbrengst per inspanning, en sluit uit wat buiten de horizon valt. In het rapport staat het onder "Not recommended now" met de reden, dus de uitsluiting is zichtbaar en betwistbaar.

## Moet je zelf kunnen demonstreren en uitleggen
- De formules: impact, effort, complexiteit (`src/portfolio.ts`), CV en kwartielen (`src/baseline.ts`) met de hand narekenen
- Waarom een uitschieter wordt gemarkeerd en niet verwijderd, en hoe je hem weer meeneemt in de editor
- De PICK-grafiek: wat de kwadranten betekenen, waar de drempels vandaan komen, wat de gestippelde ring is
- Click-to-filter, hover-highlight, tour, what-if en URL-state live laten zien
- Waarom het rapport Service request dispatching uitsluit (horizonregel) en waar dat in de code staat (`src/report.ts`, `exclusionReason`)
- Het verschil tussen *actual*, *allocated* en *assumption* in `docs/data-dictionary.md`
- Waarom de demodata fictief en gezaaid is (reproduceerbaar), en dat het geen klantdata is
- Wat de unit-tests en de e2e-tests elk dekken (en wat niet)
