# Local regression tests and quality checks

## Environment

The R5b2 regression baseline was validated with the existing Node.js 26.13.1, npm 12.2.3, Vitest 5.1.2 and Vite 6.4.6 environment. Consult the current package.json, lockfile and CI workflow rather than assuming these versions remain current.

## Commands

| Command | Purpose |
| --- | --- |
| `npm test` | Run the configured Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run lint` | TypeScript check (`tsc --noEmit`). |
| `npm run build` | Vite production build. |

Run only authorized checks in the verified repository and environment. The watch command is available but is not independently validated by the R6 documentation change.

## Unit-test scope

`vitest.config.ts` selects `tests/unit/**/*.test.ts` in the Node environment.

The suite includes focused regression and characterization cases for:

- Scoring, set and match completion, rotation, rally transitions and match history.
- Roster and lineup preparation, substitutions, libero selection and opponent handling.
- Match lifecycle, pause/resume contracts, storage validation, failure paths and compatibility.
- Recent matches, roster editing, autosave and draft protection.
- Rating boundaries, statistics, quick analysis, point history, reception guidance and CSV generation.

Use synthetic fixtures and independently established expected results. Preserve existing regression evidence and negative cases. Never use customer data or credentials in fixtures.

Historical foundation: [IDS-41](https://indoorstats.atlassian.net/browse/IDS-41), including confirmed oracle cases T01-T04, T06 and MC01-MC13 (RF02). MC14 characterizes an existing transition and does not by itself establish a normative rule.

## Browser regression fixtures

`tests/browser/` contains synthetic browser fixtures for IDS-146 and IDS-156. These complement the Node suite with selected application and interaction checks.

The existing `tests/browser/ids-156-rally.cjs` runner uses Node and an installed Chromium browser with a local Vite server on `127.0.0.1:41731`. It accepts a browser executable path and an optional `--setup-only` argument. Read the runner and verify the current environment, fixture scope and authorization before execution.

Browser fixture availability does not mean that all fixtures run through `npm test` or CI. These cases are not comprehensive production end-to-end coverage.

## CI

`.github/workflows/ci.yml` runs for pull requests targeting `main` on opened, synchronize and reopened events. The workflow at the R5b2 baseline uses Ubuntu 24.04, Node.js 26.13.1 and:

1. `npm ci --no-audit --no-fund`
2. `npm test`
3. `npm run lint`
4. `npm run build`

Verify the current workflow and actual check results for each delivery. CI is not evidence of physical tablet, touch, focus, production deployment or field effectiveness.

## Accepted baseline

[IDS-156 R5b2 closure](https://indoorstats.atlassian.net/browse/IDS-156?focusedCommentId=11164) records the accepted regression evidence at main commit `74d18c5714fb8b18860d9ba75e7a886340d13a7f`, including 455 passing unit tests in 35 files, typecheck/build results and selected browser checks, with documented limitations.

These are historical, source-bound results, not a new test execution. R6 is a documentation-only delivery; do not report reused results as newly executed checks.

## Evidence and limitations

Record actual commands, environment, source revision or fingerprints, results, original process output and exit codes where necessary, and checks not executed. Distinguish reported execution, independent review, human acceptance and release.

Node tests and synthetic browser fixtures do not establish exhaustive rule, browser, accessibility, device, storage-failure or match-sequence coverage. Select additional authorized checks according to the affected behavior and current Working Agreements.

Keep implementation tests and technical evidence in GitHub; maintain approvals, accepted limitations and work-item evidence references in Jira.
