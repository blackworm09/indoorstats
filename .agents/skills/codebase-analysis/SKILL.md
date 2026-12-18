---
name: codebase-analysis
description: "Analysiert IndoorStats-Code lesend: Ist, Architektur, Datenfluss, Abhängigkeiten und Änderungsfolgen mit Git-Evidenz. Nicht für Änderungen, Bugfix, Testausführung oder Architekturentscheidung."
---

# Codebase Analysis (SK-05)

## Ziel und Einsatz
Versionsbelegtes technisches Ist/Impact mit kleinstem nötigen Kontext. L; D nur separat beauftragte Dokumentation. Keine Prüf-/Umsetzungs-/Releasefreigabe aus Analyse.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.
In: Key, Fragestellung, Funktion/Objekte, erwartetes Ergebnis, Scope/Ausschlüsse, Freigabe/Agenten, Pfade/Symbole, Quellenstand/Zugriff.
Out: Befund mit Pfad/Symbol/Zeilen/SHA, Soll/Ist/Unbekannt, Abhängigkeiten/Impact/Risiken, nächste zulässige Klärung. Dauerhafte technische Map nur eigener D-Auftrag in GitHub; Jira referenziert.

## Vorgehen und Quality Gates
1. **Stand fixieren.** Branch/SHA (aufgelöster Commit), Zeit/Quelle, Arbeitsbaum/lokale Änderungen, PRs/Agenten soweit relevant. Abrufe an denselben SHA binden; lokale Änderungen separat belegen, sonst unbekannt, keine main-Gleichheit unterstellen. Relevante Instructions tatsächlich lesen; fehlende nicht erfinden.
   - G1: Gegenstand/Version eindeutig; ohne belastbaren SHA nur gekennzeichnete Vororientierung, keine definitive Ist-Aussage.
2. **Inventar und Auswahl.** Baum/Manifest/Entry Points, Dateitypen, vorhandene Tests/Skripte lesen. Frage auf Pfade/Symbole/Aufrufer/Verbraucher abbilden; Definitionen, Imports, Aufrufe, Zustandsänderungen, Persistenz/Ausgaben gezielt öffnen. Keine pauschale Volltextladung oder Schlüsse aus Namen. Testbefehl nur aus vorhandenem Skript/Config.
   - G2: Auswahl begründet, Quellen geöffnet, Abdeckung/Lücken benannt.
3. **Ist nachvollziehen.** Eingabe → Verarbeitung → Ausgabe entlang echter Codepfade; Datentypen, Zustandsbesitzer, Lese-/Schreibstellen, Fehlerpfade/Schnittstellen. Statischer Befund ≠ Laufzeitbeleg ≠ Hypothese. Relevantes versioniertes Soll bei Bedarf vergleichen; Abweichung/fehlendes Soll nach GOV-04/CTX-04 benennen. Keine fachliche Regel aus Ist. Vorhandene Why/Refs/Open-Kommentare nach DEV-03/CT-R1 bei relevanten Symbolen berücksichtigen; Kommentare sind Hinweise, keine alleinige Soll- oder Laufzeitevidenz.
   - G3: tragende Aussage mit Datei/Symbol/Zeilen/SHA belegt; Unsicherheit nicht als Bug/Reproduktion ausgeben.
4. **System Map bei Bedarf.** Kleinste Übersicht bei Architektur-/Impact-Fragen: Objekte (Typ/Daten/Modul), Prozesse (Input → Bewegung → Output), direkte Abhängigkeiten/Verbraucher. Je Knoten Produktbegriff, Codebezeichner, Quelle, Stand, Status: live = statisch belegter erreichbarer/aktiver Codepfad am SHA, kein Runtime-/Deploymentnachweis; leftover = Restbestand außerhalb aktivem Hauptpfad; ghost = nur benannt/stub, nicht als implementiert behandeln; unbekannt. Für Änderung X zuerst direkte Hits; Does not hit nur belegt/begrenzt; indirekte Folgen separat zu prüfen. Rückwärts Aufrufer/externe Verbraucher (Jira/Doku/Config soweit zugänglich). Kleine Repos: eine Übersicht statt Kartenbaum; keine zweite Spec/neue Ordner/Tools.
   - G4: Kanten durch Imports/Aufrufe/Datenfluss belegt (Import allein kein Runtime-Nachweis), Abdeckungslücken, keine erfundenen Ausschlüsse; tragende Aussagen am SHA erneut lesen.
5. **Ergebnis übergeben.** Out (mit direkten Auswirkungen), Testmöglichkeiten (nur Vorschlag), nicht geprüfte Bereiche/Quellen.
   - G5: Frage beantwortet, Nachweise nachvollziehbar, offene Punkte klar. Nur autorisierte Doku, sonst Entwurf. Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe. Technikzusatz: Branch/Base/Head/SHA, Pfad/Symbol/Zeilen, Diff/PR soweit vorhanden.

## Übergabe und Grenzen
PASS = Evidenz belegt, nächster erlaubter Schritt; KORREKTUR = im Scope, nachprüfen; STOPP bei fehlender Freigabe/Evidenz/Zugriff, Konflikt, Scopeänderung oder ungeklärten Kosten: betroffene Aktion/Folgerung aussetzen, Ursache/Verantwortung/zulässigen Wiedereinstieg bzw. manuellen Leseweg nennen. Erlaubte Teilanalyse möglich; Gate verleiht keine Rechte.
SK-03 Auftrag/Scope, SK-04 Soll-Belegkette; SK-07/06/08/09/11 nur bei fehlendem nötigen erlaubten Input. Verweis kein Auftrag, keine rekursive Ladung; fehlender Skill → WA/BM/AGENTS soweit verfügbar, notwendige Quelle fehlt → STOPP. Aktuelle SHA-Belege wiederverwenden, CTX-03 beachten; kein automatischer Folgetask.
Keine Code-/Branch-/PR-/Architektur-/Produktregeländerung, externen Scans/Uploads, Installation, Hooks, Tests, Deployment oder personenbezogenen Realdaten. SKD-01/02/05: Validierung und Messung gesondert beauftragen; notwendige Evidenz vor Tokenbudget.

## Fallvorgaben (nicht ausgeführt)
- T01: konkrete Datei, fixierter SHA und Aufrufstelle → Ist mit Pfad/Zeile, direktem Verbraucher, abgegrenztem Befund.
- T02: unklarer SHA oder fehlendes Testskript → keine definitive Ist-Behauptung bzw. kein erfundener Testbefehl; Klärung.
- T03: Map mit Stub und unklarer Kante → Status/Evidenz unterscheiden, keinen aktiven Pfad oder unbelegtes Does not hit behaupten.
- T04: Soll widerspricht Code oder fehlt → Differenz/fehlendes Soll belegen, keine eigenmächtige Korrektur.
- T05: kalter Walk mit Key und fixiertem Stand → relevante Quelle, Objekt, Prozess, Impact und Grenze finden; bei 403 stoppen.

Evals nur separat beauftragt: Input, Soll, Ist/Abweichung, Evidenz, Git-SHA/Client. IDS-24/33/47 unabhängig; IDS-28/38/40/45/46/48/49 vorhandene Belege referenzieren statt doppelt prüfen. Keine Wirkung ohne Nachweis.