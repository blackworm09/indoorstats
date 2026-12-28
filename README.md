# IndoorStats

Indoor volleyball scouting and match analysis application built with React, TypeScript, Vite and Tailwind CSS.

Product requirements, approved architecture decisions and working agreements are maintained in [Confluence](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/65669). Work items and approvals are maintained in [Jira IDS](https://indoorstats.atlassian.net/browse/IDS). This repository documents the technical implementation and its evidence.

## Architecture

IndoorStats uses an incrementally modularized monolith. The approved Architecture & Coding Standards (ARCH-01–13) are maintained in the [Working Agreements](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/131082). See [AGENTS.md](AGENTS.md) for technical working instructions.

### Module map

| Area                     | Main implementation and responsibility                                                                                                                                                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bootstrap                | `src/main.tsx`: application entry, local data session and test-team initialization.                                                                                                                                                                                                                |
| App shell                | `src/App.tsx`, `src/AppDialogs.tsx`, `src/MatchHeader.tsx`: composition, team context, navigation and application dialogs.                                                                                                                                                                         |
| Match state              | `src/useMatchController.ts`: authoritative active match state, saved-state references, persistence coordination and session-local undo/redo history.                                                                                                                                               |
| Lifecycle and resume     | `src/useMatchLifecycle.ts`, `src/useMatchResume.ts`, `src/resumeContext.ts`: match transitions, pause/resume and editor restoration.                                                                                                                                                               |
| Home and setup           | `src/Home.tsx`, `src/Setup.tsx`, `src/useSetupController.ts`, `src/SetPreparation.tsx`, `src/features/setBreak/`: match selection, preparation and editor drafts.                                                                                                                                  |
| Live scouting            | `src/RallyView.tsx`, `src/useLiveMatchActions.ts`, `src/LiveMatchDialogs.tsx`, `src/UnforcedErrorSheet.tsx`, `src/OppViews.tsx`: event capture and live interactions. `src/LiveTeamSheet.tsx` (Us / Them) holds subs, lineup fixes and liberos, `src/OpponentRosterSheet.tsx` the opponent roster. |
| Teams and rosters        | `src/TeamManagement.tsx`, `src/RosterEditor.tsx`, `src/LiveMatchEditor.tsx`, `src/OpponentRosterEditor.tsx`: team and match roster editing.                                                                                                                                                        |
| Domain transitions       | `src/domain/rally/rallyEngine.ts`, `src/domain/match/matchEngine.ts`, `src/domain/match/lineupFix.ts`, `src/domain/ratings/ratings.ts`: rally and match transitions and rating semantics.                                                                                                          |
| Domain helpers           | `src/scoring.ts`, `src/court.ts`, `src/roster.ts`, `src/opp.ts`, `src/substitutions.ts` and related focused modules.                                                                                                                                                                               |
| Contracts and validation | `src/types.ts`, `src/setupContracts.ts`, `src/matchShape.ts`, `src/preparedMatch.ts`, `src/matchPreparation.ts`.                                                                                                                                                                                   |
| Analysis                 | `src/MatchAnalysis.tsx`, `src/QuickAnalysisView.tsx`, `src/ReportView.tsx`, `src/analysis.ts`, `src/matchStats.ts`, `src/quickAnalysis.ts` and related analysis modules.                                                                                                                           |
| Persistence              | `src/storage.ts`: browser-local persistence, validation integration, stored match lifecycle and compatibility handling.                                                                                                                                                                            |
| Export                   | `src/features/export/matchCsv.ts`: CSV content generation; `src/infrastructure/export/browserCsv.ts`: browser delivery.                                                                                                                                                                            |
| Shared presentation      | `src/shared/ui/`, `src/index.css`, `src/i18n.ts`: shared presentation, design tokens and localization.                                                                                                                                                                                             |

### Responsive UI

The [responsive UI decisions](https://indoorstats.atlassian.net/wiki/spaces/IS/pages/28082177) are implemented through focused presentation modules in `src/shared/ui`. Use the following entry points when changing a shared value.

| Area              | Shared definition                                                          | View responsibilities                                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controls          | `buttonStyles.ts`, `inputStyles.ts`                                        | Select the size, team and focus variant. Keep labels, input validation, native control behavior and specialized rating, keypad and player interactions in the view.               |
| Shell and headers | `layoutStyles.ts`, `src/index.css`                                         | `App` composes the active screen. `TopBar`, `MatchHeader` and `LineupHeader` supply content. `AnalysisHeader` belongs to the report.                                              |
| Columns           | `layoutStyles.ts`                                                          | Preserve live statistics/scouting 47:53, lineup tools/court 62:38 with statistics, court/tools 46:54 otherwise, and rotation sheet 60:40. `AnalysisLayout` owns detail placement. |
| Actions           | `src/SetupActionBar.tsx`                                                   | Use the [action placement](#action-placement) rules for screens and dialogs. `MatchRosterLimitNotice` owns the roster warning.                                                    |
| Dialogs           | `overlayStyles.ts`, `src/rosterDialogFocus.ts`, `src/useBackdropCancel.ts` | The view controls save, discard and cancel. Mark covered content inert. The calendar uses the native top layer.                                                                   |
| Courts            | `courtStyles.ts`, `src/LiveCourtParts.tsx`, `src/LineupPlayerCard.tsx`     | Map positions, roles and selections in the feature. Live, lineup and team tiles have different information densities.                                                             |
| Statistics        | `statisticsStyles.ts`, `formatPercent.ts`, `ratingScales.ts`               | Keep sample thresholds, missing values, counts and net efficiency with their current definitions. Scroll wide tables locally.                                                     |

Resize and rotation change the layout with CSS. Keep active editors, pending rally selections, analysis filters and scrollable content mounted across breakpoints. The responsive Playwright cases use synthetic data and exercise touch controls, rotation and dialog state.

#### Action placement

Use `text-sm` (14 px at the default root size) for standard button labels. Header and action row labels share navigation typography across breakpoints. Keep the score, plus/minus signs, dedicated keypads and player numbers visually distinct. Reduce spacing on narrow screens and allow labels to wrap.

Use the standard 44 px height for all header buttons, including TO, End Set, icons and analysis controls. Use `standardChoice` or `standardButton` for standard controls with narrow horizontal padding. Reserve compact variants for dense content such as local filters. In `ActionRow`, both slots stretch to the tallest action, including a 56 px large action or a wrapped label. Keep warnings centered and never clip translated text.

Use the same positions on phones, tablets and desktops. Decide by what an action does in the current screen.

| Position                    | Action                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| Header left                 | Home and navigation back from a standalone view                                              |
| Header                      | Title, score and view tabs such as Live, Quick, Detail or Lineup                             |
| Header right                | Settings, fullscreen and a sheet's close control                                             |
| Bottom left                 | Previous workflow step, cancel or keep editing                                               |
| Bottom right                | Next, confirm, save, apply, start the match or set, and advance to the next set              |
| Beside the affected content | Filters, sorting, player selection, field edits, card controls and actions on a single match |

Place `SetupActionBar` after the scrolling content. Pass the left controls as `secondary`, an optional warning as `notice` and the right controls as children. In compact dialogs use `ActionRow` at the end of the dialog. Keep the primary action last in keyboard order. Allow labels to wrap and the row to grow. Avoid a second copy for another breakpoint.

Use a leading left or right chevron followed by the destination for step navigation. Center the team switch in the lineup header. Place Clear all at the top right of the court it clears. Render Start Set only when ready, on the right like every forward action.

In set preparation, `PreparationActions` owns the row across all tabs. Back moves through the workflow, including from the analysis tabs inside a set break. In standalone analysis, Back changes views. Live score commands stay with the score, including the command that opens the end-set dialog. The final confirmation belongs at the bottom right of that dialog.

Below 640 px, `SetupLink` uses short translated step names. Keep the team context in the screen and restore the full destination and team name on wider displays. Match-end actions share 16 px labels and 56 px minimum height. Team selection and creation share the standard 14 px size.

Keep rating symbols and labels inside each target. Preserve rating order and the center hit area when an Info control overlaps a corner. Give longer attack labels room before changing type size. Keep share and efficiency together on wide court tiles and allow them to wrap as separate values on narrow tiles. Let the row grow with the tallest tile.

The row positions controls passed to it. It cannot infer an action's role from a label or move a button out of a custom header. When adding a flow, check the rendered slot, visible position and actual transition in the [browser suite](tests/README.md#accessibility-and-visual-regression-ids-199).

#### Changing shared UI

- **Size and radius** — Start in `src/index.css`. The control scale uses `--spacing-control-compact` (36 px), `--spacing-control` (44 px), `--spacing-control-large` (56 px) and `--radius-control` (8 px). Use the shared button and input variants first. Specialized controls can use `min-h-control`, `size-control` and `rounded-control` directly. Keep compact controls at least 44 x 44 on touch screens. The narrow score grid and calendar also depend on this size.
- **Spacing** — `--spacing-page` supplies the 16/20 px page inset, sheet padding and the matching negative margins of the sticky detail bar. `headerFrame` owns the top edge. `action-insets` supplies side and bottom safe areas for action rows.
- **Repeated interactions** — Reuse `TeamSwitch` for the two team buttons. Pass the selected side, callback and translated labels from the view. Keep confirmation state in the lineup. Report sections with the same frame use `reportCard` in `statisticsStyles.ts`.
- **Screen changes** — Use normal layout flow for persistent actions. `PreparationActions` keeps one start control after the scrolling area at every width. Its height can grow with the label. Test long content and both sides of the breakpoint. The [browser checks](tests/README.md#accessibility-and-visual-regression-ids-199) cover layout, focus, draft continuity and screenshot review.

#### View and component inventory

The [IDS-220](https://indoorstats.atlassian.net/browse/IDS-220) inventory starts at [3c14f20](https://github.com/blackworm09/indoorstats/tree/3c14f20c58c7c0f9715744b1e8dbe3d1f70eb2fc/src). The [IDS-213 integration](https://github.com/blackworm09/indoorstats/tree/d410c145cceb3bf6956bd2e74f4e533b229c84aa/src) updates navigation, preparation and analysis. Names below identify modules under `src/` with the `.tsx` extension. The owner map above locates the shared classes for each group.

- **Application and navigation** — `main` mounts `App`. Home, teams, setup and set preparation fill the shell. Live and analysis share `MatchHeader` and `MatchNav` and keep the active scout mounted. `AppDialogs` holds settings and global confirmations. Storage and recovery notices are in `App`.
- **Home and teams** — `Home` uses `SetupTopBar`, recent match actions and large resume/new-match targets. `FullscreenButton` is reused by setup, lineup and match headers. `TeamManagement` combines team selection, sticky team context, `RosterEditor` and `SetupActionBar`.
- **Preparation** — `Setup` combines team selectors, `MatchFields`, the native `MatchDateField` dialog and roster steps. `SetPreparation` opens `features/setBreak/FirstLineup` or `SetBreak`. Both use `Lineups`, `LineupEditor`, `CourtSix`, `LineupPanels` and the shared `PreparationActions`. Without scouting, `RefereeSheet` sits beside the rotation picker on wide screens. During a break, `SetTactics` and `TheirTactics` supply statistics. The editor stays in one column when statistics are absent. `Lineup` and `OppViews` use `LineupHeader`, `LineupPlayerCard` and the shared court rows. `OpponentRosterEditor` coordinates opponent preparation. `OpponentEditorControls` retains the role and number keypad.
- **Scouting** — `RallyView` places the active court before `LiveScoutingSidebar` below `lg`. `LiveCourtParts`, `OpponentLiveViews` and `OpponentLightRotation` supply tiles, rotation controls and opponent distributions. Rating targets, attack heat, tactical alerts and `SubCount` retain their domain-specific scales.
- **Live dialogs** — `LiveMatchDialogs` coordinates set results, lineup and `LiveMatchEditor`. The latter and `OpponentRosterSheet` reuse the roster editor and action bar. `LiveTeamSheet` uses `Bench` and `LiberoPicker`. `OpponentLiveDialogs` contains substitution and libero sheets. `UnforcedErrorSheet` preserves the long-press guard.
- **Analysis** — `MatchAnalysis` selects `QuickAnalysisView` or `ReportView`. Both reuse `AnalysisHeader`. `features/analysis/AnalysisBlock` and `AnalysisBlocks` supply Quick and `PauseSheet`, with `QuickPlayerTable` and `SetHistory`. Quick uses its own drag controls. `features/detail/DetailPage` uses `AnalysisLayout`, `DetailBar`, `DetailOverview`, `DetailTables` and locally scrolling `DetailTable`. `ImpactReport` and `MatchLog` keep the report-specific content. `shared/ui/InfoDot` and filter menus are local disclosures.

The score and rotation controls reflow at 380 CSS pixels. Viewport steps are `sm`, `md`, `lg` and `xl`. Container steps include `@md` in tactics, `@2xl/quick` and `@4xl/quick` in analysis, and `@4xl/lineup` for the lineup with statistics. A column's available width determines those container transitions.

### Ownership and dependency direction

- The app composes features; domain transitions should remain independent of React, DOM and concrete browser storage.
- The match controller owns authoritative active match state. Lifecycle and resume controllers coordinate transitions and restoration without introducing a second authoritative match state.
- Team master data, editor drafts, archived snapshots, derived statistics and visual state have distinct responsibilities.
- Preserve existing storage keys, event contracts, identifiers, Resume V1 and established failure semantics.
- Prefer shared business rules where the semantics genuinely match; own-team, opponent, statistical and legacy behavior must not be silently unified.

This is an implementation map, not a claim that every existing import meets the target dependency direction. Controllers still derive some contracts from storage, and `useLiveMatchActions.ts` uses a compatibility export from `OpponentRosterEditor.tsx`. These observations do not authorize additional refactoring.

Architecture baseline and accepted limitations: [IDS-156](https://indoorstats.atlassian.net/browse/IDS-156), including the R5b2 closure and R6 documentation scope.

## Local development

Use the repository's existing Node/npm environment and lockfile. Install dependencies only in an authorized context.

    npm run dev

The development script uses Vite. Consult `package.json` for the current commands and options.

## Checks

    npm test
    npm run test:coverage
    npm run typecheck
    npm run lint
    npm run analyze
    npm run build

See [tests/README.md](tests/README.md) for scope, browser fixtures, CI and evidence limitations.

## Delivery

Follow the approved Jira scope, [AGENTS.md](AGENTS.md) and Working Agreements. The repository uses a main integration branch, scoped work branches and pull requests. Check current CI, review, preview, production and cost requirements before delivery. A local change or a successful build is not release authorization.
