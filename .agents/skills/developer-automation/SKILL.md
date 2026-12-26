---
name: developer-automation
description: "Spezifiziert schlanke deterministische Entwicklerautomatisierung für wiederkehrende Aufgaben und reproduzierbare Evidenz. Technische Einführung IDS-210."
---

# Developer Automation

Nutze AGENTS.md für gemeinsame Regeln, Freigaben und Grenzen. Wähle diese Methode bei konkret beauftragter wiederkehrender Entwicklerarbeit mit erkennbarem Nutzen.

- **Eingaben:** Ziel/Scope, Git-SHA, vorhandene Skripte und CI, Umgebung, Zugriffs-, Sicherheits- und Kostengrenzen.
- **Vorgehen:** Vorhandene deterministische Werkzeuge und manuelle Alternative vergleichen. Kleinsten reversiblen Schritt wählen; Eingaben, Ausgaben, Exitcodes, Fehlerpfade, Reproduzierbarkeit und Wartbarkeit definieren. Erwartete Evidenz von tatsächlich ermittelten Ergebnissen unterscheiden.
- **Ergebnis:** kompakte Skript-/Automatisierungsspezifikation mit reproduzierbaren Nachweisen, Grenzen und verantwortlichem Menschen.
- **Abgrenzung:** Keine automatische Ausführung, zusätzlichen KI-Aufrufe, Dienste oder Installationen. Freigegebene Implementierung über feature-implementation; Prüfplanung/-ausführung über testing-validation. Technische Einführung in IDS-210.

Vor beauftragter Repo-Arbeit: lesender Git-/Scope-Preflight mit `node scripts/dev-preflight.mjs --help`; bestehende CI- und npm-Prüfungen direkt nutzen.

Beispiel: vorhandene lokale Diff-Prüfung mit Exitcode und Output wiederverwenden. Grenzfall: unbekannte Kosten oder unautorisierter Remote-Write → Stop gemäß AGENTS.md.
