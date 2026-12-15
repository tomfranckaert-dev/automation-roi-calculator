# Interviewprep: ROI-calculator

## 10 verwachte vragen
1. **Wat doet het en waarom?** Het rekent een businesscase voor automatisering door, en maakt onderscheid tussen vrijgekomen capaciteit en echte kostenbesparing.
2. **Wat is de realisatiefactor?** Het deel van de bespaarde uren dat echt geld oplevert (minder ingehuurde uren, geen overwerk, vermeden aanname). Anders is het capaciteitswinst.
3. **Hoe is de terugverdientijd berekend?** Implementatiekosten / netto jaarbaten × 12. Bij netto ≤ 0 is er geen terugverdientijd (null).
4. **Wat is ROI hier?** (Totale baten − totale kosten) / totale kosten over de horizon.
5. **Wat is break-even?** Het besparingspercentage waarbij het nettoresultaat 0 is; boven 100% is het onhaalbaar (null).
6. **Waarom drie scenario's?** Omdat invoer onzeker is; de factoren staan in `SCENARIO_FACTORS` en zijn aannames, geen metingen.
7. **Wat toont de gevoeligheidsanalyse?** Elke invoer ±20%: welke aanname het resultaat het meest beïnvloedt.
8. **Waarom rekenlogica los van de UI?** Testbaar, uitlegbaar, herbruikbaar (bijv. in de website).
9. **Wat zijn de beperkingen?** Lineair model, geen contante waarde, geen opstartfase, immateriële baten ontbreken.
10. **Wat zou je als volgende stap doen?** NPV, deelbare URL, PDF-export.

## Moet je zelf kunnen demonstreren en uitleggen
- Eén berekening met de hand narekenen (zie testcase `base` in `tests/roi.test.ts`)
- Waarom 17 tests: randgevallen (nul kosten, onhaalbare break-even, negatieve baten)
- Verschil tussen capaciteitswinst en kostenbesparing
- CI/CD: wat `ci.yml` en `deploy.yml` doen
