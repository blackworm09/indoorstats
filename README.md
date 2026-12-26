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
| Home and setup           | `src/Home.tsx`, `src/Setup.tsx`, `src/useSetupController.ts`, `src/PreparedLineups.tsx`: match selection, preparation and editor drafts.                                                                                                                                                           |
| Live scouting            | `src/RallyView.tsx`, `src/useLiveMatchActions.ts`, `src/LiveMatchDialogs.tsx`, `src/UnforcedErrorSheet.tsx`, `src/OppViews.tsx`: event capture and live interactions. `src/LiveTeamSheet.tsx` (Us / Them) holds subs, lineup fixes and liberos, `src/OpponentRosterSheet.tsx` the opponent roster. |
| Teams and rosters        | `src/TeamManagement.tsx`, `src/RosterEditor.tsx`, `src/LiveMatchEditor.tsx`, `src/OpponentRosterEditor.tsx`: team and match roster editing.                                                                                                                                                        |
| Domain transitions       | `src/domain/rally/rallyEngine.ts`, `src/domain/match/matchEngine.ts`, `src/domain/match/lineupFix.ts`, `src/domain/ratings/ratings.ts`: rally and match transitions and rating semantics.                                                                                                          |
| Domain helpers           | `src/scoring.ts`, `src/court.ts`, `src/roster.ts`, `src/opp.ts`, `src/substitutions.ts` and related focused modules.                                                                                                                                                                               |
| Contracts and validation | `src/types.ts`, `src/setupContracts.ts`, `src/matchShape.ts`, `src/preparedMatch.ts`, `src/matchPreparation.ts`.                                                                                                                                                                                   |
| Analysis                 | `src/MatchAnalysis.tsx`, `src/QuickAnalysisView.tsx`, `src/ReportView.tsx`, `src/analysis.ts`, `src/matchStats.ts`, `src/quickAnalysis.ts` and related analysis modules.                                                                                                                           |
| Persistence              | `src/storage.ts`: browser-local persistence, validation integration, stored match lifecycle and compatibility handling.                                                                                                                                                                            |
| Export                   | `src/features/export/matchCsv.ts`: CSV content generation; `src/infrastructure/export/browserCsv.ts`: browser delivery.                                                                                                                                                                            |
| Shared presentation      | `src/shared/ui/`, `src/index.css`, `src/i18n.ts`: shared presentation, design tokens and localization.                                                                                                                                                                                             |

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
