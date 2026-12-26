---
name: quality-engineering
description: "Bewertet Teststrategie, Coverage, Regression und CI bei konkreten Qualitätsfragen oder Abdeckungslücken. Fachliche Anbindung IDS-204."
---

# Quality Engineering

Nutze AGENTS.md für gemeinsame Regeln, Freigaben und Grenzen. Wähle diese Methode bei einer konkreten Frage zur Qualitätssystematik, Teststrategie, Regression oder CI-Abdeckung.

- **Eingaben:** freigegebenes Soll/AK, Risiken, vorhandene Tests, Coverage-, Regression- und CI-Evidenz, tatsächliche Werkzeug-/Versionsgrenzen.
- **Vorgehen:** relevante fachliche Pfade und Risiken bewerten, gültige Befunde wiederverwenden, Abdeckungslücken priorisieren und kleinste geeignete Prüfmethoden empfehlen. Unabhängiges Soll und belastbare Kennzahlen definieren; Coverage-Schwellen begründen.
- **Ergebnis:** kompakte risikobezogene Qualitätsstrategie, Lücken, Kriterien und Empfehlung mit Evidenzgrenzen.
- **Abgrenzung:** testing-validation führt konkrete Testplanung/-ausführung, code-review unabhängigen Review, feature-implementation Umsetzung. Fachliche Anbindung IDS-204; keine zusätzliche Test-, CI-, Installations- oder Implementierungsfreigabe.

Beispiel: vorhandene Regressionsevidenz einem kritischen Pfad zuordnen und gezielte Lücke benennen. Grenzfall: grüne CI ohne fachlichen Sollbeleg rechtfertigt keine Abnahme.
