# Initial Vitest coverage baseline (IDS-198)

Source base: `e255cad41ddb75d05bf97379868f918603d52b7b`. Vitest 5.1.2 with V8 coverage 5.1.2, Node 26.13.1. 645 tests in 45 files passed. All 100 executable src files are included, including those never imported by the unit suite. Type declarations and non-executable assets are outside instrumentation. The four global thresholds are the measured percentages rounded down to one decimal place. They are initial regression floors, rather than a claim of adequate product coverage.

| Metric     | Covered / total | Baseline | Threshold |
| ---------- | --------------: | -------: | --------: |
| statements |     3665 / 6441 |    56.9% |     56.9% |
| branches   |     4425 / 8154 |   54.26% |     54.2% |
| functions  |      992 / 2004 |    49.5% |     49.5% |
| lines      |     2873 / 4732 |   60.71% |     60.7% |

## File inventory

Each cell shows covered/total and the measured percentage. Review uncovered business paths in IDS-114, with independent test oracles. UI-level coverage remains a separate browser-test topic. No coverage report source code has been copied into this inventory.

| File                                      |       Statements |         Branches |        Functions |            Lines |
| ----------------------------------------- | ---------------: | ---------------: | ---------------: | ---------------: |
| `src/AnalysisHeader.tsx`                  |         0/8 (0%) |        0/10 (0%) |         0/5 (0%) |         0/6 (0%) |
| `src/AnalysisLayout.tsx`                  |        0/66 (0%) |        0/57 (0%) |        0/23 (0%) |        0/47 (0%) |
| `src/App.tsx`                             |  63/149 (42.28%) |  35/153 (22.87%) |    9/54 (16.66%) |  56/119 (47.05%) |
| `src/AppDialogs.tsx`                      |     1/7 (14.28%) |      1/8 (12.5%) |     1/6 (16.66%) |        1/5 (20%) |
| `src/Bench.tsx`                           |     2/3 (66.66%) |   10/19 (52.63%) |     2/3 (66.66%) |       2/2 (100%) |
| `src/FullscreenButton.tsx`                |    6/18 (33.33%) |    3/13 (23.07%) |        1/5 (20%) |     6/16 (37.5%) |
| `src/Home.tsx`                            |   19/22 (86.36%) |   44/54 (81.48%) |    8/11 (72.72%) |      17/20 (85%) |
| `src/LiberoPicker.tsx`                    |   26/59 (44.06%) |   40/81 (49.38%) |   10/19 (52.63%) |   25/41 (60.97%) |
| `src/Lineup.tsx`                          | 115/224 (51.33%) | 244/356 (68.53%) |    38/79 (48.1%) |  94/174 (54.02%) |
| `src/LineupPlayerCard.tsx`                |       5/5 (100%) |     24/24 (100%) |       1/1 (100%) |       5/5 (100%) |
| `src/LiveCourtParts.tsx`                  |   15/17 (88.23%) |   49/52 (94.23%) |     4/6 (66.66%) |    14/16 (87.5%) |
| `src/LiveMatchDialogs.tsx`                |         0/8 (0%) |        0/43 (0%) |         0/8 (0%) |         0/7 (0%) |
| `src/LiveMatchEditor.tsx`                 |  26/185 (14.05%) |     38/200 (19%) |     4/41 (9.75%) |  24/140 (17.14%) |
| `src/LiveScoutingSidebar.tsx`             |   69/109 (63.3%) |   61/158 (38.6%) |      20/50 (40%) |      54/72 (75%) |
| `src/LiveTeamSheet.tsx`                   |  58/134 (43.28%) |  84/251 (33.46%) |   19/53 (35.84%) |   50/85 (58.82%) |
| `src/MatchAnalysis.tsx`                   |         0/6 (0%) |        0/20 (0%) |         0/5 (0%) |         0/6 (0%) |
| `src/MatchDateField.tsx`                  |    9/101 (8.91%) |   26/91 (28.57%) |     1/28 (3.57%) |    9/82 (10.97%) |
| `src/MatchFields.tsx`                     |     2/3 (66.66%) |       6/6 (100%) |        1/2 (50%) |     2/3 (66.66%) |
| `src/MatchHeader.tsx`                     |       6/12 (50%) |   32/41 (78.04%) |       4/10 (40%) |       6/12 (50%) |
| `src/OppViews.tsx`                        |   77/192 (40.1%) |  203/358 (56.7%) |   26/73 (35.61%) |  67/141 (47.51%) |
| `src/OpponentEditorControls.tsx`          |       7/14 (50%) |    4/17 (23.52%) |    4/11 (36.36%) |    7/11 (63.63%) |
| `src/OpponentLightRotation.tsx`           |       4/16 (25%) |    2/13 (15.38%) |       3/12 (25%) |       3/15 (20%) |
| `src/OpponentLiveDialogs.tsx`             |        0/47 (0%) |        0/50 (0%) |        0/24 (0%) |        0/35 (0%) |
| `src/OpponentLiveViews.tsx`               |   25/95 (26.31%) |  41/117 (35.04%) |    6/37 (16.21%) |    23/63 (36.5%) |
| `src/OpponentRosterEditor.tsx`            |   13/36 (36.11%) |      28/50 (56%) |    3/18 (16.66%) |   13/31 (41.93%) |
| `src/OpponentRosterSheet.tsx`             |        0/32 (0%) |        0/34 (0%) |        0/13 (0%) |        0/17 (0%) |
| `src/PointHistory.tsx`                    |    6/18 (33.33%) |   11/51 (21.56%) |     1/3 (33.33%) |    6/17 (35.29%) |
| `src/PointsDistribution.tsx`              |         0/7 (0%) |        0/34 (0%) |         0/3 (0%) |         0/6 (0%) |
| `src/PreparedLineups.tsx`                 |   25/55 (45.45%) |  62/128 (48.43%) |    2/17 (11.76%) |   24/43 (55.81%) |
| `src/QuickAnalysisView.tsx`               |    4/35 (11.42%) |       0/101 (0%) |        0/16 (0%) |    4/33 (12.12%) |
| `src/QuickPlayerTable.tsx`                |    9/43 (20.93%) |       0/105 (0%) |        0/22 (0%) |    9/34 (26.47%) |
| `src/RallyView.tsx`                       | 156/292 (53.42%) | 229/446 (51.34%) |   22/86 (25.58%) | 139/211 (65.87%) |
| `src/RefereeSheet.tsx`                    |       9/10 (90%) |     2/6 (33.33%) |     5/6 (83.33%) |     6/7 (85.71%) |
| `src/ReportView.tsx`                      |     5/97 (5.15%) |       0/170 (0%) |        0/54 (0%) |     5/69 (7.24%) |
| `src/RosterEditor.tsx`                    |  34/111 (30.63%) | 125/213 (58.68%) |    5/31 (16.12%) |    32/93 (34.4%) |
| `src/SetTactics.tsx`                      |     1/30 (3.33%) |        0/51 (0%) |        0/16 (0%) |     1/24 (4.16%) |
| `src/Setup.tsx`                           |   22/41 (53.65%) |  42/102 (41.17%) |    5/13 (38.46%) |   21/37 (56.75%) |
| `src/SetupActionBar.tsx`                  |     6/7 (85.71%) |   26/27 (96.29%) |        4/5 (80%) |     6/7 (85.71%) |
| `src/SetupTopBar.tsx`                     |       1/1 (100%) |       0/0 (100%) |       1/1 (100%) |       1/1 (100%) |
| `src/SubCount.tsx`                        |       7/7 (100%) |       8/8 (100%) |       3/3 (100%) |       6/6 (100%) |
| `src/TeamManagement.tsx`                  |   10/36 (27.77%) |    7/24 (29.16%) |    4/22 (18.18%) |    8/22 (36.36%) |
| `src/UnforcedErrorSheet.tsx`              |         0/6 (0%) |         0/6 (0%) |         0/3 (0%) |         0/5 (0%) |
| `src/alerts.ts`                           |  69/160 (43.12%) |  49/143 (34.26%) |    9/42 (21.42%) |  59/109 (54.12%) |
| `src/analysis.ts`                         | 181/346 (52.31%) | 122/322 (37.88%) |  76/127 (59.84%) | 117/206 (56.79%) |
| `src/attackOrder.ts`                      |     12/12 (100%) |       6/6 (100%) |       2/2 (100%) |     11/11 (100%) |
| `src/attackReportSort.ts`                 |   25/26 (96.15%) |   26/28 (92.85%) |    12/13 (92.3%) |      19/20 (95%) |
| `src/court.ts`                            | 124/133 (93.23%) | 105/113 (92.92%) |     19/19 (100%) |     90/90 (100%) |
| `src/domain/match/lineupFix.ts`           | 138/152 (90.78%) | 180/242 (74.38%) |    39/40 (97.5%) |     95/100 (95%) |
| `src/domain/match/matchEngine.ts`         | 132/137 (96.35%) | 169/176 (96.02%) |     34/34 (100%) |   100/100 (100%) |
| `src/domain/rally/rallyEngine.ts`         |     82/82 (100%) | 108/111 (97.29%) |       9/9 (100%) |     63/63 (100%) |
| `src/domain/ratings/ratings.ts`           |       6/6 (100%) |     24/24 (100%) |       1/1 (100%) |       4/4 (100%) |
| `src/eventId.ts`                          |       2/2 (100%) |       0/0 (100%) |       1/1 (100%) |       1/1 (100%) |
| `src/features/export/csvCell.ts`          |       9/9 (100%) |       6/6 (100%) |       4/4 (100%) |       9/9 (100%) |
| `src/features/export/matchCsv.ts`         |     99/99 (100%) |   48/51 (94.11%) |     27/27 (100%) |     67/67 (100%) |
| `src/i18n.ts`                             |     16/16 (100%) |      7/8 (87.5%) |       4/4 (100%) |       8/8 (100%) |
| `src/infrastructure/export/browserCsv.ts` |     13/13 (100%) |       4/4 (100%) |       3/3 (100%) |     12/12 (100%) |
| `src/liberoPhase.ts`                      |     10/10 (100%) |   23/24 (95.83%) |       3/3 (100%) |       7/7 (100%) |
| `src/liberoSelection.ts`                  |   61/63 (96.82%) |    48/52 (92.3%) |     22/22 (100%) |     43/43 (100%) |
| `src/lineupSuggestions.ts`                |    12/13 (92.3%) |   13/14 (92.85%) |       3/3 (100%) |       8/8 (100%) |
| `src/liveTeamView.ts`                     |    25/29 (86.2%) |   15/26 (57.69%) |      12/16 (75%) |   18/19 (94.73%) |
| `src/main.tsx`                            |         0/3 (0%) |       0/0 (100%) |       0/0 (100%) |         0/3 (0%) |
| `src/matchDate.ts`                        |       5/5 (100%) |       6/6 (100%) |       4/4 (100%) |       5/5 (100%) |
| `src/matchIdentity.ts`                    |       4/4 (100%) |     5/9 (55.55%) |       1/1 (100%) |       4/4 (100%) |
| `src/matchPreparation.ts`                 |   51/53 (96.22%) |  111/125 (88.8%) |      19/20 (95%) |   44/46 (95.65%) |
| `src/matchRoster.ts`                      |   30/31 (96.77%) |   36/38 (94.73%) |     14/14 (100%) |     20/20 (100%) |
| `src/matchShape.ts`                       |       9/9 (100%) |     54/54 (100%) |       9/9 (100%) |       7/7 (100%) |
| `src/matchStats.ts`                       | 105/116 (90.51%) | 100/118 (84.74%) |     16/16 (100%) |     78/78 (100%) |
| `src/opp.ts`                              | 283/315 (89.84%) | 294/343 (85.71%) |    56/61 (91.8%) | 206/222 (92.79%) |
| `src/opponentDraft.ts`                    |       9/9 (100%) |       5/5 (100%) |       6/6 (100%) |       5/5 (100%) |
| `src/opponentRoster.ts`                   | 142/151 (94.03%) | 171/213 (80.28%) |   49/51 (96.07%) | 110/112 (98.21%) |
| `src/opponentRotation.ts`                 |     42/42 (100%) |   46/49 (93.87%) |       9/9 (100%) |     36/36 (100%) |
| `src/ownRotationFilter.ts`                |      19/20 (95%) |   11/14 (78.57%) |     10/10 (100%) |     12/12 (100%) |
| `src/pointDistribution.ts`                |     71/71 (100%) |   70/71 (98.59%) |       8/8 (100%) |     55/55 (100%) |
| `src/preparedMatch.ts`                    |     6/7 (85.71%) |   34/36 (94.44%) |       3/3 (100%) |       6/6 (100%) |
| `src/quickAnalysis.ts`                    | 121/122 (99.18%) |   96/103 (93.2%) |     24/24 (100%) |   96/97 (98.96%) |
| `src/recentSetHistory.ts`                 |   44/46 (95.65%) |   42/44 (95.45%) |       2/2 (100%) |     35/35 (100%) |
| `src/receptionGuidance.ts`                |       1/1 (100%) |       5/5 (100%) |       1/1 (100%) |       1/1 (100%) |
| `src/resumeContext.ts`                    |   78/93 (83.87%) | 179/223 (80.26%) |   30/32 (93.75%) |   54/64 (84.37%) |
| `src/roster.ts`                           |   48/49 (97.95%) |      52/65 (80%) |   21/22 (95.45%) |   35/36 (97.22%) |
| `src/rosterAutosave.ts`                   |   77/78 (98.71%) |   90/93 (96.77%) |     26/26 (100%) |     57/57 (100%) |
| `src/rosterDialogFocus.ts`                |   23/34 (67.64%) |   17/45 (37.77%) |    8/11 (72.72%) |   22/30 (73.33%) |
| `src/rosterSort.ts`                       |   13/98 (13.26%) |     5/60 (8.33%) |       5/20 (25%) |   13/88 (14.77%) |
| `src/rotation.ts`                         |       3/3 (100%) |       0/0 (100%) |       2/2 (100%) |       2/2 (100%) |
| `src/scoring.ts`                          |   53/72 (73.61%) |   56/77 (72.72%) |   13/15 (86.66%) |   40/51 (78.43%) |
| `src/setterLineup.ts`                     |     11/11 (100%) |     10/10 (100%) |       5/5 (100%) |       7/7 (100%) |
| `src/setupContracts.ts`                   |       0/0 (100%) |       0/0 (100%) |       0/0 (100%) |       0/0 (100%) |
| `src/shared/ui/InfoDot.tsx`               |    3/21 (14.28%) |        3/6 (50%) |       1/10 (10%) |    3/11 (27.27%) |
| `src/shared/ui/formatPercent.ts`          |       4/4 (100%) |       4/4 (100%) |       1/1 (100%) |       3/3 (100%) |
| `src/shared/ui/ratingScales.ts`           |       7/7 (100%) |       0/0 (100%) |       0/0 (100%) |       7/7 (100%) |
| `src/storage.ts`                          | 267/292 (91.43%) | 342/388 (88.14%) | 100/108 (92.59%) | 195/204 (95.58%) |
| `src/substitutions.ts`                    |     38/38 (100%) |   32/37 (86.48%) |     16/16 (100%) |     27/27 (100%) |
| `src/testTeams.ts`                        |     22/22 (100%) |     12/12 (100%) |     11/11 (100%) |     11/11 (100%) |
| `src/types.ts`                            |     12/12 (100%) |       0/0 (100%) |       0/0 (100%) |     12/12 (100%) |
| `src/useBackdropCancel.ts`                |     3/24 (12.5%) |        0/25 (0%) |     1/7 (14.28%) |    3/18 (16.66%) |
| `src/useLiveMatchActions.ts`              |  37/181 (20.44%) |       0/120 (0%) |     1/51 (1.96%) |  37/130 (28.46%) |
| `src/useMatchController.ts`               |   19/63 (30.15%) |        0/22 (0%) |     1/15 (6.66%) |      19/50 (38%) |
| `src/useMatchLifecycle.ts`                |  34/167 (20.35%) |  14/137 (10.21%) |    7/34 (20.58%) |  32/115 (27.82%) |
| `src/useMatchResume.ts`                   |  43/253 (16.99%) |     6/250 (2.4%) |     1/32 (3.12%) |  43/220 (19.54%) |
| `src/useSetupController.ts`               |  56/229 (24.45%) |  63/233 (27.03%) |   12/77 (15.58%) |  45/173 (26.01%) |
| `src/utils.ts`                            |     13/13 (100%) |    14/16 (87.5%) |       2/2 (100%) |       9/9 (100%) |
