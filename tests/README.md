# Local regression tests and quality checks

## Environment

The R5b2 regression baseline was validated with the existing Node.js 26.13.1, npm 12.2.3, Vitest 5.1.2 and Vite 6.4.6 environment. Consult the current package.json, lockfile and CI workflow rather than assuming these versions remain current.

## Commands

| Command                              | Purpose                                                         |
| ------------------------------------ | --------------------------------------------------------------- |
| `npm test`                           | Run the configured Vitest suite once.                           |
| `npm run test:coverage`              | Run the same suite once with V8 coverage and global thresholds. |
| `npm run test:watch`                 | Run Vitest in watch mode.                                       |
| `npm run test:resume`                | Run all 66 IDS-146 roster and resume cases in Chromium.         |
| `npm run typecheck`                  | TypeScript check (`tsc --noEmit`).                              |
| `npm run lint`                       | ESLint static checks (zero unsuppressed warnings or errors).    |
| `npm run build`                      | Vite production build.                                          |
| `npm run analyze`                    | Fallow full local analysis; inherited findings are reported.    |
| `npm run analyze:ci -- --base <sha>` | Fallow audit of introduced issues against a verified Git base.  |

Run only authorized checks in the verified repository and environment. The watch command is available but is not independently validated by the R6 documentation change.

## ESLint quality gate (IDS-197)

The Flat Config in `eslint.config.js` covers JavaScript, TypeScript (including TSX), React, Hooks and JSX accessibility. ESLint 10.17.0, @eslint/js 10.0.1, typescript-eslint 8.77.0, @eslint-react/eslint-plugin 5.30.9, eslint-plugin-react-hooks 7.1.1 and eslint-plugin-jsx-a11y-x 0.2.1 are pinned development dependencies. The traditional React and jsx-a11y plugins did not declare ESLint 10 support at integration time. The maintained ESLint 10 alternatives avoid incompatible peer overrides. The official Hooks plugin owns overlapping lifecycle rules. Pure naming conventions are outside this initial gate.

`npm run lint` is a blocking, deterministic local check. Inline configuration is disabled; three obsolete inline disable comments were removed. The baseline is the ESLint-native `eslint-suppressions.json`, with an exact count for each affected file and rule. New rules, increased counts, unsuppressed warnings and unused suppressions cause a failing check. The baseline must only decrease during ordinary cleanup and must be reviewed when edited. The count mechanism cannot distinguish a replacement of an existing violation by a different violation of the same rule in the same file.

The initial inventory at base `a7ebdc37a73afd4dcccff6a6e49dbeb54a142855` covers 163 linted files, with 143 existing findings in 47 files. The file/rule breakdown is in [eslint-suppressions.json](../eslint-suppressions.json). IDS-205 owns validation and staged resolution of these candidates.

| Category                                                                                | Candidates | Initial review priority                                           |
| --------------------------------------------------------------------------------------- | ---------: | ----------------------------------------------------------------- |
| Hooks lifecycle, dependency arrays, refs, purity, immutability and memoization          |         18 | High for correctness-sensitive paths; confirm each finding.       |
| React reconciliation and rendering (16 index keys, 48 flushSync, 1 children prop)       |         65 | Medium; inspect intentional flushSync behavior and key stability. |
| JSX accessibility interactions, roles and tab order                                     |         19 | Medium; prioritize critical live interactions.                    |
| TypeScript and JavaScript unused values, expressions, assignments, regex and whitespace |         41 | Low to medium, depending on behavior.                             |

For detailed suppressed diagnostics, run the local ESLint executable with `--format json` and inspect `suppressedMessages`. After correcting a finding, explicitly run `npm run lint -- --prune-suppressions` and review the resulting baseline reduction. Do not regenerate the baseline to accept new findings. Static JSX checks do not prove accessibility of rendered UI; browser checks remain a separate scope.

### Legacy browser harness exception (IDS-205 R15-D1)

The 48 occurrences of `flushSync` in the twelve explicitly named historical browser fixtures were classified as intentional test infrastructure. These fixtures drive React roots using direct browser DOM operations and synchronously inspect the results. [React documents synchronous DOM updates](https://react.dev/reference/react-dom/flushSync) for integrations that require them and [recommends async `act`](https://react.dev/reference/react/act) for new React tests.

The Flat Config disables only `@eslint-react/dom-no-flush-sync` for the twelve exact file paths. Production code and newly added test files retain the rule as an error. The corresponding 48 temporary suppressions were removed (131 ? 83). The existing harness source and assertions are preserved. No new dependencies or other configuration changes are required.

### Intentional object-rest exclusions (IDS-205 R15-D2)

The JavaScript and TypeScript unused-variable rules use the documented [`ignoreRestSiblings` option](https://eslint.org/docs/latest/rules/no-unused-vars#ignorerestsiblings). Destructuring with a rest object intentionally omits fields in match persistence, opponent start rotations, synthetic teams and malformed or legacy test fixtures. Twelve previously suppressed diagnostics represent these deliberate omissions. Other unused locals, parameters, underscore-prefixed names and unused rest objects remain errors, verified using synthetic positive and negative inputs in JS, CJS and TS.

The obsolete no-op `flash` callback and its unused completed-rally message path were removed. The active notification path, pending rally trail and domain commit remain in use. The baseline falls from 83 to 69 suppressions, including one React Hooks purity diagnostic that is no longer emitted after the no-op callback removal. The remaining seven unused historical browser-fixture helpers need a separate duplicate-code cleanup. The product edits remove eight net source lines before formatting. The existing required formatting of `useLiveMatchActions.ts` adds 215 and removes 64 lines compared with the edited pre-format source, retiring its one obsolete fingerprint (139 to 138). Three targeted regression tests exercise the rally snapshot handoff, score correction and set completion persistence/retry path.

### Stable React list identities (IDS-205 R15-D3)

The 16 existing array-index-key diagnostics were corrected using stable front/back court-row identities, rotation numbers, metric-column labels and fixed empty-form slots. Archive rows retain their stored identity and metadata, history entries carry their source event or alert identity, and repeated rally trail text remains visible. The presentation helper `withOccurrenceKeys` assigns a per-identity occurrence suffix so duplicate historical identities stay distinct without depending on the positions of unrelated entries. It does not modify persisted records, event IDs, display order or selection values.

Four regression tests cover duplicate keys, history filtering, rendered repeated history entries and every player statistic column including empty groups. The ESLint baseline falls from 69 to 53 and three obsolete Prettier fingerprints are removed (138 to 135). Fallow dead-code remains at zero. A comparison against the same-formatted Git base attributes 622 additions and 224 deletions to pure formatting of the three older files, with 101 additions and 84 deletions in the subsequent existing-source changes. The new key utility has ten lines. All existing quality gates retain their settings.

### Complete React effect dependencies (IDS-205 R15-D4)

The eight existing exhaustive-deps diagnostics were corrected in the match completion token, legacy rally editor hydration, roster pointer and focus lifecycle, live alert/lineup/set completion effects, and undo/redo controller. The legacy editor still releases only at the explicit RallyView mount boundary using the already installed React version's documented [Effect Event](https://react.dev/reference/react/useEffectEvent). Roster timers use stable callbacks and cleanup captures the actual pending map. The alert effect reacts to the same current match and court inputs as visible alerts and preserves the existing first-render and duplicate protection. The standard [exhaustive-deps rule](https://react.dev/reference/eslint-plugin-react-hooks/lints/exhaustive-deps) stays enabled for all files.

Four browser regressions exercise saved legacy editor dismissal, redo invalidation after a new score correction, exactly-once alert logging and pointer/focus retention while a jersey row is sorted. A focused unit test verifies restoring the saved text selection and row visibility only once. ESLint suppressions fall from 53 to 45. Two formatting fingerprints are retired (135 to 133). Comparison with the same-formatted Git base separates pure formatting (+34/-39 lines) from existing product edits (+26/-22 lines). No dependency or gate settings changed.

## Fallow static analysis (IDS-196)

Fallow 3.59.1 is pinned as a local MIT-licensed dev dependency with platform-specific signed binaries from the npm registry. The repository launcher disables telemetry and update checks on all platforms; no cloud, agent installation, AI calls, automatic fixes or extra PR posting permissions are required.

Run `npm run analyze` for the full dead-code, dependency, duplicate and complexity inventory. For CSS and Tailwind-token analysis run `npm run analyze -- health --css`. Full analyses can exit 1 because the inherited backlog is still present. JSON reports can be generated with `--format json --fail-on-issues`. Exit 2 indicates execution or configuration failure; other unusual exits also require investigation. No fix is applied.

The PR gate runs `npm run analyze:ci` with the pull request base SHA from GitHub Actions and full Git history, comparing findings against that commit. Inherited findings are excluded, worsened complexity and counted new warnings/errors fail. CSS token drift is configured as an error; other styling findings remain advisory according to Fallow severity. Domain modules may import other domain modules and neutral contracts. Contracts may only depend on other contracts within the application. The rule pack also bans direct UI-library imports from domain files. The browser fixture scripts are support entries because existing HTML harnesses load them directly; this explains two advisory scope-risk warnings on initial adoption. No tests were removed. Fallow does not prove domain behavior, indirect dependency purity, or semantic color assignments; it only detects statically represented imports and style candidates.

Initial baseline (main `d39222f6796f0fccf9c34e1201ba4e2ef04a1f24`): [Fallow inventory](fallow-inventory.json). IDS-205 owns validation and removal of candidates. There are 57 dead-code candidates (31 exports, 24 types, 2 duplicate exports), zero cycles/architecture-policy violations, 38 clone groups (19 of 114 scanned files; 10.59% duplication by lines), 146 complexity candidates (43 critical, 38 high, 65 moderate; coverage estimated), and 122 styling candidates (115 token drift, 6 dead surface, 1 selector complexity). Overlap with existing ESLint findings is possible. Review actual consumers and intentional test duplication before cleanup. Static-estimated coverage is not measured Vitest coverage.

All candidate details use source paths/locations and tool metrics, without copied source fragments or dynamic data. The PR audit uses the current base rather than the historical inventory, so no suppression file needs to be maintained. The inventory is a starting point for IDS-205.

### Formatting-aware PR audit (IDS-205)

A Prettier baseline reduction can expand physical line counts and change clone/coverage attribution even when existing program logic stays the same. The regular PR command still runs the original Fallow audit first. If that audit fails with complexity or clone findings confined to verified retired Prettier-baseline files, `scripts/fallow-audit.mjs` verifies the original PR base, the exact old file fingerprints, the unchanged pinned formatter and policy configuration, and the formatted head files. New dead code, styling, diff-risk findings, other failing gates, unexpected report schemas and findings outside the eligible scope are not eligible for the retry.

For eligible changes, the wrapper temporarily formats the matching original-base files with the same Prettier version and configuration as the head. It writes the resulting comparison tree using a separate temporary Git index and an unreferenced local commit object whose parent is the actual PR base. The real index, branch and working files are preserved. The audit logs both commit identities and the exact list of normalized files, then runs the full existing Fallow gate on the comparable base. The original audit output stays visible. All rules, thresholds, changed-file comparisons and exit codes remain enforced. The fallback runs only for an explicitly supplied base (normally a full SHA from CI); other Fallow CLI options keep the direct audit behavior. For an unadjusted diagnostic report use `node scripts/fallow.mjs audit --base <sha> --format json`.

IDS-205 R15-B originally failed the raw audit because format normalization expanded inherited line counts (LineupSheet 339→671, OppLineupSheet 300→609), changed CRAP attribution and produced differently fingerprinted clone groups. The normalized audit identifies the 17 complexity and two clone groups as inherited, without raising thresholds or introducing a suppression. The isolated synthetic negative probes confirmed that an unused new export fails the raw gate without retry and an increased cyclomatic complexity in a retired-baseline file fails the normalized gate as well. The focused Vitest policy suite checks eligibility and refusal cases. Normalization uses local Git objects and the existing dependencies; no additional CI runner or external service is involved.

### Unused declarations cleanup (IDS-205 R15-C1)

At main commit `0adb61594d110ce4ef5d02272a80bfe834557314`, the current local inventories reported 143 ESLint suppressions and 56 Fallow dead-code candidates (30 unused value exports, 24 unused type exports, two duplicate export names). The first cleanup removes six unused imports and one unreachable local closure, two obsolete re-exports, and unnecessary export modifiers from eleven module-local values/functions and all 24 module-local types. Existing callers, including dynamic browser-fixture imports, were checked; needed implementations and locally referenced types remain in their original modules. The app package is private. A formatted-base comparison confirms the exact reviewed edits in all 25 affected existing source/test files.

The post-change inventory is 136 ESLint suppressions, 19 Fallow dead-code candidates (17 unused value exports under review and two duplicate export names), zero unused type exports and zero new finding IDs. The full Fallow dead-code command still returns 1 for the remaining backlog; the unchanged PR audit is the merge gate. The two differently scoped duplicate helpers, dormant domain constants/functions, and intentional object-rest omissions in storage and tests require their own review. OppViews and its heat re-export were deferred because the existing Fallow audit attributes shifted lines in that already formatted file as worsened complexity. The previous historical inventory remains a reference, and 23 obsolete Prettier fingerprints were removed in this group (165 → 142). No new suppression or threshold change was introduced. A targeted regression test covers the existing impact-report set score, attack efficiency and player net points using synthetic events. This addresses the line-coverage regression caused by formatting the affected files.

### Unused declarations follow-up (IDS-205 R15-C2)

Starting from `965cbe168a00265da397aeb8b8849d04a6ed7718`, the follow-up removes nine unused value exports with no source or test consumers, two unused imports in `OppViews`, and three unused function parameters. The unused `deleteArchive` compatibility method in `openLocalData` was also confirmed to have no callers. Active archive deletion continues through `deleteSavedMatch`. All actual report, scoring, storage and test consumers retain their existing code paths. The two CSV mock signatures retain their typed argument contracts.

The local inventory falls from 136 to 131 ESLint suppressions, 19 to 10 Fallow dead-code candidates and 142 to 141 Prettier fingerprints. The remaining Fallow candidates are eight unused opponent-view exports and two duplicate names with distinct implementations. Intentional object-rest exclusions and historical harness-specific rules remain for separate classification. The historical browser-helper cleanup was deferred after Fallow detected additional clone groups across those fixtures. No dependency, workflow, suppression addition or threshold change is included.

### Dead-code completion (IDS-205 R15-C3)

Starting from `190234a08cc8260a20d4e3916e0565a153de60c2`, the remaining seven unused opponent-view re-exports were removed and `heat` became private to `OpponentLiveViews`. The opponent efficiency helper is named `oppEfficiency`, and the UI rally constructor that generates an ID is named `newRally`. The domain rally constructor and own-team efficiency helper retain their existing contracts. All direct consumers and the event-ID regression test were updated. The full Fallow dead-code inventory reports zero findings (10 → 0). Two formatting fingerprints were retired for edited files (141 → 139). The existing ESLint, Fallow and coverage gates continue to apply.

## Vitest coverage gate (IDS-198)

The project uses the version-matched @vitest/coverage-v8 5.1.2 provider. `npm run test:coverage` runs the existing Node Vitest suite once and produces text, JSON (full and summary) and HTML reports in the ignored `coverage/` directory. Open `coverage/index.html` locally. CI runs this command in place of its previous plain unit-test command, with the same tests and no external upload or extra AI services.

Coverage includes executable JavaScript/TypeScript under `src/`, including never-imported files. Type declarations and non-executable assets are outside instrumentation, and no executable product files are excluded. The initial [coverage baseline](coverage-baseline.md) documents all four metrics and per-file gaps. Global minimum thresholds are derived by rounding the measured baseline down to one decimal place: statements 56.9%, branches 54.2%, functions 49.5%, lines 60.7%. Thresholds are reviewed with the baseline and should increase as meaningful tests are added. A failing threshold fails the command and CI. The initial thresholds guard aggregate regression; per-file or risk-specific coverage targets require separate evidence and agreement. Coverage alone cannot establish correctness or browser/device behavior.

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

### Team parity and regression paths (IDS-167)

Use the same rally and roster facts when comparing sides. Preserve missing opponent history, player IDs, jersey numbers and capture boundaries. This map describes the implementation and points to checks, with product decisions tracked separately.

| Path                   | Shared rule or intentional difference                                                                                                                                                                         | Regression tests in `tests/unit/`                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Roster and lineup      | `activePlayers` uses own IDs. `knownOpponents` uses the match roster or reconstructs known numbers for legacy matches.                                                                                        | match-roster, opponent-roster, ids-213-set-break                    |
| Court and rotation     | `rotateSlots` serves both sides. `courtState` replays IDs and `oppCourt` respects the capture anchor and slot mapping.                                                                                        | rotation, rotation-capture-regression                               |
| Bench and returns      | `subStatusOf` and `substitutionRule` bind the return to the original starter. `legalOpponentSubs` uses bank eligibility alone when the start is unknown.                                                      | lineup-fix, live-team-view                                          |
| Event acceptance       | `substitution` checks own eligibility with an active roster. `validOpponentRosterEvent` checks bank and role for roster substitutions. Stronger opponent validation and limit display remain open in IDS-166. | match-engine, live-team-view                                        |
| Libero and corrections | Team-specific replacement identities and rest events survive rotation. A lineup correction is distinct from a substitution.                                                                                   | libero-phase, libero-selection, lineup-fix                          |
| Rally and score        | `attackWinner` uses the attacking side. Own stats and opponent point events stay distinct. `pointWinner` excludes manual adjustments from rotation and the point strip.                                       | rally-engine, scoring, point-history, ids-138-score-correction      |
| Analysis               | Quick and detail use shared sample and scouting rules. `terminalPoints` handles duplicates and winner conflicts separately from the strip.                                                                    | ids-213-analysis, ids-213-quick, ids-213-detail, point-distribution |
| Resume and storage     | A saved draft belongs to its snapshot. A failed save must preserve the prior state. Match existence, play and completion are separate checks.                                                                 | resume-context, match-lifecycle, storage                            |
| Export                 | One CSV builder handles both sides with optional opponent sections.                                                                                                                                           | csv-export, csv-security                                            |

For browser flows use the Playwright first-lineup, set-break, live-roster, point-history and responsive specs. Runtime performance comparisons remain under IDS-152.

## Risk-based regression extension (IDS-114)

The R04 baseline on main `1d384ec976358c019a0e6054560d5bea62f0ccfe` had 645 tests in 45 files. The [IDS-198 coverage baseline](coverage-baseline.md) identified gaps without deciding the intended sport-science definitions. The R04 review builds on QAT-02 and the individually approved domain decisions (Domain Model V10); historical draft metrics and numeric alert thresholds remain proposals.

| Risk area                                   | Existing coverage retained                                                                                                 | R04 targeted extension / remaining boundary                                                                                                                                                                                                |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Point and set scoring, rotations            | scoring, match-completion, rotation, rotation-capture-regression                                                           | Whole six-side-out sequence for each team; pre-point rotation and counts must agree.                                                                                                                                                       |
| Rally actions, identity and Undo/Redo       | rally-engine, match-engine, match-history, event-id, point-distribution                                                    | Integrated reception/recycle/kill, one point, first-attack setter credit, Back/Undo/Redo plus saved snapshot.                                                                                                                              |
| Statistics, ratings and opponent separation | statistics, ratings-boundaries, quick-analysis, point-history, csv-export                                                  | Empty denominators, actual zero, legacy grade, weighted set/player totals, opponent event and manual point exclusion. Negative efficiency is current behavior, meaning remains IDS-89.                                                     |
| Libero, substitution and opponent lineup    | libero-phase, libero-selection, lineup-fix, live-team-view, opponent-roster, opponent-libero-pass, ids-161-162-set-tactics | Existing focused cases cover phase changes, roster and capture boundaries; no duplicated assertions.                                                                                                                                       |
| Setup, persistence and failure paths        | match-preparation, match-lifecycle, resume-context, storage, roster-autosave                                               | Integrated saved rally and undo/redo; preserve existing invalid input/Quota/stale/archive tests. Browser interaction and physical device checks remain IDS-42.                                                                             |
| Alerts and attack board                     | statistics (efficiency only)                                                                                               | Current catalog characterization: minimum samples, inclusive difference, per-set reset, rolling window, on-court filter, side-out, first-attack phase, crunch, ranking and board denominators. Confirm thresholds separately under IDS-10. |

The new tests use synthetic IDs and hand-derived scores/counts, with no product source changes. The alert suite is an explicitly marked characterization of existing behavior, including unapproved threshold constants. Do not treat those assertions as a normative sport-science decision. No quantified coverage target increase or new threshold agreement is implied by these additions.

## Browser regression fixtures

`tests/browser/` contains synthetic browser fixtures for IDS-146 and IDS-156. These complement the Node suite with selected application and interaction checks.

The existing `tests/browser/ids-156-rally.cjs` runner uses Node and an installed Chromium browser with a local Vite server on `127.0.0.1:41731`. It accepts a browser executable path and an optional `--setup-only` argument. Read the runner and verify the current environment, fixture scope and authorization before execution.

Browser fixture availability does not mean that all fixtures run through `npm test` or CI. These cases are not comprehensive production end-to-end coverage.

## Playwright browser and responsive gate (IDS-42)

Install the locked npm dependencies and the Chromium headless shell, then build and test:

```sh
npm ci --no-audit --no-fund
npx playwright install chromium --only-shell
npm run build
npm run test:e2e
```

Playwright Test 1.66.1, playwright and playwright-core are pinned together (Apache-2.0, Node >=20). The Chromium shell is supplied by Playwright (161.0.8219.4). The suite uses a dedicated Vite preview server bound to 127.0.0.1:41732 with strict port checking and no server reuse. It tests the real production bundle, with a new browser context per case, synthetic fixtures and browser request routing confined to the loopback origin. External font requests are blocked. Seeds are applied once per context, so reload exercises genuine localStorage persistence.

| Flow                       | Evidence expected                                                                                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup                      | Create a match, select six starters, confirm lineup and start at 0:0.                                                                                                |
| Rally / resume (EN and DE) | Record actions, pause, reload, resume selected attacker, score 1:0, undo and redo.                                                                                   |
| Substitution and libero    | Substitute via team sheet, select libero, retain score and verify persisted event kinds.                                                                             |
| Set completion             | Win at 25:20, confirm set end and enter next-set preparation.                                                                                                        |
| Analysis / CSV             | Quick and detail navigation, actual download with synthetic opponent.                                                                                                |
| Responsive                 | Four touch viewports (390x844, 844x390, 768x1024, 1024x768), team-sheet open/close, orientation change, touch target and horizontal viewport bounds, score retained. |

Failure traces and screenshots stay under ignored `test-results/`. Run `npx playwright show-trace <path-to-trace.zip>` locally. CI installs only Chromium headless and its Linux dependencies after the existing build, then executes the same suite once. No external analysis platform, retry policy or account is required. The viewport checks are emulation; physical devices remain IDS-44, and the axe and visual checks are described below. No product behavior is changed.

## Accessibility and visual regression (IDS-199)

The browser E2E command also runs axe-core 4.14.1 via @axe-core/playwright 4.14.1 (MPL-2.0, Node >=22.12, compatible with the locked Playwright 1.66.1). Scans cover WCAG 2.0/2.1/2.2 A and AA rules in home, setup, live, team sheet, quick analysis and detail analysis, with a synthetic unnamed-button detection case. The exact rule, impact and node target multisets in [accessibility-baseline.json](e2e/accessibility-baseline.json) reflect the existing product at main commit a003d651ea18399dbbf0cc875f8527b6a06f174a. A rule is never globally disabled; increases or changes to targets/impact fail, and verified removals require a narrow baseline reduction. Initial baseline: 18 occurrences across six views, seven distinct targets, two rules. IDS-205 R15-B enables browser zoom and includes each visible rotation sign and timeout count in the translated accessible name. Before correction, the existing axe suite reproduced all 18 occurrences. After correction, the unchanged baseline check observed empty arrays in all six views; the 18 verified obsolete entries were removed. The English and German live tests check the visible labels, accessible names, timeout count updates and axe results. The six baseline arrays now require zero findings. Automated scans do not establish full WCAG conformance, keyboard interaction, screen-reader usability, or physical-device behavior.

The separate `npm run test:visual` compares eight unmasked PNG screenshots against versioned references in `tests/e2e/visual-references/<platform>/`. The real production bundle runs on the same isolated local preview server. Fixed Chromium, clock, timezone, locale, scale, viewport, disabled animations, hidden caret and blocked external fonts improve repeatability. Pixelmatch threshold 0.1 and max differing pixel ratio 0.001 limit minor raster differences. The original cases are `home.png`, `live-tablet.png`, `team-sheet-phone.png` and `detail.png`. IDS-220 adds four German cases with a deterministic synthetic match.

| Reference                 | Viewport   | Expected content                                  |
| ------------------------- | ---------- | ------------------------------------------------- |
| `quick-phone.png`         | 390 x 844  | Quick analysis with populated blocks              |
| `set-break-landscape.png` | 844 x 390  | End-of-set score, navigation and pause statistics |
| `lineup-tablet.png`       | 1024 x 768 | Own lineup, statistics and confirmation actions   |
| `set-start-phone.png`     | 320 x 568  | Confirmed lineups and a reachable start action    |

Normal runs require reviewed images for all eight cases. Paul approved all eight Linux images from [PR #77, run 52331883158](https://github.com/blackworm09/indoorstats/actions/runs/52331883158) on 28 December 2026 after the capture and repeat comparison passed. The one-time upload was removed in 95c68d1. The separate responsive suite also exercises each set-break tab in German and English at 320, 639, 640 and 1024 pixels. It enlarges the start control to 84 px and checks the header, scrolling region and footer for overlap.

The `control-sizing.spec.ts` cases check narrow rating labels and hit targets, opponent efficiency, short step names, dialog words and matching type sizes in team management and after the match. Check each local control for overflow even when the page itself fits.

Check 14 px label sizes across header and workflow controls, excluding the score adjustment symbols. Check header button heights with desktop mouse input in both languages. Touch emulation alone can mask compact controls. Check the heights of both action slots with long labels and large confirmation buttons.

For [action placement](../README.md#action-placement), scope workflow buttons to `[data-action-slot="secondary"]` or `[data-action-slot="primary"]` in the active footer or dialog. Check both the slot and the visible position after resizing, then exercise the action. Check that Start Set is absent until ready and then aligns with the right edge of the action row while Back stays on the left. Check the centered header team switch and the court-local Clear all button. The responsive cases cover preparation, team management and the next set from a saved analysis. Open the current match row for that analysis. Resume goes straight to preparation. The first-lineup and match cases also check the transition to the next step.

OS-specific references are kept separate; runner/browser changes require repeatability checks and reviewed replacement images.

### Initial reference acceptance

The initial Ubuntu CI run 51286813548 on PR #55 captured four candidates in the ignored directory and uploaded only the PNGs for review (232475-byte archive, one-day retention). Paul approved the four Linux images on 23 December 2026; the exact candidate bytes are versioned in `tests/e2e/visual-references/linux/`. The one-time capture and upload steps have been removed. CI compares the accepted references and never generates or updates them. Missing, partial, or mismatching references fail normal comparisons. Local Windows candidate capture and repeatability checks use the same test but are separate from accepted Linux references. To preview locally in PowerShell after building:

```powershell
$env:VISUAL_CANDIDATES = '1'
npm run test:visual -- --update-snapshots=missing
npm run test:visual
Remove-Item Env:VISUAL_CANDIDATES
```

Only the explicit candidate mode writes into the ignored directory. Regular comparisons use updateSnapshots=none. Approved images can be versioned only after review; never automatically accept a failing screenshot. Normal CI does not upload traces or screenshots. Initial Linux capture used the existing capped standard runner. Normal CI uses the same standard runner without an additional workflow, analysis service, or AI.

## Dependency review gate (IDS-203)

The official GitHub Dependency Review Action v5.0.0 (MIT, commit a1d282b36b6f3519aa1f3fc636f609c47dddb294) runs in the existing PR job immediately after checkout and before npm installation. It compares dependency changes against the PR base through GitHub's dependency graph and fails for newly introduced known vulnerabilities at any severity (low, moderate, high or critical), including runtime, development and unknown scopes. The existing `contents: read` permission is sufficient. No PR comment, external OpenSSF Scorecard lookup, AI call, additional runner or automated dependency change is configured.

The native dependency review in the PR Files changed tab and Dependabot alerts/security updates remain available. Review package and lockfile diffs, advisories, licenses, and deployment implications for each dependency change. The automatic gate concerns known added dependency risks detectable by GitHub at review time; existing vulnerable dependencies, unsupported ecosystems, incomplete dependency graph data, or undisclosed vulnerabilities require separate review. License approval remains a human policy decision; the action adds no license allowlist. Results are in job logs and the Actions summary. The upstream action can upload an oversized summary (>1 MiB) with one-day retention; the current public-repository and zero-spend-stop conditions apply. No artifact-upload step or branch-protection change is added.

## Workflow syntax and formatting gates (IDS-200)

Actionlint 1.7.12 checks workflow syntax, expressions, job/step references and supported GitHub Actions constructs when workflow files change. CI downloads the official Linux amd64 release into the ephemeral runner, verifies the pinned SHA256 before extraction and executes it with shellcheck and pyflakes integrations disabled (identical configuration locally and in CI). No new runner, external analysis service or PR-comment permissions are required. The Windows amd64 release and checksum are available at [actionlint v1.7.12](https://github.com/rhysd/actionlint/releases/tag/v1.7.12). After extracting and verifying the archive, run from the repository root:

```powershell
<path-to-actionlint.exe> -shellcheck= -pyflakes=
```

Prettier 3.10.3 is pinned (MIT). Its configuration uses existing project style: two spaces, single quotes, semicolons, 120-column print width, trailing commas, LF. Check formatting without modifying any files:

```sh
npm run format:check
npm run format -- src/example.ts
```

The second command deliberately formats only paths supplied by the developer. It is not invoked by CI. The checker enumerates tracked and non-ignored untracked files supported by Prettier, normalizes CRLF to LF for cross-platform comparison, and respects .prettierignore (generated inventories, lockfile, governance instructions and local outputs). Existing unformatted files are inventoried by normalized content SHA256 in .prettier-baseline.json. An unchanged inherited finding passes; a new or edited unformatted file fails, and obsolete entries must be removed after formatting or deletion. CI also compares baseline entries to the PR base, rejecting additions or changed fingerprints. First integration can accept only byte-identical normalized content from the verified base. The `node scripts/format-check.mjs --inventory` command prints the current inventory for review; it never writes the baseline. IDS-205 owns staged cleanup. No broad reformat or ESLint suppression is introduced.

## Property-based regression checks (IDS-201)

fast-check 5.0.1 (MIT) runs inside the existing Vitest unit suite. Six properties exercise synthetic, bounded inputs for own and opponent rotation, per-set point counting, set completion, aggregate attack statistics, rally undo/redo, and committed event identity through local persistence. Each property runs 80 cases with seed 2012026 by default. The oracle follows IDS-41 T01–T04, QAT-02 T06, DM-BR01–03/08 and the existing event and storage contracts. Signed attack efficiency retains the current calculation pending IDS-89. The generators cover valid synthetic states and stored event sequences; they do not establish exhaustive match, UI or storage failure coverage.

Run the properties independently:

```powershell
npm test -- tests/unit/domain-properties.test.ts
```

Failures report the seed, shrunk counterexample and replay path. To reproduce a failure, substitute the reported seed, path and exact property name:

```powershell
$env:FC_SEED = '2012026'
$env:FC_PATH = '0:0'
npm test -- tests/unit/domain-properties.test.ts -t 'counts each stored point in its own set'
Remove-Item Env:FC_SEED, Env:FC_PATH
```

Replay one property at a time because the path applies to that property's generator. Override only FC_SEED to explore another deterministic sample. The existing CI coverage command runs the same properties without changes to thresholds, workflow, runner or external services.

## Mutation testing pilot (IDS-202)

Fallow 3.59.1 (MIT) is already pinned and its local mutation runner supports Vitest 5.1.2 in Node mode. The signed Windows binary was verified. The [StrykerJS Vitest runner](https://stryker-mutator.io/docs/stryker-js/vitest-runner/) is an alternative with a separate installation and configuration. The pilot demonstrates Fallow's existing capability, so reuse it for targeted investigations. No new dependency, cloud service, AI call, routine PR mutation job or minimum mutation-score gate is needed for this evaluation.

From a clean worktree, use an explicit pilot file:

```powershell
npm run test:mutation -- src/domain/lineup/rotation.ts
npm run test:mutation -- src/domain/match/scoring.ts
npm run test:mutation -- src/domain/analysis/matchStats.ts
```

The command uses the existing telemetry-disabled Fallow wrapper. It tests at most 12 covered mutants, runs one mutation worker, stops scheduling new mutants within a 90-second budget, caps measured test time per mutant at 20 seconds and disables result caching. Runner setup, dry runs and in-flight work can extend wall time. The dedicated Vitest configuration shares the regular configuration and selects the five existing scoring, rotation, statistics, domain property and rally-state regression test files. The full regular test and coverage commands retain their existing scope. The local .fallow/ directory contains generated runner code and cache files; Git, ESLint and Prettier exclude that directory. The explicit mutation Vitest config is registered as a Fallow support entry. Avoid running unrelated mutations with this focused configuration.

To inspect the candidate plan without executing tests, append `--plan`. To save a report and inspect remaining candidates locally:

```powershell
New-Item -ItemType Directory -Force local-exports/mutation | Out-Null
npm run test:mutation -- src/domain/match/scoring.ts --format json --output-file local-exports/mutation/scoring.json
node scripts/fallow.mjs mutation tasks --report local-exports/mutation/scoring.json
```

Reports remain in the ignored local-exports directory, which the coverage command does not clear. Fallow executes mutations in memory; review `worktree.changed_paths` and the Git diff after execution. By default, the tool requires a clean worktree. An exit code of zero alone does not establish a complete report: check the completion status, errors, baseline failures and mutant dispositions. Survivors and no-coverage results from a partial report are investigation candidates; they may be detected by tests outside the focused configuration. No mutation score is used as a repository-wide quality claim.

### Initial bounded baseline

Base `8c694eea3cb3aed68bb182a0dfdbcf226a44af1e`, 23 December 2026, Windows, Node 26.13.1, npm 12.2.3, Vitest 5.1.2. The normal focused baseline passed all 50 tests in five files (2.47 seconds). The initial static plan found 544 mutants across three files.

| File          | Planned | Killed | Survived | No coverage in pilot | Pending | Score of tested mutants | Wall time |
| ------------- | ------: | -----: | -------: | -------------------: | ------: | ----------------------: | --------: |
| rotation.ts   |       7 |      7 |        0 |                    0 |       0 |                    100% |   21.09 s |
| scoring.ts    |     213 |      9 |        3 |                  129 |      72 |                     75% |   21.81 s |
| matchStats.ts |     324 |      8 |        4 |                   60 |     252 |                  66.67% |   21.65 s |

All three commands exited 0, with zero baseline failures, runtime-error dispositions, timeouts or flaky dispositions, and zero files changed during execution. All three reports are **partial** because Fallow statically maps additional tests that the focused runner deliberately excludes (32, 35 and 16 respectively). Scoring and statistics also reached the mutant cap. Fallow classified 7 rotation and 2 scoring kills as test errors, which can include wrapped property assertion failures. The score is limited to the tested mutants. The initial wider rotation run on the full test configuration had 4 kills, 1 flaky disposition, 2 pending and a time-budget-limited report, with duplicate test-title warnings in recent-matches.test.ts and roster-bundle.test.ts. These inherited titles are candidates for IDS-205 review.

Seven survivors in the focused pilot:

| Location                             | Mutation IDs                                                                   | Investigation                                    |
| ------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------ |
| scoring.ts:116,118 `suggestedServer` | `9c22a1218c83d140`, `40f4b1a340d97228`, `ef6f25e1b78bf903`                     | Loop boundary and set-filter checks              |
| matchStats.ts:61,63 `countedSetIds`  | `83d9f39e5cd9d10f`, `990160b939ce839d`, `79ccf84ba57fb3ee`, `e4ca8bab51704bde` | Reception qualification and setter-credit guards |

These are unconfirmed test-gap candidates for further review with the full suite and the approved scoring/setter semantics. Neither product logic nor test expectations were changed.

Three additional authored in-memory controls ran in 23.27 seconds (exit 0; outside the automatic mutation score). The existing properties detected the incorrect one-point winning margin (`diff >= 2` to `diff >= 1`) and incorrect positive treatment of attack errors (`(line.plus - line.minus) / line.total` to `(line.plus + line.minus) / line.total`). The integer-score control (`diff >= 2` to `diff > 1`) survived as expected for tested integer inputs. This demonstrates detection and survival without modifying source files or accepting any equivalent-mutant verdict. For reproduction, use Fallow's [authored mutant document](https://fallow.tools/docs/cli/mutation/) with these exact source paths and replacements as `--mutants <ignored-json-path>` on a bounded run.

After finalizing the runner configuration, a second pilot reproduced all counts, the seven survivor IDs and the three authored control dispositions (rotation 15.06 s, scoring 16.76 s, statistics 13.21 s, controls 17.20 s). Both pilot runs used --allow-dirty only for verified tooling changes in the isolated implementation worktree; no source or unit-test files were modified. The second raw reports are retained locally under local-exports/mutation. The original ignored coverage output was cleared by the separate coverage run. The pilot is a local, opt-in measurement. Future full-scope or risk-based CI integration requires reliable test identification, full report semantics, measured runner cost and explicit acceptance.

## CI

`.github/workflows/ci.yml` runs for pull requests targeting `main` on opened, synchronize and reopened events. The workflow uses Ubuntu 24.04, Node.js 26.13.1 and:

1. actionlint (when workflow files change)
2. Dependency Review Action (added dependency vulnerability check)
3. `npm ci --no-audit --no-fund`
4. `npm run format:check` (PR base from event)
5. `npm run test:coverage` (one unit-suite execution)
6. `npm run typecheck`
7. `npm run lint`
8. `npm run analyze:ci` (PR base from event)
9. `npm run build`
10. `npx playwright install --with-deps chromium --only-shell`
11. `npm run test:e2e` (includes axe)
12. `npm run test:visual` (accepted Linux references)

Verify the current workflow and actual check results for each delivery. CI is not evidence of physical tablet, touch, focus, production deployment or field effectiveness.

## Accepted baseline

[IDS-156 R5b2 closure](https://indoorstats.atlassian.net/browse/IDS-156?focusedCommentId=11164) records the accepted regression evidence at main commit `74d18c5714fb8b18860d9ba75e7a886340d13a7f`, including 455 passing unit tests in 35 files, typecheck/build results and selected browser checks, with documented limitations.

These are historical, source-bound results, not a new test execution. R6 is a documentation-only delivery; do not report reused results as newly executed checks.

### Remaining findings and historical roster checks (IDS-167, phase 6)

Local inventory on 2026-12-31, working tree based on `9a0289a5`, Fallow 3.59.1 with Istanbul input. Reproduce with `npm run test:coverage -- --maxWorkers=1`, `npm run analyze -- --format json` and `npm run analyze -- health --css --format json`. The full health gate remains red. The base audit checks regressions separately.

- No dead-code or boundary issues reported. Of 123 complexity findings, 38 were critical, 29 high and 56 moderate. Prioritize rally transitions, lineup editing and resume restoration by failure impact and branches. The top three cyclomatic scores were RallyView 113, LineupSheet 99 and OppLineupSheet 98. These scores do not measure runtime. Preserve transition and draft tests before splitting state ownership. IDS-152 is required before changing replay or caching.
- Nine clone groups remain. Five involve test fixtures or runners. Keep independent scenarios and expected results. Two mirror controller or dialog wiring, where a shared mutable object could obscure ownership. The other two involve live UI and court replay. Check team-specific actions and late opponent capture before extracting further shared logic.
- The standard 3 px border utility replaced arbitrary values without changing the compiled width. Styling findings fell from 66 to 65, including 52 remaining token findings, eight complex selectors and five potentially unused styles. Check actual responsive states before changing dimensions or deleting conditional styles.

### AK03 follow-up after the resume migration (IDS-167)

The full inventory on 2026-12-31 reported seven remaining clone groups. None requires a second owner of a match rule.

- Four test groups cover isolated storage and DOM setup in IDS-136/139 and separate failed-write assertions in IDS-156. Keep fixture state local and verify each failure independently.
- Two groups mirror a data contract at its producer and consumer. Setup reads the setup controller result. App passes values and actions to LiveMatchDialogs. Neither pair stores a second active match. App creates one useMatchController. Its lastSaved and latestGame references distinguish successful persistence from the latest UI state, including failed saves and undo.
- One group initializes and walks the set event range in both court projections. Own substitutions follow player IDs. Opponent replay uses slots and a capture boundary. Before that boundary only service history applies. Keep those loops separate so the original event index remains available. A shared replay engine would require a separate performance and compatibility assessment.

The shared rules live in `src/domain/lineup/rotation.ts` (side-out) and `liberoCoverage.ts` (P1/P6/P5 and change of covered player). See `tests/unit/rotation.test.ts` and `rotation-capture-regression.test.ts`. Light opponent scouting has no six-slot projection and can lose its rotation when service is unknown. The two live courts share `src/features/live/useCourtPress.ts`. Their context-menu entry conditions and error targets remain distinct. See `tests/e2e/court-press.spec.ts`.

### Resume regression suite (IDS-146, updated in IDS-167)

Run `npm run test:resume` separately from the production-build Playwright suite. The runner starts local Vite on 127.0.0.1 port 41731, uses the installed Chromium and synthetic memory storage, blocks off-origin requests and checks each suite's exact pass count and browser errors. Leave the port free. Reload cases remount the app with the same storage. For full browser reload and modern roster layout see `tests/e2e/live-roster.spec.ts`.

All 66 original cases failed before migration. Keep that result as historical evidence. The following three pages now exercise the supported paths in both languages.

| Page under `tests/browser/` | Cases | Current behavior and retained coverage                                                                                                                                                                                                                               |
| --------------------------- | ----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ids-146-team-resume         |    14 | Open the team through the score, edit a player name, finish the roster, close the team sheet and go Home. Verify autosave, failed writes, retry, stale storage, archive and resume.                                                                                  |
| ids-146-draft-protection    |    24 | Analysis has no competing team editor. Check protected snapshots, return to Live, analysis preferences, quota and stale writes, selection, archive and successful draft completion.                                                                                  |
| ids-146-final-fix           |    28 | Seed legacy drafts directly. Check removal and confirmation controls, identity and history. Legacy quick and opponent-change editors are consumed on mount. Test explicit dismissal, quota failure and stale writes with the supported opponent substitution editor. |

[IDS-180](https://indoorstats.atlassian.net/browse/IDS-180) replaces the old Team tab. [IDS-217](https://indoorstats.atlassian.net/browse/IDS-217) removes match details from regular live roster editing. Earlier Resume V1 drafts still need those fields. The legacy editor migration follows `src/features/live/RallyView.tsx` and `src/application/resume/useMatchResume.ts`. Preserve the original point and lineup data throughout.

### Source layout verification (IDS-167, phase 6b)

The 55 former root files now live under the owners in the [module map](../README.md#module-map). The source layout test rejects new files directly under `src/`. Keep imports, HTML entry points, lint overrides and architecture patterns aligned when moving a module.

The local comparison with phase 6 used the same Fallow version and fresh Istanbul data. All 123 complexity findings matched by filename, function, cyclomatic and cognitive complexity and CRAP score. Nine clone groups and 65 styling findings remained. The reported example for `max-w-[300px]` switched between LiveTeamSheet and OppViews, where both uses already existed. The raw audit against `9a0289a5` failed after relocation. The inventory comparison is diagnostic only.

Run `npm run analyze:ci -- --base <sha>` to check the original base first. For the flat-to-folder migration only, a failed audit can trigger one additional comparison when Git detects same-name moves from the root of `src/` and all introduced or worsened complexity and new styling findings map to those moves. New dead code, duplication, diff risk, other failing gates or incomplete counts block this retry. Formatting and relocation retries are separate.

The wrapper logs the paths and both revisions. A temporary index places the original Git blobs at the affected destinations. Only the paths change. The second audit applies the same thresholds and determines the exit status. No working files, branch refs or staged changes are updated. An isolated synthetic probe kept a moved function at cyclomatic complexity 27 green and failed an increase to 36 after the retry.

## Evidence and limitations

Record actual commands, environment, source revision or fingerprints, results, original process output and exit codes where necessary, and checks not executed. Distinguish reported execution, independent review, human acceptance and release.

Node tests and synthetic browser fixtures do not establish exhaustive rule, browser, accessibility, device, storage-failure or match-sequence coverage. Select additional authorized checks according to the affected behavior and current Working Agreements.

Keep implementation tests and technical evidence in GitHub; maintain approvals, accepted limitations and work-item evidence references in Jira.

### IDS-205 R15 remaining ESLint and formatting findings

The remaining code findings are addressed through explicit event handling, keyboard-accessible information controls, React state ownership, event timestamp creation in interaction handlers, equivalent CSV formula-prefix detection, and removal of unused historical fixture helpers. The two file-specific JSX accessibility rule options retain the named focusable player scroll region and the explicit point-history list role needed when WebKit removes list styling. Both rules remain enabled and all other lint rules remain unchanged. The formatting baseline is retired using the existing Prettier configuration for its exact file inventory. The IDS-146 browser fixtures share the existing synthetic storage isolation, synchronous mount and cleanup, run-result reporting and set-point fixture creation. The file-specific flushSync exception follows the extracted helper. Each original case and its expected result remain in its original harness.
