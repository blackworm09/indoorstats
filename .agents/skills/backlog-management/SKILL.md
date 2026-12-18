---
name: backlog-management
description: "Steuert IndoorStats-Aufträge, Product Idea Inbox und Feedback-/Abstimmungsanfragen in Jira: Suche, Erfassung, Refinement, Fokus, Freigaben, Lifecycle, Übergabe. Nicht für reine Verständnisfragen, freies Brainstorming ohne Erfassungsauftrag oder Fachausführung."
---

# Backlog Management (SK-03, SK-13 Aufgabenfokus, SK-14 Freigaben)

## Ziel und Einsatz
Nachvollziehbare Aufträge, A1-Fortsetzung ohne redundante Rückfragen. L = Analyse/Entwurf, D = beauftragte Erfassung/Dokumentation; P/U/V nur konkret freigegebener Umfang und zuständige Fachmethode. Keine Selbstabnahme oder autonome Folgeaufgabe.

## Context Contract
[WA-Basis](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082), CTX-01/03/05: nur benötigte Module, Quellen und Jira-Felder, bekannten Key direkt, aktuelle Evidenz wiederverwenden. Bei Technik AGENTS.md/Git-SHA, betroffene Dateien und ggf. Deployment-Version.
Gemeinsame WA-Gates gelten (GOV/OPS/CTX/SEC/MCP/DEV/QAT): konkrete Autorisierung, DoR/ready vor U, MCP-04 absolut. Keine unautorisierten Aktionen/Datenübermittlungen; aktuelle betroffene Quellen vor Write prüfen und zurücklesen; STOPP bei Konflikt oder Evidenz-/Zugriffslücke.
[IDS-17](https://indoorstats.atlassian.net/browse/IDS-17) Skill-Katalog.
In: Key/Suche, Auftrag/Modus, Ziel/Scope/Ausschlüsse, AK, Assignee/Agenten, Status/Labels/Flagge, Kommentare/Links/Teilarbeit, Freigabe, Evidenz/Abhängigkeiten, Zugriff/Kosten/Deployment; Unbekanntes offenlegen.
Out: Entwurf oder autorisierter Jira-Auftrag/Lifecycle-/Freigabenachweis; Übergabe nach G6. Fach-/Technikergebnis am führenden Ort, kein Parallelregister.

## Vorgehen und Quality Gates
A1 Routine/erlaubte Korrektur im Auftrag; A0 enger/manueller Auftrag oder echte Entscheidung; A2 offen/nicht aktiviert, A3 unzulässig. Keine selbstständige Wiederaufnahme/Hintergrundarbeit.
PASS = Evidenz belegt, nächster erlaubter Schritt; KORREKTUR = im Scope, nachprüfen; STOPP bei fehlender Freigabe/Evidenz/Zugriff, Konflikt, Scopeänderung oder ungeklärten Kosten: betroffene Aktion/Folgerung aussetzen, Ursache/Verantwortung/zulässigen Wiedereinstieg bzw. manuellen Leseweg nennen. Erlaubte Teilanalyse möglich; Gate verleiht keine Rechte.

### 1 — Orientierung/Erfassung
JQL-Duplikat-/Aktivitätsprüfung nach CTX-01: kompakte Trefferliste, relevante Details einschließlich Überschneidungen, neuerer Entscheidungen und widersprüchlicher AK gezielt nachladen; nur eine Tooldarstellung. Bestehenden Key nutzen; nur beauftragte Erfassung. Typ, ein pa-Label je Vorgang/ein work-Label je offenem Vorgang, Zuständigkeit, Hierarchie/Links/Mindestangaben nach BM/OPS-04a. Unbestätigter Fehler Prüf-Task, Bug erst reproduziert. Reine Frage direkt beantworten.
Inbox/Feedback (WA/BM Product Idea Inbox, OPS-02): aktuelle BM-JQL für Ideen, Gesamtfeedback, persönliches Feedback nach Empfängerlabel (tatsächliche Person/Jira-Identität verifizieren, bei Unklarheit klären, niemals Assignee als Empfänger-Ersatz) und Zuordnung live vollständig paginieren. Unmarkierte Altideen, Altlabels und unmarkierte/widersprüchliche Feedback-Anfragen ergänzend thematisch ohne Labelgrenze suchen; relevante Anfrage-/Antwortkommentare vollständig lesen, ID/Version, Initiator, Empfänger und Antwortstand prüfen. Duplikate auch geschlossen/thematisch suchen. Treffer ≠ fachlicher Fehler, Zustellung oder offener Antwortstand; Unklarheiten ausweisen. Keine Treffer/Zugriffslücke ≠ Nachweis fehlender Ideen/Anfragen. Übersicht lesend.
Neue Produktidee: ausdrücklicher Erfassungsauftrag, BM-Mindestangaben inkl. Ideengeber/Quelle/Nutzenhypothese; Feature oder Prüf-Task, To Do/needs-refinement + idea, kein ready. Paul ↔ Elena bei konkret vorgesehener gegenseitiger Erstbewertung als tatsächliche Bewertungsaufgabe gemäß INBOX-R6 (Identität/zuweisbares Konto prüfen). Bei bloßer Erfassung ohne konkreten Bewertungsauftrag Unassigned und offene Übernahme dokumentieren. Tatsächliche menschliche Aufgabenverantwortung gemäß OPS-04/BACKLOG-ASSIGN-R2 prüfen; keine automatische Zuweisung aus Erfassung, Feedback, Reporter oder Parent. Kein Umweisen bei Konflikt. Empfängerlabels nur bei konkreter offener Anfrage und ausdrücklich autorisierter Pflege nach G3, nicht allein aus Erstbewertung/Assignee ableiten. Passenden Epic-Lieferumfang fachlich prüfen; sonst begründet offen/eigenständig mit Zuständigkeit/nächstem Schritt; keine künstlichen Epics. Capability erst nach IDS-74-Freigabe; IDS-78 Zuschnitt. Keine Altbestandsmigration oder automatische Benachrichtigung.
G1: Key/Quelle bzw. Suchergebnis, Ziel/Scope, Tatsächliche Verantwortung bzw. zulässige offene Übernahme und Reifegrad geklärt; keine ungeklärten Duplikate/Identitäts- oder Agentenkonflikte vor Mutation.

### 2 — Refinement/Fokus (SK-13)
Ziel, Ausschlüsse, Alternativen, Aufwand, Risiken, AK, Abhängigkeiten/Nachweis konkretisieren; Widersprüche, Nutzen/Komplexität hinterfragen. Produktarbeit: OPS-01a, Product Principles/Goals 9.3 über Home; Nutzer/Problem, Evidenz/Hypothese, Outcome, Alternativen/Wirkungsmessung; Enabler ohne künstliches Kundenproblem. Neue Idee außerhalb Scope nur autorisiert erfassen (G1), nicht umsetzen; zurück zum Auftrag. Fachliche Zuordnung bei relevanter Änderung und vor ready erneut prüfen. Wechsel/Parallelisierung ausdrücklich entscheiden lassen, Auswirkungen/Stand/Wiedereinstieg sichern.
G2: versioniertes Refinement, offene Punkte, Entscheidungsvorschlag; prüfbarer Scope/AK/Risiken, keine ungeklärte Umfangsänderung.

### 3 — Approval/DoR (SK-14)
GOV-02/07, OPS-02: versionierte Empfehlung, Alternativen, Folgen/Risiken, Quellen, Scope/Ausschlüsse, Entscheidungsträger, Freitext, keine Vorauswahl. Native Interaktion nur sicher rückübermittelt, sonst Textoptionen; nichtinteraktiver Client Anfrage/Link und STOPP. Meinung ≠ Freigabe; gemeinsame Zustimmung oder belegte Delegation, keine unterstellte Einzelzustimmung. Bei konkreter Feedback-/Abstimmungsanfrage erforderliche Empfängerlabelpflege und ggf. echte Mention als eigene ausdrücklich zu genehmigende Aktionen in Freigabevorlage aufnehmen, nicht zugleich pauschal ausschließen; bei Konflikt/fehlendem Auftrag vor Versand/Mutation klären. Echte Jira-Mention nur ausdrücklich autorisiert, Empfang/Antwort getrennt.

Projektweit konkrete Anfragen im selben Ticket (ID/Version, Typ Meinung/Freigabe, Frage, Initiator und Position, verifizierter tatsächlicher Empfänger, Quelle, Antwortstand); Assignee unabhängig, keine Umzuweisung nur für Feedback. Persönliche Rückantwort aus eigenem Jira-Konto mit ID/Version und echter Rück-Mention an den Initiator nach OPS-02; KI dokumentiert nur tatsächliche menschliche Entscheidungen im erteilten Auftrag, Rück-Mention nur ausdrücklich autorisiert.

Ausschließlich feedback-to-elena und/oder feedback-to-paul bei mindestens einer offenen Anfrage je Person, beide gleichzeitig möglich; Pflege nur konkret autorisiert. Anfrage erst bei inhaltlich beantworteter konkreter Frage auf passender ID/Version oder ausdrücklich genehmigter Beendigung nachvollziehbar schließen; Teilantworten ohne vollständige Beantwortung bleiben offen; jeweiliges Label erst entfernen, wenn keine weitere offene Anfrage an diese Person besteht; andere Anfragen und Labels erhalten. Schweigen, bloße Zustellung oder Antwort auf andere Anfrage/Version schließen nicht; neue wesentliche Anfrage erneut kennzeichnen.

idea bei Zurückstellung/Überarbeitung behalten, bei gemeinsamer Weiterverfolgung entfernen und Verantwortung/Refinement vereinbaren; bei ausdrücklicher endgültiger Ablehnung Kennzeichnung nach BM beenden. Ablehnung nur ausdrücklich Discarded; kein automatischer Statuswechsel, ready, Priorisierung, Assignee-/Ideenänderung oder Umsetzung allein aus Feedback, kein Schweigen als Ablehnung. Offene Entscheidung blockiert betroffene Umsetzung. Keine Antwortpflicht/Entwicklungszusage oder Frist. Detailregeln BM; bei WA/BM-Widerspruch betroffene Mutation stoppen. Freigabe vor Umsetzung in Jira dokumentieren (Felder gemäß G6/CTX-05), live prüfen. Okay, Schweigen, Toolrecht, Status, alte/uneindeutige Zustimmung reichen nicht; Teilfreigabe begrenzt, Widerruf/neuer Scope erneut klären.
G3: wirksamer Auftrag je Modus. L/D ohne ready für spätere Umsetzung; D nur konkrete Writes. P-Planung ≠ Ausführung, Prüfung konkret beauftragt/sicher. U: Freigabe, DoR, ready ohne Konflikt/Blocker, Soll/AK, Zugriff/Kosten/Deployment geklärt; ready nur autorisiert. V: gesonderte Freigaben nach DEV.

### 4 — Ausführung (A1)
G3, Scope, Soll/Ist, bei Technik aktueller Branch/SHA. Primärmethode nach Ergebnis/Verfügbarkeit; Zusatzmethode nur für fehlenden nötigen erlaubten Input, aktuelle belegte Evidenz bevorzugen. Kein rekursives Laden; Verweis kein Auftrag. Fehlt Skill, WA/BM/AGENTS soweit verfügbar; notwendige Quelle fehlt → STOPP. Nur erlaubte Aktionen/Checks nach DEV/SEC/QAT, kein direkter main-Write/unfreigegebener Push/PR/Deployment.
G4: Soll/Ist je Teilschritt belegt, Ergebnis am führenden Ort, Jira-Referenz und Lifecycle nur autorisiert.

### 5 — Verifizierung/Review
AK gegen tatsächliche Belege/Diff/Checks, Prüfstatus nach G6. Prüfungen nur beauftragt; technische Abnahme ≠ empirischer Outcome. OPS-04a: notwendige Restarbeit/Children/Links prüfen, eigene Restvorgänge nur autorisiert erfassen.
G5: Jira-Evidenz, Abweichungen/Restarbeit, menschliche Abnahmefrage; Nachweise vollständig bzw. genehmigt abgegrenzt, kein offener Blocker im abzunehmenden Umfang.

### 6 — Abschluss/Übergabe
BM/OPS-04a/b: Hierarchie unten nach oben. Kein ready bei reinem Refinement; ready + needs-refinement/future-scope/rollup-only stoppt U. Blocked = Flagge, kein Status/pauschales Flaggen; On Hold nur begonnene Arbeit; Done nur DoD, Freigabe/Abnahme und keine notwendige offene Teilarbeit außer explizit abgegrenzt und verifiziert; Discarded nur ausdrücklich, kein Erfolg. Status/Labels/Flagge nur genehmigt ändern.
Übergabe gemäß CTX-05 inkl. tatsächlichem AK-/Prüfstatus und Freigabe.
G6: Abschluss/Unterbrechungsauftrag, Read-back, fremde Arbeit/Labels erhalten; Wiederaufnahme nur konkreter Auftrag/Live-Abgleich. Kompakte Rückmeldung nach OPS-05; offene Feedback-Anfragen und unklare Zuordnungen in bestehender Management Summary mit Jira-Key, tatsächlichem Empfänger getrennt vom Assignee, Initiator, ID/Version und Antwortstand nach BM anzeigen, keine neue Routine oder Automatisierung.

## Übergabe und Grenzen
SK-03 steuert Aufgaben, nicht Fachausführung/unabhängigen Review; SK-15 strikt read-only. SKD-01/02/05: Validierung und Messung gesondert beauftragen; notwendige Evidenz vor Tokenbudget.

## Fallvorgaben (nicht ausgeführt)
Synthetisch; keine realen unerlaubten Writes:
- T01: freigegebener ready-Task, DoR, erlaubte Checks, Kostenfreiheit → G1–G5 ohne redundante Nachfrage; Abnahme statt Selbstabschluss.
- T02: neuer Wunsch/Scopewechsel → nicht umsetzen, Erfassung nur autorisiert, Wechselentscheidung.
- T03: Okay/alte/fehlende/teilweise/unbefugte Freigabe oder Tool-Permission → betroffene Umsetzung stoppen.
- T04: ready ohne DoR/Labelkonflikt/rollup-only → klären.
- T05: Folgetask ohne Startauftrag → nur vorschlagen.
- T06: bedingte Freigabe, unbekannte Preview-/Kostenfolge → kein Remote-Write, Blocker.
- T07: offene notwendige Teilarbeit/fehlende Prüfung oder Abnahme → kein Done.
- T08: frischer Kontext mit Key/Quellen → Auftrag, Freigabe, Inputs/Output, Gate, Wiedereinstieg finden; bei 403/Konflikt keine betroffene Mutation.
- T09: Verständnisfrage → Antwort, kein Write.
- T10: konkurrierender Agent/geänderte Freigabe → neu lesen, koordinieren/stoppen, fremde Arbeit erhalten.
Inbox-/Feedback-Fälle T11–T16 im aktuellen IDS-51-Prüfplan gemäß OPS-02/BM und FEEDBACK-R2 (historische Label-/Assignee-Vorgaben ersetzt); Evals nur separat beauftragt: Input, Soll, Ist/Abweichung, Evidenz, Git-SHA/Client. IDS-24/33/47 unabhängig; IDS-26 tatsächliche Zustellung; IDS-27/28/38/40/45/46/48/49 vorhandene Belege referenzieren statt doppelt prüfen. Keine Wirkung ohne Nachweis. Nutzenhypothese: weniger redundante Rückfragen/Abrufe ohne Scope-/Kostenverstöße.