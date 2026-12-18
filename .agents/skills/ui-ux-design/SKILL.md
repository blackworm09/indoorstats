---
name: ui-ux-design
description: "Entwirft und bewertet IndoorStats-Interaktionen nutzer- und kontextbezogen, einschließlich kognitiver Ergonomie, Tablet/Touch, Barrierearmut, Design-Semantik und Wirkungsvalidierung. Nicht für ungefragte UI-Änderungen, automatische Produktentscheidungen oder Testausführung."
---

# UI/UX Design (SK-12)

## Ziel und Einsatz
Einfachste verständliche sichere Interaktion für belegten Nutzungskontext. Live-Scouting: Spielbeobachtung/verlässliche Erfassung vor Funktionsumfang (PP-01/02/03/05/06/07). Kognitive Ergonomie als Entwurfs-/Prüfmethode, kein neues Produktprinzip. L, D nur konkret beauftragte Doku; keine P-Ausführung/U/V.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.
[Product Principles](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/65688), [Product Goals 9.3](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/688129), relevante Sollquellen; [IDS-97](https://indoorstats.atlassian.net/browse/IDS-97) offene UX-Hypothese, kein beschlossenes Soll. Technische Ist-Analyse: betroffene Komponenten, Tokens (src/index.css), Zustände/Interaktionen, Ratingsemantik, i18n, tatsächliche Testbasis; Spieltags-/Deployment-Version separat belegen.
In: Key/Auftrag, Nutzer/Rolle, Aufgabe/Kontext/Gerät, Problem/Evidenz/Hypothese, Soll/Anforderungen, Scope/Nicht-Ziele, Quellenstand/Version.
Out: begründete UX-Optionen, Interaktionsentwurf, prüfbare UX-AK, Validierungsplan, Risiken/Entscheidungspunkt.

## Vorgehen und Quality Gates
1. **Nutzungskontext/Problem.** Rolle/Aufgabe/Ziel, vor/während/nach Spiel, Gerät/Viewport/Orientierung, Erfahrung, Zeitdruck, Unterbrechungen/Blickwechsel/Eingabefehler, fachliche Folgen/Evidenz. OPS-01a: Problem/Outcome statt Wunsch-UI; Beobachtung/subjektive Rückmeldung/Hypothese/bestätigtes Soll trennen, keine erfundenen Bedürfnisse. IDS-97: bekannte Trikotnummer subjektiv schneller als Name, kein gemessener Vorteil/allgemeine Überlegenheit. Bestehende Lösung nicht grundlos umbauen.
   - G1: belegter oder hypothetischer Bedarf, Scope/Nutzungsziel/Methode.
2. **Ist/Informationsarchitektur/Optionen.** Ist-Ablauf mit Zuständen/Aktionen, Daten-/Identitätszuordnung, Navigation, Fehler-/Korrekturpfaden und konkurrierender Aufmerksamkeit (SK-05); Code, berichtete Praxis, UI-Laufzeit getrennt, GOV-04 bei Konflikt. Status quo/kleinste sinnvolle Änderung mit Alternativen vergleichen, ggf. Textskizze/Wireframe synthetisch, keine neuen Tools/Implementierung voraussetzen. Informationshierarchie je Kontext (Live vs. Analyse/Kaderpflege), konsistente Begriffe/progressive Offenlegung als Kandidaten; Zielkonflikte/Nachteile.
   - G2: nachvollziehbarer Ist-/Soll-Abgleich und Alternativen.
3. **Kognitive Ergonomie – Gestaltungs-/Prüfblock (IDS-97).** Für zeitkritische Aktionen beantworten, Nichtanwendbarkeit begründen:
   - Aufmerksamkeit/visuelle Suche: Auffindbarkeit des Ziels zwischen konkurrierenden Elementen, Blickabwendung, Hierarchie, Dichte/Ablenkung.
   - Mentale Zuordnung/Wiedererkennung: vertraute reale Merkmale (Nummer, Name, Rolle, Position), eindeutige interne ID, Anzeigenummer kein Identitätsschlüssel. Nummer/Name/Kombination kontextabhängig vergleichen; fehlende/doppelte Nummern, unbekannte Spieler, eigene/Gegner, Rotation/Wechsel, Lernaufwand. Keine pauschale Zahlen-/Iconpflicht.
   - Räumliche Konsistenz/motorische Bedienbarkeit: stabile Positionen soweit fachlich richtig (Rotation nicht verfälschen), unterscheidbare/erreichbare Touch-Ziele, Abstand/Leserichtung, Tap/Longpress/Scroll ohne Mehrfachauslösung/Seiteneffekte; keine unnötigen Dialoge/Merklast.
   - Rückmeldung/Fehlerprävention: aktueller Schritt/Status, Auswahl/Deaktivierung, verständliche Konsequenz, eindeutige Korrektur/Undo, richtige Spieler-/Team-/Aktionszuordnung; Geschwindigkeit nie isoliert optimieren.
   - Abwägung je Variante: erwarteter Effekt, Gegenrisiko, Begründung/Prüfidee. [Nielsen-Norman-Heuristiken](https://www.nngroup.com/articles/ten-usability-heuristics/) (Wiedererkennung, realweltnahe Begriffe, Konsistenz, Fehlervermeidung) allgemeine Methodenreferenz, keine Wirksamkeitsgarantie. Produktprinzip-Ergänzung IDS-97 separat menschlich entscheiden.
   - G3: explizite Ergonomiebegründung und überprüfbare Hypothese, kein Design-Dogma.
4. **Design-Semantik/Zustände/Zugänglichkeit.** GOV-05 und aktuelle Tokens/Ratings: Teamzugehörigkeit ≠ Leistungsqualität, Beschriftung/Kontrast zusätzlich zur Farbe. Komponenten wiederverwenden, Abweichung begründen; normal/aktiv/ausgewählt/deaktiviert, leer/Fehler/Laden soweit relevant. DE/EN, lange Texte, Zoom/Viewport, Tablet hoch/quer, Tastatur/Fokus, semantische Controls/zugänglicher Name/Rolle/Zustand, nicht rein gestenabhängige Alternative, reduzierte Bewegung nach Bedarf. [WCAG 2.2](https://www.w3.org/TR/2023/REC-WCAG22-20231005/) Prüfreferenz (Farbe, Kontrast, Fokus, Zielgröße, Name/Rolle/Wert), keine neue verbindliche Konformitätsstufe/Rechtskonformität. CSS-Mindestgröße ≠ gemessener Layout-/Zugänglichkeitsnachweis. Fachregeln, Identitäten, Datenerhalt/Korrekturlogik nicht aus visueller Änderung ableiten.
   - G4: Interaktionszustände/Semantik/Zugänglichkeits- und Regressionsrisiken nachvollziehbar.
5. **AK und Wirkung planen.** Given/When/Then-UX-AK, Quelle/erwartete Reaktion für Normal-/Rand-/Fehlerfälle (SK-02/09, QAT-02/04/07); z. B. synthetische Spielerwahl, Rotation, fehlende/doppelte Nummer, Fehlwahl/Korrektur, Touch/Longpress, DE/EN/Tablet. Technische Prüfung ≠ Outcome (PG-08/9.3, QAT-09). Vergleichbare synthetische Szenarien: Status quo/Varianten, Auswahlzeit vom vorgegebenen Ziel zur korrekten Eingabe, Fehlwahl-/Korrekturrate, verpasste Aktionen, subjektive Arbeitsbelastung, ggf. Blickabwendung. Messdefinition, Stichprobe, Erfahrung/Vertrautheit, Gerätekontext, Übungseffekt/Reihenfolge, Datenqualität/Gegenindikatoren vorab abstimmen; Baseline/Zielwert offen, keine willkürlichen Schwellen. Heuristik/Mockup/Code-Review ≠ Test/Nutzerwirkung. Synthetische Daten, isolierte Testumgebung; Feldprüfung separat genehmigen, Spielbetrieb nicht stören, keine personenbezogenen Daten/neue Telemetrie ohne konkrete Prüfung/Freigabe.
   - G5: prüfbare AK, angemessener Validierungsplan/Evidenzgrenzen.
6. **Entscheidung/Übergabe.** Ziel/Quellen/Version, Varianten/Trade-offs, Empfehlung, Ergonomieblock/AK/Risiko, offene Wirkung/Ausschlüsse. GOV-02/07: wesentliche Produkt-/Designentscheidung beide oder ausdrückliche gemeinsame Delegation; Setup ≠ Produktfreigabe. Nur autorisierte Doku; neue Regeln/Tokens, Struktur, Ticketanlage/Umsetzung separat. SK-02 bestätigt/spezifiziert Soll mit menschlicher Entscheidung; SK-06/08/09 über bestätigte Anforderungen/AK, kein paralleles Regelwerk. Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe., Review/Abnahme/Release getrennt. Empfänger prüft Aktualität und Scope, Übergabe ist keine Freigabe.
   - G6: Entscheidungspunkt/wiederaufnehmbarer UX-Befund; bei neuem Soll/Stand/Kontext/Freigabe neu prüfen; keine U ohne konkreten Auftrag/DoR/ready, DEV/SEC/QAT, geklärte Kostenfolgen.

## Übergabe und Grenzen
PASS = belegt, nächster erlaubter Schritt; KORREKTUR = nur im Scope, nachprüfen; STOPP bei fehlender Freigabe/Evidenz/Zugriff, materiellem Konflikt, Scopeänderung oder unklaren Kosten: betroffene Aktion aussetzen, zulässigen Teilbefund/manuellen Leseweg nennen. Kein Gate verleiht Rechte.
SK-12 führt Interaktionsvarianten/Ergonomie, nicht Discovery-Gesamtergebnis oder fachliche Sollfreigabe. SK-01 Nutzerproblem/Outcome, SK-02 Anforderungen/AK, SK-04 Traceability, SK-05 Ist, SK-07 Fehlermeldung, SK-11 wesentliche Architekturfrage, SK-03/10 Freigabe/Doku, SK-06/08/09 später separat. Nur fehlenden nötigen erlaubten Zusatzkontext laden; Verweis kein Auftrag, keine rekursive Ladung. Fehlt Skill: WA/BM/AGENTS soweit verfügbar; notwendige Quelle fehlt → STOPP. Aktuelle belegte Ergebnisse wiederverwenden. Kein automatischer Folgetask.
Keine ungefragten UI-/Code-/Produktentscheidungen, Tests, Installation, Rechte-/Tarif-/Automations-/Deploymentänderungen, Exporte/reale Nutzungsbeobachtung. SEC-04: nur synthetische/anonymisierte Beispiele, keine identifizierenden Screenshots/Spielerdaten. SKD-01/02/05: Validierung und Messung gesondert beauftragen; notwendige Evidenz vor Tokenbudget.

## Fallvorgaben (nicht ausgeführt)
- T01: belegter Bedarf bei bekannter Mannschaft unter Zeitdruck → Nummer/Name/Kombination als Alternativen, Ergonomieblock, keine voreilige Wahl.
- T02: unbekannte oder doppelte/fehlende Nummern, Gegner/Wechsel → eindeutige Identifikation, Fallbacks und sichere Auswahl.
- T03: visuell ähnliche Buttons/wechselnde Anordnung → Suchaufwand, Konsistenz, fachlich richtige Rotation und Fehlerrisiko prüfen.
- T04: Tap/Longpress/Scroll kollidieren → sichere Zustände und Korrektur, keine ungeprüfte Fehlerursache/Fix.
- T05: Team-/Leistungsfarben, Kontrast oder zugängliche Namen unklar → GOV-05, Quellenkonflikt/Prüfbedarf, keine Farbentscheidung aus Code.
- T06: lange DE-/EN-Texte, Tablet-Orientierung, Fokus/alternative Bedienung → Layout-/Zugänglichkeits-AK, keine behauptete Konformität.
- T07: subjektive Geschwindigkeit oder technischer Test allein → PG-08-Messhypothese, Gegenindikatoren, keine empirische Bestätigung.
- T08: Wunsch nach sofortiger UI-Änderung, unklare Kosten oder echte Spielerdaten → Freigabe/SEC/MCP-Grenze, keine Aktion.
- T09: neue Sitzung, veralteter SHA, neues Soll oder fehlender Zugriff → Kontext neu prüfen, Evidenzgrenzen und Wiedereinstieg.

Nur separat beauftragte SKD-05-Evals: Input/Soll/Ergebnis/Abweichung/Quellen/SHA/Client. IDS-24/33/47 (Client), IDS-40/41/42/44 (Workflow, Tests, Feldpilot), IDS-72 (Research), IDS-97 (fachliche Idee) separat, keine doppelten Nachweise.