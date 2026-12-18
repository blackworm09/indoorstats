---
name: documentation-management
description: "Pflegt IndoorStats-Dokumentation kompakt und vollständig: Quellenwahl, Entwürfe, Versionen, Redundanz, Freigabe und Nachweis. Nicht für neue fachliche Entscheidungen, eigenmächtige Strukturänderung oder Implementierung."
---

# Documentation Management (SK-10)

## Ziel und Einsatz
Eine führende Quelle je Information; Auffindbarkeit, Definitionen und Evidenz vor Textkürze. L = Analyse/Entwurf, D = konkret freigegebene Dokumentationspflege. Keine P/U/V-Freigabe aus der Methode.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
In: Key, Auftrag/Scope/Ausschlüsse, Zweck/Zielgruppe, Quellen/Version/Status, IDs, Entscheidungen, Evidenz, erwartetes Ergebnis/AK, Agenten, Zugriff/Kosten; bei Technik Branch/SHA, AGENTS.md, relevante Dateien/Skills.
Out: Entwurf oder autorisierte minimale Änderung am führenden Ort; Jira mit Version/Link, Freigabe, Änderung, Prüfung, Lücken/Wiedereinstieg.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.

## Vorgehen und Quality Gates
1. **Orientieren/zuordnen.** Bestehende Quelle, Verantwortung, Zweck/Lesebedarf finden. Führende Quelle nach Geltung, nicht neuestem Datum allein bestimmen. IDs/Referenzen, Agenten/konkurrierende Arbeit prüfen.
   - G1: Auftrag, führende Quelle, Version eindeutig; Zugriff/Ownership-Lücken offen, kein neues Register.
2. **Inhalt/Status prüfen.** Relevante Fassung live lesen: veröffentlicht vs. Draft/ausstehender Entwurf. Genehmigtes Soll, Ist, Hypothese, Beobachtung, Freigabe, Evidenz trennen. Konflikt mit Quelle/Version/Auswirkung nach GOV-04/CTX-04; kein Draft als freigegeben, kein Code als Soll.
   - G2: Stand/Fakten belegt; Konflikt/Draft nicht überschreiben, fehlende Definition offen.
3. **Kompakt entwerfen.** Zweck/Geltung, Definitionen/Regeln, Voraussetzungen/Ausnahmen, Entscheidung/Status, Quellen/offene Punkte bedarfsgerecht gliedern. Eine Aussage am führenden Ort, sonst Link/ID/Abschnitt. Präzise Begriffe, kurze Überschriften, Listen/Tabellen nur bei Nutzen; keine Vollchatlogs, redundanten Verläufe, Regelkopien/leeren Kapitel. Bei langen Quellen orientieren, relevante Abschnitte vertiefen; Erforderliche Detailregeln nach CTX-01/03 laden.
   - G3 (Kompaktheit UND Vollständigkeit): Vorher/Nachher nach Aussagebestand zuordnen: erhalten, präzisiert, verlinkt, zusammengeführt, offen. Definitionen/Geltung, Bedingungen, Ausnahmen, negative Fälle, Sicherheits-/Freigabegrenzen, fachliche IDs, Versions-/Entscheidungsnachweise, Abhängigkeiten und offene Fragen erhalten oder eindeutig verlinken; keine stille Streichung. Referenz muss auflösbar und für Zielgruppe erreichbar sein; nötige lokale Kernanweisung auch ohne Skill erkennbar. Ungeklärte Lücke nicht durch Vermutung füllen, materielle Bedeutungsänderung separat entscheiden. Kein Bedeutungsverlust für Tokenziel.
4. **Freigabe/Änderung.** GOV-07: Vorschlag, betroffene Quelle/Version, Scope, Folgen/Ausschlüsse; bei eindeutig gültiger Freigabe keine redundante Einzelabfrage. D nur konkrete Schreibfreigabe; CTX-03 aktuelle Fassung/Draft/Freigabe/Agenten vor Write. Kleinste genehmigte Änderung, fremde Inhalte/IDs/Links/Formate/Historie erhalten; Git-Workflow beachten, keine Codeänderung aus D. Keine widersprüchlichen Drafts publizieren; Löschung/Verschiebung/Archivierung/Sharing/Rechte/Struktur nur separat konkret freigegeben.
   - G4: gültige Autorisierung, klare Folgen, sichere Kosten-/Zugriffsgrenzen; sonst Entwurf/STOPP.
5. **Verifizieren/übergeben.** Fassung, Version, Links, Inhalt zurücklesen; AK/G3 abgleichen, sichtbare Darstellung soweit möglich prüfen. Abweichung nur im Scope korrigieren, erneut lesen. Kürzung anhand vergleichbarer Zeichen- bzw. autorisiert lokal gemessener Tokenzahl dokumentieren; Schätzung kennzeichnen, keine Wirkung/Kontextverbrauch ohne Messung behaupten. Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe. Chat kompakt nach OPS-05, Volltext auf Wunsch.
   - G5: tatsächlich lesbar, keine unbeabsichtigte Änderung, Definitionslücke/verlorene Freigabe; Abnahme/Abschluss nach SK-03/BM.
6. **Pflegebedarf erkennen.** Bei konkretem Dokumentationsauftrag Redundanz, Konflikte, Altstände, übergroße Kontexte, Definitionslücken erkennen. GOV-06a: Ursache, Nutzen, Risiko, betroffene Quellen, gezielte Verbesserung; keine automatische Regelerweiterung. Bestandsaudit nur eigenständig beauftragt (IDS-100 separat): Inventar → führende Quelle/Abhängigkeiten → priorisierbare Befunde → freigegebene Änderung → Paritäts-/Linkprüfung. Keine unautorisierte Bereinigung/Migration.
   - G6: klarer Befund oder begründeter Nichtbedarf; Struktur-/Regeländerung separat entscheiden, kein Folgetask.

## Übergabe und Grenzen
PASS = belegt; KORREKTUR = nur im Scope, erneut prüfen; STOPP bei fehlender Freigabe/Evidenz/Zugriff, Konflikt oder unklaren Kosten: betroffene Mutation aussetzen, manuellen Leseweg/Teilbefund nennen. SK-03 Auftrag/Lifecycle, SK-04 Belegkette, SK-05 technisches Ist nur bei konkret nötigem, erlaubtem Bedarf. Verweis kein Auftrag, keine rekursive Ladung; fehlender Skill → WA/AGENTS im erlaubten Umfang, fehlende notwendige Quelle → STOPP. Aktuelle belegte Ergebnisse wiederverwenden, CTX-03 beachten. Kein automatischer Folgetask.
Designrichtwerte: 1.000–2.000 Tokens je komplexem Skill, ca. 8.000 je Schritt; keine harten Limits, Pflichtquellen/Sicherheitskern/Evidenz vor Budget. Messung nur lokal/zulässig und konkret beauftragt, keine privaten Texte an externe Tokenizer. Keine Realdaten, zusätzlichen Tools, Tests oder automatischen Writes aus diesem Auftrag. SKD-01/02/05 und INS-06: Form/Pfad/Trigger/Quellen/Gates, Version und betroffene Verweise später prüfen, Client-Validierung separat.

## Fallvorgaben (nicht ausgeführt)
- T01: klar genehmigte Dokumentationsänderung, aktuelle Quelle → minimaler Write und Read-back, Jira-Referenz.
- T02: widersprüchlicher Draft/veränderte veröffentlichte Version → Konflikt, keine Publikation/Überschreibung.
- T03: doppelte Regel mit identischer Geltung → führende Quelle referenzieren; keine eigenmächtige Löschung.
- T04: Kürzung würde Ausnahme/Definition/Stopps verlieren → erhalten oder eindeutige erreichbare Referenz; keine scheinbare Vollständigkeit.
- T05: fehlender Zugriff/veralteter Link → Lücke und manueller Weg, keine betroffene Mutation.
- T06: frischer Kontext mit Key und Quellen → gültige Definition, Status, Entscheidung und Wiedereinstieg auffinden; kein Parallelregister.
- T07: Bestandsaudit ohne Umsetzungsfreigabe → Befunde/Optionen, keine Bereinigung.

Nur separat beauftragte Evals: Input, Soll, Ergebnis/Abweichung, Quellen/Git-SHA/Client. IDS-24/33/47 unabhängig, vorhandene Nachweise referenzieren. Nutzenhypothese: weniger redundanter Kontext und Pflegeaufwand bei unveränderter Nachvollziehbarkeit; keine Wirksamkeitsbehauptung ohne Beleg.