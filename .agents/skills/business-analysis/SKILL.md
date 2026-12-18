---
name: business-analysis
description: "Analysiert IndoorStats-Nutzerkontext, Probleme, Evidenz, Ziele, Prozesse, Markt und Lösungsoptionen. Für Discovery und begründete Produktentscheidungen; nicht für Anforderungsfreigabe, Implementierung, selbstständige Priorisierung oder empirische Forschung ohne Auftrag."
---

# Business Analysis (SK-01, inkl. Markt-/Wettbewerbsanalyse)

## Ziel und Einsatz
Relevante Nutzerprobleme und überprüfbare Outcomes vor Lösungsfestlegung verstehen. Freigegebenes Produktverständnis ≠ empirische Bestätigung. L = Analyse/Entwurf, D nur beauftragte Dokumentation; empirische Forschung separat beauftragen, keine U/V-Freigabe.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.
Fachquellen über Home: Purpose (Abstimmungsstand), Target Group, P/UN/PG/BG, PP/PS, SC/FS/NG; [Discovery](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/589825) (User Research RO/RH/D, Markt MA, Prozess, Ist/Gap, Domain), [Themes](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/5013505), Solution Discovery (IM-R1, K-Kandidaten), [Product Goals 9.3](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/688129) (OUT-R1). Abschnittsstatus/Freigabe prüfen, keine Vollkopien.
In: Frage/Key, Nutzer/Rollen/Situation, Quellen/Version/Status, Beobachtungen/Hypothesen, Lösungswunsch, Scope/Nicht-Ziele, Erkenntnisbedarf.
Out: belegter Problem-/Outcome-Befund, offene Evidenz, Optionen/Empfehlung, Validierungsplan/Entscheidungsbedarf; fachlich führender Ort, Jira referenziert.

## Vorgehen und Quality Gates
1. **Orientieren.** Frage, fachliche IDs, Entscheidungen, Research-Befunde, relevante Jira-Arbeit; Nutzer, Nutzungssituation, Aufgabe, Ressourcen, Stakeholder abgrenzen. Lösungsidee erhalten, nicht als Ziel umdeuten. Enabler über Zweck/Abhängigkeit.
   - G1: Frage/Scope, Quellen und Zielgruppe klar; Lücken offen.
2. **Problem Space.** OPS-01a: Problem, Ursachenhypothese, Häufigkeit, Auswirkungen, heutiges Verfahren/Ausweichlösung. Beobachtung, Quelle, Interpretation, Hypothese trennen; D/RH/RO referenzieren, keine neuen IDs. Research-Design aus User Research; Interviews/Beobachtung/Befragung nur konkret beauftragt/datenschutzgerecht. Datum, Kontext, Stichprobe, Methode, Gegenbelege/Unsicherheit; Einzelfeldrückmeldung nicht verallgemeinern.
   - G2: Problem/Nutzerbezug nachvollziehbar, Evidenz/Lücken explizit, kein künstliches Nutzerproblem oder behauptete Validierung.
3. **Ziel und Ist/Gap.** Tatsächliche P/UN/PG/TH/Scope-, PP/PS/BG-Bezüge, keine erzwungene 1:1-Kette. User-/Business-Outcome, sportliche Wirkung und Output nach OUT-R1 trennen. Bei Bedarf Ist-Prozess (Akteur/Trigger/Schritte/Information/Übergabe/Hindernis), Soll-Prozess als Vorschlag, Gap/Domain-Regeln. SK-05 statisches Ist, kein Soll aus Code. K1–K7 vorläufig, keine neuen IDs/Epics.
   - G3: gewünschte Verbesserung und belegte Lücke oder Hypothese, Scope/Non-Goals/Zielkonflikte.
4. **Optionen und Markt-/Wettbewerbsmodul.** Status quo, Nicht-Software/Prozessänderung, Nichtstun und andere Optionen nach Nutzenhypothese, Aufwand, Bedienbelastung, Risiken, Scope/Evidenz vergleichen. Bei Marktfrage: MA-Ziel/Segment und Kriterien aus Market & Competitor Analysis, direkte/indirekte Alternativen und Benchmarks. Aktuelle öffentliche Primärquellen mit Datum/Region/Version/Preisbedingungen; Anbieterbehauptung, unabhängige Evidenz, eigene Bewertung trennen; ungeprüfte Funktion/Preis/Bedienung unbekannt. TAM/SAM/SOM nur mit belegten Zahlen/Rechenbasis/Annahmen, keine erfundene Nachfrage, Zahlungsbereitschaft oder Überlegenheit. Keine privaten Projektdaten in externe Recherche, kein kostenpflichtiger Test/Account; kein Pflichtscan.
   - G4: vergleichbare Kriterien, Optionen/Quellen/Unsicherheit, begründete Empfehlung ohne Festlegung.
5. **Wirkungshypothese/Validierungsplan.** IM-R1 bei Bedarf: WHY (Outcome), WHO (Akteur), HOW (beobachtbare Verhaltensänderung/Hürde), WHAT (alternative Beiträge), kein Feature-Versprechen. OUT-R1: Indikator/Messdefinition/Nenner, Kontext, Baseline, gewünschte Veränderung, Gegenindikatoren, Methode, Störfaktoren/Erfolgskriterien vor Prüfung abstimmen; unbekannte Werte offen. Technischer Test ≠ Wirkung; negative/uneindeutige Befunde erhalten. Research-/Nutzer-/Feldtest nur gesondert beauftragt.
   - G5: überprüfbare Hypothese/Validierungsoption oder begründete Evidenzlücke, keine Kausalbehauptung.
6. **Entscheidung/Übergabe.** Befund, bestätigte/offene Punkte, Alternativen/Empfehlung/Risiken/Ausschlüsse mit Quellen vorlegen. GOV-02/07: gemeinsame Produkt-/Scopeentscheidung beide oder belegte Delegation; Setup ≠ Produktfreigabe. Keine Anforderung, Priorisierung, Epic-Anlage oder Umsetzung daraus. D nur konkret autorisiert an führender Quelle; Jira referenziert. Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe., Review/Abnahme/Release getrennt. Empfänger prüft Aktualität und Scope, Übergabe ist keine Freigabe.
   - G6: nachvollziehbarer Erkenntnis-/Entscheidungsstand und nächste erlaubte Klärung.

## Übergabe und Grenzen
PASS = belegt, nächster erlaubter Schritt; KORREKTUR = nur im Scope, nachprüfen; STOPP bei fehlender Freigabe/Evidenz/Zugriff, materiellem Konflikt, Scopeänderung oder unklaren Kosten: betroffene Aktion aussetzen, zulässigen Teilbefund/manuellen Leseweg nennen. Kein Gate verleiht Rechte.
SK-01 liefert Problem/Optionen/Outcome-Hypothese, kein bestätigtes Soll. SK-02 erhält belegte Herleitung und offene Entscheidungen für Spezifikation; SK-12 Nutzungskontext und Hypothese für Interaktionsoptionen (keine starre Reihenfolge). SK-04 Belegkette, SK-05 technisches Ist, SK-03 Auftrag/Freigabe, SK-10 Dokuqualität. Nur fehlenden nötigen erlaubten Zusatzkontext laden; Verweis kein Auftrag, keine rekursive Ladung. Fehlt Skill: WA/BM/AGENTS soweit verfügbar; notwendige Quelle fehlt → STOPP. Aktuelle belegte Ergebnisse wiederverwenden. Kein automatischer Folgetask.
Keine eigenmächtigen Writes/Exporte/Strukturänderungen oder Rollen-/Client-Integration. SKD-01/02/05: Validierung und Messung gesondert beauftragen; notwendige Evidenz vor Tokenbudget.

## Fallvorgaben (nicht ausgeführt)
- T01: belegter Nutzerkontext und konkretes Problem → P/UN/PG-Bezug, Alternativen, Hypothese und Entscheidungsvorschlag.
- T02: Feature-Wunsch ohne Problembeleg → Idee erhalten, Problem/Evidenz klären; keine Umsetzung.
- T03: freigegebenes Theme, offene Research-Hypothese → Zielrichtung ja, empirischer Nachweis nein; kein Epic-/Lieferentscheid.
- T04: Anbieterangabe oder fehlende Marktgröße → datierter Beleg/Unbekannt, keine erfundene Bewertung oder SOM.
- T05: Outcome ohne Baseline/Zielwert, technische Funktion vorhanden → Messplan und offene Werte; keine Wirkungsbehauptung.
- T06: technischer Enabler oder Scope-Konflikt → Zweck/Abhängigkeit bzw. Konflikt benennen; keine erzwungene Nutzerherleitung/Scopeausweitung.
- T07: neuer Kontext nur mit Jira-Key; Quelle unzugänglich/konkurrierende Entscheidung → aktuelle erlaubte Quellen, Lücke und Wiedereinstieg, keine betroffene Mutation.

Nur separat beauftragte Evals: Input, Soll, Ergebnis/Abweichung, Quellen/Git-SHA/Client. IDS-24/33/47 unabhängig; vorhandene Nachweise referenzieren. Keine Wirkung ohne Evidenz.