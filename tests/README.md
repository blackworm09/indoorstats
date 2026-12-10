# Local regression tests

## Environment

Validated with Node.js 26.13.1, npm 12.2.3,
Vitest 5.1.2 and Vite 6.4.6.

## Commands

- npm test: run all tests once.
- npm run test:watch: rerun tests during development.
- npm run lint: TypeScript validation.
- npm run build: production compilation.

## Scope

- Scoring: set limits, winning margins and point totals.
- Match completion: regular set confirmation, match outcomes and state transitions for both teams.
- Rotation: gaining service through point and scoring stat events, followed by own points.
- Statistics: attack efficiency and derived kill rate.
- Storage: roundtrip, missing data, invalid JSON and quota errors.

Use synthetic fixtures and independently established expectations.
Oracle reference: IDS-41, confirmed cases T01-T04, T06 and MC01-MC13 (RF02).
Never use customer data or credentials in tests.

## Limitations

This initial suite does not establish full regression coverage.

- Match completion UI, confirmation dialogs, report navigation,
  input restrictions after completion and reopening a completed set
  are not covered by the Node tests.
- MC14 characterizes the existing manually confirmed set transition.
  It does not establish a normative rule or test the manual confirmation UI.
- Complete match sequences through the browser remain untested.
- Complex rotation sequences, libero rules and substitutions.
- Negative efficiency semantics, empty samples, additional
  statistical aggregation and legacy rating formats.
- Alert thresholds, sample sizes, windows and reset behavior.
- Rally deduplication, undo, redo, reload and legacy data.
- Archive and team switching, browser workflows, reports,
  CSV exports and visual behavior.

The watch command is provided but has not been validated.
The suite does not establish release readiness or field effectiveness.

The temporary failure-control case is not retained in the suite.

Work item: IDS-41.
