---
name: product-traceability
description: "Verfolgt IndoorStats-Probleme, Ziele, Themes und Anforderungen über Jira zu Code, Tests und Wirkung. Für Herleitung, Abdeckung und Lückenanalyse; nicht für Produktentscheidungen, Anforderungsfreigabe, Umsetzung oder Testausführung."
---

# Product Traceability (SK-04)

## Ziel und Einsatz
Belegketten vorwärts/rückwärts, keine parallele Anforderungsdatenbank. L = Analyse; D = Referenzpflege nur konkret beauftragt. Kein P/U/V-Auftrag aus Analyse oder Skill.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
Fachquellen über Home: Problem Statement (P), User Needs (UN), Product Goals (PG, 9.3 OUT-R1), Scope (SC/FS/NG), [Themes](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/5013505) (TH), [Solution Discovery](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/491558) (IM-R1, K1–K7), Requirements Engineering, Domain Model, User Research, Current State & Gap Analysis; nur relevante Abschnitte.
In: Key/fachliche ID, Frage, Ergebnis, Scope/Ausschlüsse, Freigabe, Agenten, Referenzen, Quellenstand/Status, Nachweisgrenzen. Bei Technik Branch/SHA, AGENTS.md, relevante Dateien/Skills.
Out: Belegkette mit Beziehungsklasse, Version, Lücke, Auswirkung und Klärung; technische Prüfung/Wirkung getrennt, Referenzen am führenden Ort.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.

## Vorgehen und Quality Gates
1. **Richtung.** Problem/Ziel → Ergebnis oder Ticket/Code → fachliche Herleitung. Auftrag, Agenten, Scope, aktuelle Quellen/Versionen prüfen; alte Zusammenfassung ist keine Freigabe.
   - G1: Ausgangspunkt und Analyseumfang eindeutig, Zugriffslücken offen.
2. **Fachliche Herleitung.** Existierende P/UN/PG/TH/SC/FS/NG, ggf. PP/PS/BG. Nutzer/Problem, Evidenz/Hypothese, Outcome, Alternativen nach OPS-01a, OUT-R1, IM-R1 verbinden. Freigegebenes Theme ≠ empirische Bestätigung, Epic oder Lieferzusage. K1–K7 vorläufige Arbeitsgrundlage/Diskussionskürzel, keine neuen Projekt-IDs. Mehrfachbezüge/Grenzen erhalten; Enabler über Zweck/Abhängigkeit, kein künstliches Nutzerproblem.
   - G2: jede Beziehung mit Quelle/Abschnitt/Status belegt oder Kandidat/offen.
3. **Auftragsbezug.** Relevante Anforderungen/Business Rules, Key, AK, Scope, DoR, Freigabe/Status lesen. RE/Domain-Entwürfe nicht als beschlossen behandeln. Beschreibung/Kommentar ≠ nativer Issue Link. Nur tatsächliche Referenzen übernehmen, fehlende als Vorschlag; keine neue Theme-/Epic-Hierarchie, Pflichtfelder oder Umpriorisierung.
   - G3: Herleitung und konkreter Auftrag getrennt belegt; Soll-/Freigabelücke sperrt betroffene Umsetzung, nicht erlaubte Analyse.
4. **Technische Rückverfolgung.** Fixierter Git-Stand, relevante Instructions, Symbole/Aufrufstellen, Diff/Commit/PR, vorhandene Tests; SK-05 bei Impact-Bedarf. Code-Ist ≠ abgenommenes Soll. Testexistenz, Sollbezug, Ausführung, Ergebnis getrennt; kein erfundenes Testskript. Feldbeobachtung ≠ Reproduktion oder belegte Deployment-Version. Code-Kommentare gemäß WA DEV-03/CT-R1 (Why/Refs/Open) als Einstieg auflösen; Status, fachliche Quelle und öffentliche Eignung prüfen, fehlende Kanten nicht erfinden.
   - G4: Pfad/Symbol/Zeile/SHA bzw. Ergebnisreferenz; ungeprüfte Glieder offen.
5. **Wirkung/Lücken.** Technische AK/DoD getrennt von PG-/BG-/sportlicher Wirkung. OUT-R1: Indikator, Messdefinition, Baseline/Zielwert, Gegenindikatoren, Validierungsplan soweit belegt; fehlende Werte offen. Output/Code/grüner Test ≠ Outcome. Kette rückwärts auf Lücken, bei Änderung auf betroffene Verbraucher prüfen; nur relevante Glieder erneut lesen.
   - G5: bestätigte Beziehungen, Hypothesen, fehlende/konfligierende/veraltete Nachweise und Grenzen getrennt; keine erfundene Vollständigkeit.
6. **Übergabe.** Kette je Bedarf: Ausgangs-ID → Ziel/Theme → Anforderung/Soll → Jira → Code/Test → Wirkung. Je Glied/Beziehung Status, Link, Version; Lücke/Auswirkung/Klärung/zuständiger Vorgang. Keine erfundenen IDs/Links/Prozentabdeckung. Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe. D nur konkret autorisiert und CTX-03, fachliche/strukturelle Entscheidung GOV-07; eigenständige Restarbeit OPS-04a nur beauftragt.
   - G6: jede behauptete Beziehung auflösbar/passend; keine neue Freigabe oder doppelte Quelle.

## Übergabe und Grenzen
PASS = belegt; KORREKTUR = nur im Scope; STOPP bei fehlender Freigabe/Evidenz/Zugriff, Konflikt oder unklaren Kosten: betroffene Folgerung/Mutation aussetzen, manuellen Leseweg/Teilbefund nennen. Soll/Ist/Arbeitsfreigabe bei Konflikt getrennt belegen (GOV-04/CTX-04). SK-03 Auftrag/Fokus, SK-05 technische Ist-Belege; SK-01/02 für offene Problem-/Sollklärung, SK-09 für tatsächliche Prüfevidenz nur bei konkret nötigem, erlaubtem Bedarf. Verweis kein Auftrag, keine rekursive Ladung; fehlender Skill → WA/AGENTS im erlaubten Umfang, notwendige Quelle fehlt → STOPP. Aktuelle belegte Ergebnisse wiederverwenden, CTX-03 beachten. Kein automatischer Folgetask.
Keine Testausführung, Deployments oder neue fachliche Regeln. SKD-01/02/05: Form/Pfad/Trigger/Quellen/Gates später prüfen; 1.000–2.000 Tokens je komplexem Skill, ca. 8.000 je Schritt als Richtwerte, Pflichtquellen/Evidenz haben Vorrang.

## Fallvorgaben (nicht ausgeführt)
- T01: belegte UN/PG/TH-Referenzen, bestätigtes Soll, Jira/Code/Test-Nachweise → verlinkte Kette, tatsächlicher Nachweisstand.
- T02: Code vorhanden, Domain-/RE-Soll oder Test fehlt → Ist/Lücke, keine erfüllte Anforderung.
- T03: Theme freigegeben, Wirkung unvalidiert, K-Kandidat → keine Epic-/Umsetzungsfreigabe oder Outcome-Behauptung.
- T04: Feldbeobachtung widerspricht vermutetem Soll → Quelle/Status/Version, Hypothese und Klärung; kein automatischer Bugfix.
- T05: neuer Kontext nur mit Jira-Key/ID, ggf. veralteter Link/403 → belegte Kette auffinden, fehlendes Glied benennen, keine betroffene Mutation.
- T06: technischer Enabler oder Mehrfachbezug → Zweck/Abhängigkeiten bzw. mehrere belegte Ziele erhalten; keine erzwungene Zuordnung.

Nur separat beauftragte Evals: Input, Soll, Ergebnis/Abweichung, Quellen/Git-SHA/Client. IDS-24/33/47 unabhängig, vorhandene Evidenz referenzieren. Keine Nutzenbehauptung ohne Beleg.