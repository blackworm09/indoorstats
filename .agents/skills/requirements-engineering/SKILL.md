---
name: requirements-engineering
description: "Leitet IndoorStats-Anforderungen, fachliche Regeln, Scope und prüfbare AK aus belegten Quellen her. Für Spezifikation und Refinement; nicht für eigenständige Discovery, Produktfreigabe, Programmierung oder Testausführung."
---

# Requirements Engineering (SK-02)

## Ziel und Einsatz
Eindeutiges, notwendiges, prüfbares Soll für abgrenzbaren Auftrag. L = Analyse/Entwurf, D nur beauftragte Spezifikations-/Referenzpflege. Spezifikation ≠ Arbeitsfreigabe, keine P-Ausführung/U/V.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.
[Requirements Engineering](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/655415) (EPIC-TRANSFER), [Domain Model](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/491540), Product Definition (P/UN/PG/BG, PP/PS, SC/FS/NG), Themes, Solution Discovery (IM-R1/K-Kandidaten), Prozess/Gap/Research, [Product Goals 9.3](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/688129) (OUT-R1); Abschnittsstatus/Version prüfen.
In: Key, belegter Problem-/Nutzerbezug, Ziel oder Enabler-Zweck, fachliche IDs, Optionen, Regeln, Ist/Gap, Scope/Ausschlüsse, Abhängigkeiten, Qualitätsanforderungen, offene Entscheidungen.
Out: Anforderungsentwurf mit Soll/Scope/AK, Quellen/Status, Risiken/Abhängigkeiten, Validierungsbedarf/DoR-Befund. Confluence fachliche Definition, Jira konkrete Delivery-Anforderung, GitHub technische Evidenz; keine doppelte Liste.

## Vorgehen und Quality Gates
1. **Auftrag/Herleitung.** Jira-Vorgänge/Referenzen/Freigabe prüfen, keine Duplikate. OPS-01a: Nutzer/Situation, Problem, Evidenz/Hypothese/Outcome; Enabler Zweck/Abhängigkeit. Geeignete P/UN/PG/TH/Scope-/IM-R1-Bezüge übernehmen, keine künstliche Kette. Fehlende Discovery an SK-01/autorisierten Klärungsvorgang übergeben, nicht beginnen.
   - G1: Auftrag/Herleitung eindeutig, offene Fragen benannt.
2. **Soll/Restumfang.** Regeln, Ist/Gap, Alternativen prüfen; freigegebenes Soll, Entwurf, Code-Ist, Feldbeobachtung trennen. K-Kürzel vorläufig, keine Epic-/Lieferfreigabe. Business Requirements (Bedarf), Functional Requirements (beobachtbares Verhalten), Non-Functional Requirements (Qualität/Randbedingungen), Business Rules unterscheiden. Nur nötige Anforderungen; In/Out, Schnittstellen/Abhängigkeiten, Prioritäts-/Zielkonflikte/Risiken. Keine ungeklärte Scopeerweiterung.
   - G2: abgrenzbarer Umfang, Quellen/Status belegt; materielle Soll-Lücke sperrt U.
3. **Spezifikation.** Akteur, Trigger, Vorbedingungen, Eingaben, fachliche Verarbeitung, erwartetes Ergebnis/Ausnahmen je Bedarf. Lösungsneutral soweit sinnvoll; technische Festlegung nur begründet/freigegeben. Begriffe, Einheiten/Wertebereiche, Zustandsübergänge/Berechnungsregeln aus Domain Model/führender Quelle. Kennzahlen: Zähler/Nenner, Ereignis-/Ratingdefinition, Nullfälle/Rundung/Aggregation/Stichprobe; Datenänderung Erhalt/Kompatibilität; UI Bedienbarkeit, Sprache, Kontrast, Live-Zeitdruck nach gültigen Regeln und ggf. SK-12. Keine willkürlichen Grenzwerte, Annahmen als Soll oder unnötigen Pflichtfelder. Definitionslücke mit Auswirkung/Klärungsvorgang markieren.
   - G3: notwendig, eindeutig, konsistent, ausreichend vollständig, umsetzbar einschätzbar; keine verdeckte materielle Lücke.
4. **AK/Nachweisplan.** Beobachtbares Soll und Prüfbedingungen je relevanter Anforderung, Given/When/Then und synthetische Beispiele. Normal-/Grenz-/Fehlerfälle, Datenintegrität, Regressionen/NFR risikogerecht. Prüfmethode/Oracle aus freigegebenem Soll, nicht allein Code (QAT-01/02); Ist-Charakterisierung separat. Keine Testausführung. OUT-R1: technische AK vs. empirischer Outcome, Messdefinition/Baseline/Zielwert/Gegenindikatoren/Verfahren, unbekannte Werte offen. Wirkungs-AK nur mit Evidenz bzw. genehmigter verifizierter Restarbeitsabgrenzung abschließbar.
   - G4: zugeordnete prüfbare AK ohne Zirkelschluss/erfundene Sollwerte, Prüflücken sichtbar.
5. **Konsistenz/Freigabe/DoR.** SK-04 rückwärts Quellen/vorwärts Nachweis, Widersprüche, Duplikate, übergroße Pakete, abhängige Entscheidungen/Aufwand; Varianten/Folgen/Risiken. SK-10: kritische Definitionen/Ausnahmen erhalten oder eindeutig verlinken. GOV-02/07: fachliche und Arbeitsfreigabe getrennt, wesentliche Entscheidung beide oder belegte Delegation. SK-03/BM für DoR/Status/Labels; kein automatisches ready oder U bei future-scope/rollup-only/needs-refinement.
   - G5: Entscheidungsvorlage und DoR nur bei tatsächlichen Voraussetzungen, sonst Klärung.
6. **Übergabe/Änderungskontrolle.** Confluence-Definitionen referenzieren; Jira-Anforderungen/AK/Scope/offene Punkte/Freigaben nur autorisiert pflegen. CTX-03; bei materieller Änderung Auswirkungen auf Code, Tests, Abhängigkeiten/Entscheidung erneut prüfen, Historie erhalten. Unabhängige Restarbeit OPS-04a nur beauftragt. Übergabe an Implementierung/Testing erst eigener gültiger Auftrag. Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe., Review/Abnahme/Release getrennt. Empfänger prüft Aktualität und Scope, Übergabe ist keine Freigabe. Für Implementierung und Tests die kleinste nötige Menge bestehender bestätigter Referenzen bereitstellen (DEV-03/CT-R1), fehlende IDs nicht erfinden und offene Fachentscheidungen kennzeichnen.
   - G6: eindeutige Anforderungs-/Nachweiskette, offener Reifegrad, nächste erlaubte Aktion, kein Parallelregister.

## Übergabe und Grenzen
PASS = belegt, nächster erlaubter Schritt; KORREKTUR = nur im Scope, nachprüfen; STOPP bei fehlender Freigabe/Evidenz/Zugriff, materiellem Konflikt, Scopeänderung oder unklaren Kosten: betroffene Aktion aussetzen, zulässigen Teilbefund/manuellen Leseweg nennen. Kein Gate verleiht Rechte.
SK-02 führt Soll/AK und Nachweisplan, nicht Problemforschung oder UX-Entscheidung. SK-01 liefert Problem/Evidenz/Outcome-Hypothese, SK-12 liefert Interaktionsvarianten und überprüfbare UX-Kriterien; bestätigte Ergebnisse übernehmen, Lücken offen, keine neue Freigabe. SK-04 Belegkette, SK-05 Ist, SK-03 DoR/Freigaben, SK-10 Doku, SK-09 Testmethodik nur bei Bedarf. Nur fehlenden nötigen erlaubten Zusatzkontext laden; Verweis kein Auftrag, keine rekursive Ladung. Fehlt Skill: WA/BM/AGENTS soweit verfügbar; notwendige Quelle fehlt → STOPP. Aktuelle belegte Ergebnisse wiederverwenden. Kein automatischer Folgetask.
Keine unautorisierten Code-/Prioritäts-/Strukturänderungen, neuen IDs, Realdaten/Exporte. SKD-01/02/05: Validierung und Messung gesondert beauftragen; notwendige Evidenz vor Tokenbudget.

## Fallvorgaben (nicht ausgeführt)
- T01: belegter Bedarf, bestätigte Domain-Regel, abgrenzbarer Auftrag → eindeutiges Soll, prüfbare AK/Quellen, DoR-Befund.
- T02: Feature-Wunsch ohne Problemherleitung → Idee erhalten, offene Discovery, keine Umsetzung.
- T03: Kennzahl mit unbekanntem Nenner/Nullfall oder widersprüchlichem Code-Ist → Definitionslücke, keine Formel/Sollwerte erfinden.
- T04: unprüfbares NFR oder fehlende Baseline → Messdefinition/Klärung vorschlagen, keine willkürliche Schwelle oder ready.
- T05: Normalfall erfüllt, Fehler-/Grenzfall oder Datenintegrität offen → AK/Nachweis ergänzen im erlaubten Umfang, keine Vollständigkeit behaupten.
- T06: fachlich angenommen, aber keine Arbeitsfreigabe bzw. future-scope → Entwurf/Freigabestand dokumentieren, keine Implementierung.
- T07: neue Sitzung mit Key und Quellen oder materielle Scopeänderung → Stand/Belegkette erneut prüfen, Konflikt klären, erneute Freigabe bei Bedarf.

Nur separat beauftragte Evals: Input, Soll, Ergebnis/Abweichung, Quellen/Git-SHA/Client. IDS-24/33/47 unabhängig; vorhandene Nachweise referenzieren. Keine Wirkung ohne Evidenz.