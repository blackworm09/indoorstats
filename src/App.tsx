import { SetupActionBar, SetupLink } from './SetupActionBar';
import { appShell, scrollContent } from './shared/ui/layoutStyles';
import { buttonClass, primaryClass, largePrimary, largeButton } from './shared/ui/buttonStyles';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog, SettingsDialog } from './AppDialogs';
import { LiveMatchDialogs } from './LiveMatchDialogs';
import { LiveMatchEditor } from './LiveMatchEditor';
import { LiveAnalysis } from './LiveAnalysis';
import { MatchHeader } from './MatchHeader';
import type { GameState, Team, TeamSide } from './types';
import { getSetLimit, scoreForSet } from './scoring';
import { formatMatchDate } from './matchDate';
import RallyView from './RallyView';
import { analysisScore } from './quickAnalysis';
import { courtState } from './court';
import { attackByPhase, historyLog, passRows, serveRows } from './analysis';
import { createMatchCsv } from './features/export/matchCsv';
import { deliverCsv } from './infrastructure/export/browserCsv';
import { type openLocalData, type TestTeamInitialization, newId } from './storage';
import {
  requiresOpponentPreparation,
  canEditSetPreparation,
  currentSetHasPlay,
  setOwnReady,
  setOpponentReady,
} from './matchPreparation';
import { getLang, Lang, setLang, t } from './i18n';
import { Home } from './Home';
import { matchIdentity } from './matchIdentity';
import { Setup } from './Setup';
import { oppCourt } from './opp';
import { OpponentRosterSheet } from './OpponentRosterSheet';
import { SetPreparation } from './SetPreparation';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import { activePlayers } from './roster';
import { hasMatch } from './matchRoster';
import { TeamManagement } from './TeamManagement';
import { emptyOpponentDraft } from './opponentDraft';
import { canBack } from './domain/match/matchEngine';
import { useLiveMatchActions } from './useLiveMatchActions';
import { useMatchController } from './useMatchController';
import {
  readActiveMatch,
  readMatch,
  readPlayers,
  storageMessage,
  useMatchLifecycle,
  type MatchConfirmation,
} from './useMatchLifecycle';
import { usePauseSheet } from './usePauseSheet';
import { useMatchResume, type MatchView } from './useMatchResume';

type ConfirmState = MatchConfirmation | null;

export function isMatchDialogOpen(s: {
  config: boolean;
  tracking: boolean;
  ending: boolean;
  matchOver: boolean;
  showLineup: boolean;
  showOppLineup: boolean;
  requiredOpponentEditor: boolean;
  opponentRosterOpen: boolean;
}) {
  return (
    s.config ||
    (s.tracking &&
      (s.ending ||
        (!s.matchOver && (s.showLineup || s.showOppLineup || s.requiredOpponentEditor || s.opponentRosterOpen))))
  );
}
function canPrepareNextSet(view: MatchView, report: boolean, between: boolean, over: boolean) {
  return view === 'report' && !report && between && !over;
}
export function liveHeaderActions(s: {
  tracking: boolean;
  matchExists: boolean;
  preparing: boolean;
  needsOpponentLineup: boolean;
  matchOver: boolean;
  serving: boolean;
  needsLineup: boolean;
  showConfig: boolean;
  teamOpen: boolean;
}) {
  return {
    score: s.serving && !s.needsLineup && !s.showConfig && !s.teamOpen,
    team: s.tracking && s.matchExists && !s.preparing && !s.needsOpponentLineup && !s.matchOver,
  };
}
function appNotices(
  local: ReturnType<typeof openLocalData>,
  lifecycle: ReturnType<typeof useMatchLifecycle>,
  storageFailed: boolean,
  retry: () => void,
  testTeamStatus: TestTeamInitialization,
) {
  const { storageConflict, pendingCleanup, cleanupFailed, lifecycleBlocked, retryCleanup } = lifecycle;
  const noticeClass = 'bg-card px-4 py-2 text-sm wrap-anywhere';
  const storageNotice = (local.invalid || storageFailed) && (
    <div role="alert" className={`${noticeClass} text-bad`}>
      {t(local.invalid ? 'Some local data could not be read. The original data is retained.' : storageMessage)}
      {storageFailed && (
        <button className="ml-3 underline" onClick={retry}>
          {t('Retry')}
        </button>
      )}
    </div>
  );
  const lifecycleNotice = (
    <>
      {(storageConflict || local.lifecycleConflict) && (
        <p role="alert" className={`${noticeClass} text-bad`}>
          {t('Saved match data conflicts with this session. Reload before changing matches.')}
        </p>
      )}
      {pendingCleanup.length > 0 && (
        <div className={noticeClass}>
          <p role="status">{t('The match was recovered. Cleanup of the old copy is still pending.')}</p>
          {cleanupFailed && (
            <p role="alert" className="text-bad">
              {t('The old match copy could not be removed.')}
            </p>
          )}
          <button type="button" className={buttonClass} disabled={lifecycleBlocked} onClick={retryCleanup}>
            {t('Retry cleanup')}
          </button>
        </div>
      )}
    </>
  );
  const testTeamNotice = !local.invalid && testTeamStatus !== 'ready' && (
    <p role={testTeamStatus === 'failed' ? 'alert' : 'status'} className={`${noticeClass} text-mute`}>
      {t(
        testTeamStatus === 'legacy'
          ? 'Test teams will be added when you save your existing team in team management.'
          : 'Test teams could not be added on this device. Check storage and reload to try again.',
      )}
    </p>
  );

  return { storageNotice, lifecycleNotice, testTeamNotice };
}
export default function App({
  local,
  testTeamInitialization,
}: {
  local: ReturnType<typeof openLocalData>;
  testTeamInitialization: TestTeamInitialization;
}) {
  const [testTeamStatus, setTestTeamStatus] = useState(testTeamInitialization);
  const match = useMatchController(() => readActiveMatch(local, local.active), local);
  const { gameState, getSavedState, getLatestState, storageFailed, saveRoster, canRedo, redoLast } = match;
  const [view, setView] = useState<MatchView>('home');
  const [teamView, setTeamView] = useState<TeamSide | null>(null); // IDS-87: live team view from the score
  const [opponentRosterOpen, setOpponentRosterOpen] = useState(false); // opened from the opponent's team view
  const [preparationRosterOpen, setPreparationRosterOpen] = useState(false); // own roster from the set overview
  // IDS-146 RV-B03: confirmations belong to one committed UI snapshot.
  const setCompletionScope = useMemo(() => ({ view, gameState }), [view, gameState]);
  const latestSetCompletionScope = useRef<object | null>(setCompletionScope);
  useLayoutEffect(() => {
    latestSetCompletionScope.current = setCompletionScope;
  }, [setCompletionScope]);
  const [showSettings, setShowSettings] = useState(false);
  const [setEndWinner, setSetEndWinner] = useState<TeamSide | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const confirmDialog = useRosterDialogFocus(!!confirmState);
  const cancelConfirm = () => setConfirmState(null);
  const confirmBackdrop = useBackdropCancel(confirmState?.confirmLabel === 'OK' ? undefined : cancelConfirm);
  const [lang, setLangState] = useState<Lang>(getLang);
  const changeLang = (l: Lang) => {
    setLang(l);
    setLangState(l);
  };

  const [teams, setTeams] = useState<Team[]>(() => {
    return local.teams?.length
      ? local.teams.map((team) => ({
          ...team,
          subLimit: team.subLimit ?? 8,
          players: readPlayers(team.players),
        }))
      : [
          {
            id: gameState.teamId ?? local.legacyTeamId ?? newId('t'),
            name: t('My team'),
            players: readPlayers(local.roster ?? local.active?.players ?? []),
            subLimit: 8,
          },
        ];
  });
  const notify = (message: string) => setConfirmState({ message: t(message), confirmLabel: 'OK', onConfirm: () => {} });
  const lifecycle = useMatchLifecycle(local, match, {
    notify,
    confirm: setConfirmState,
    describeMatch: matchIdentity,
    resetMatchUi,
  });
  const {
    matches,
    matchExists,
    lifecycleBlocked,
    persistMatch,
    prepareMatch,
    prepareAndSaveMatch,
    requestDeleteMatch,
    requestResumeSavedMatch,
    requestDeleteCreation,
    preparationSaves,
  } = lifecycle;
  const invalidateSetCompletion = () => {
    latestSetCompletionScope.current = null;
  };
  const resume = useMatchResume(local, match, lifecycle, {
    view,
    setView,
    notify,
    confirm: setConfirmState,
    createOpponentDraft: emptyOpponentDraft,
    invalidateSetCompletion,
  });
  const {
    preparationStep,
    setNum,
    matchOver,
    showConfig,
    showLineup,
    setShowLineup,
    showOppLineup,
    setShowOppLineup,
    opponentDraft,
    setOpponentDraft,
    restoredSetup,
    restoredPreparation,
    restoredLive,
    rallyResumeVersion,
    recordRallySelection,
    reportMatchId,
    analysisMode,
    analysisSet,
    setAnalysisSet,
    betweenSets,
    resetResume,
    clearRestoredSetup,
    clearRestoredLive,
    setRestoredPreparation,
    openMatch,
    selectReportMatch,
    restoreMatchLocation,
    resumeCurrentMatch,
    openLiveAnalysis,
    resumeCreation,
    newMatch,
    pauseHome,
    pauseSetup,
    pauseActive,
    pauseLive,
    dismissRestoredRallyEditor,
    protectedRosterVisit,
    closeRoster,
  } = resume;
  const pause = usePauseSheet(view, setView, resume);
  const matchStarted = hasMatch(gameState);
  const matchTeam = teams.find((team) => team.id === gameState.teamId);
  const roster = activePlayers(gameState);
  const reportMatch = matches.find((match) => match.id === reportMatchId);
  const viewedState = useMemo(
    () =>
      reportMatch ? readMatch(reportMatch.state, reportMatch.teamId ?? undefined, reportMatch.teamName) : gameState,
    [reportMatch, gameState],
  );
  const deleteMatch = (id: string | null) =>
    requestDeleteMatch(id, () => {
      if (id === null || id === reportMatchId) {
        selectReportMatch(null);
        setView('home');
      }
    });
  const resumeSavedMatch = (id: string) => requestResumeSavedMatch(id, (next) => restoreMatchLocation(next, true));

  const setLimit = getSetLimit(setNum);
  const score = useMemo(() => scoreForSet(gameState.events, setNum), [gameState.events, setNum]);
  const currentSetEvents = gameState.events.filter((e) => e.set === setNum);
  const court = useMemo(() => courtState(gameState, setNum), [gameState, setNum]);
  const needsLineup = !court.hasLineup && !matchOver;
  const needsOpponentLineup = requiresOpponentPreparation(gameState);

  // The obligation is derived from the match, not a transient dialog flag.
  const requiredOpponentEditor = needsOpponentLineup && !needsLineup && !showLineup && !showConfig;

  const {
    adjustScore,
    callTimeout,
    closeSet,
    commitRally,
    firstServe,
    handleBack,
    handleOppEvent,
    observeOpponent,
    toggleDoubleSwitch,
    handleSub,
    handleLibero,
    saveOpponentRoster,
    fixLineup,
    fixOpponentLineup,
    handleUndo,
    manualEndSet,
    openOpponentLineup,
    openOwnLineup,
    openRoster,
    reopenLastSet,
    resetShownAlerts,
    rotateCourt,
    saveLineup,
    saveOppLineup,
    setPending,
    timeoutsUsed,
  } = useLiveMatchActions(
    match,
    lifecycle,
    { ...resume, ...pause },
    {
      view,
      setLimit,
      score,
      currentSetEvents,
      court,
      roster,
      needsLineup,
      needsOpponentLineup,
      setCompletionScope,
      latestSetCompletionScope,
      invalidateSetCompletionScope: invalidateSetCompletion,
      setSetEndWinner,
      setConfirmState,
      notify,
    },
  );

  const deleteCreation = () => requestDeleteCreation(clearRestoredSetup);
  const renameSetupTeam = (team: Team, name: string) => {
    if (!local.renameTeam(team, name)) return false;
    setTeams((prev) => prev.map((record) => (record.id === team.id ? { ...record, name } : record)));
    return true;
  };
  const addSetupTeam = (team: Team) => {
    if (!local.addSetupTeam(team, teams)) return false;
    setTeams((prev) => [...prev, team]);
    return true;
  };
  function resetMatchUi() {
    resetResume();
    resetShownAlerts();
    setShowSettings(false);
    setSetEndWinner(null);
    setTeamView(null);
    setOpponentRosterOpen(false);
    setPreparationRosterOpen(false);
  }

  const openSetPreparation = (side: TeamSide) => {
    if (!canEditSetPreparation(getLatestState()) || storageFailed) return;
    setTeamView(null);
    setRestoredPreparation({ side });
    clearRestoredLive();
    setShowLineup(false);
    setShowOppLineup(false);
    setView('starting');
  };
  const openLiveTeam = (team: TeamSide) => {
    const state = getLatestState();
    if (canEditSetPreparation(state) && (team === 'own' || state.oppScout)) openSetPreparation(team);
    else setTeamView(team);
  };
  const finishSetPreparation = () => {
    const next = getLatestState();
    if (!setOwnReady(next) || !setOpponentReady(next)) return;
    setTeamView(null);
    setRestoredPreparation(undefined);
    clearRestoredLive();
    setShowLineup(false);
    setShowOppLineup(false);
    setView('track');
  };

  const handleExport = (gameState: GameState) => {
    const csv = createMatchCsv(gameState, {
      matchDateLabel: formatMatchDate(gameState.matchDate),
      getFallbackFileDate: () => new Date().toISOString(),
      passing: passRows(gameState, null),
      serving: serveRows(gameState, null),
      attackPhases: attackByPhase(gameState, null),
      history: historyLog(gameState, null),
      alertLabel: t('Alert'),
      formatEventTime: (time) =>
        new Date(time).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
    });
    deliverCsv(csv);
  };

  const confirmModal = (
    <ConfirmDialog
      confirmState={confirmState}
      confirmDialog={confirmDialog}
      confirmBackdrop={confirmBackdrop}
      cancelConfirm={cancelConfirm}
      onConfirm={(confirmation) => {
        // Close first, so onConfirm can open a follow-up message.
        setConfirmState(null);
        confirmation.onConfirm();
      }}
    />
  );
  const { storageNotice, lifecycleNotice, testTeamNotice } = appNotices(
    local,
    lifecycle,
    storageFailed,
    () => persistMatch(gameState),
    testTeamStatus,
  );
  if (view === 'home' || view === 'setup' || view === 'starting' || view === 'teams') {
    return (
      <div lang={lang} className={appShell}>
        {storageNotice}
        {lifecycleNotice}
        {testTeamNotice}
        <div className="min-h-0 flex-1" inert={!!confirmState || showSettings}>
          {view === 'home' && (
            <Home
              state={gameState}
              matches={matches}
              lifecycleBlocked={lifecycleBlocked}
              onResume={resumeCurrentMatch}
              onResumeSaved={resumeSavedMatch}
              onDelete={deleteMatch}
              onNew={newMatch}
              onOpen={openMatch}
              onTeam={() => setView('teams')}
              onSettings={() => setShowSettings(true)}
              onHistory={() => openMatch(matchOver || !matches.length ? null : matches[0].id)}
              creation={local.creationDraft}
              onResumeCreation={resumeCreation}
              onDeleteCreation={deleteCreation}
            />
          )}
          {view === 'setup' && (
            <Setup
              teams={teams}
              prepare={prepareMatch}
              renameTeam={renameSetupTeam}
              addTeam={addSetupTeam}
              initial={restoredSetup}
              onPause={pauseSetup}
              preparedState={gameState}
              onCompletePreparation={finishSetPreparation}
              onPrepare={prepareAndSaveMatch}
              {...preparationSaves}
              onSaveOpponentRoster={saveOpponentRoster}
              onClose={() => setView('home')}
            />
          )}
          {view === 'starting' && (
            <div className="contents" inert={preparationRosterOpen}>
              <SetPreparation
                key={gameState.matchId + ':' + setNum}
                state={gameState}
                initial={restoredPreparation}
                onHome={(draft) => pauseActive({ page: 'starting', draft })}
                {...preparationSaves}
                onSaveOpponentRoster={saveOpponentRoster}
                report={{ onExport: () => handleExport(gameState), onReset: newMatch, resetDisabled: lifecycleBlocked }}
                onStart={finishSetPreparation}
                onReopen={() => reopenLastSet() && setView('track')}
                onRoster={() => setPreparationRosterOpen(true)}
              />
            </div>
          )}
          {view === 'starting' && preparationRosterOpen && (
            <LiveMatchEditor
              state={gameState}
              teamPlayers={matchTeam?.players ?? []}
              teamName={matchTeam?.name}
              compact
              keepOpenUntilSaved
              getSavedState={getSavedState}
              isStorageCurrent={local.isActiveCurrent}
              onSave={saveRoster}
              onClose={() => setPreparationRosterOpen(false)}
            />
          )}
          {view === 'teams' && (
            <TeamManagement
              teams={teams}
              onClose={() => setView('home')}
              onSave={(next) => {
                if (!local.saveTeams(next)) {
                  notify(storageMessage);
                  return;
                }
                if (testTeamStatus === 'legacy') setTestTeamStatus(local.initializeTestTeams());
                setTeams(local.teams ?? next);
                setView('home');
              }}
              confirmDefault={(name, change) =>
                setConfirmState({
                  message: t('{team} will no longer be the default team.', { team: name }),
                  confirmLabel: t('Apply'),
                  onConfirm: change,
                })
              }
            />
          )}
        </div>
        {showSettings && <SettingsDialog lang={lang} changeLang={changeLang} onClose={() => setShowSettings(false)} />}
        {confirmModal}
      </div>
    );
  }

  const headerScore = view === 'report' ? analysisScore(viewedState, analysisSet) : score;
  const matchRosterAvailable = !preparationStep && !matchOver && (view === 'track' || (!reportMatchId && matchStarted));
  const matchDialogOpen = isMatchDialogOpen({
    config: matchRosterAvailable && showConfig,
    tracking: view === 'track',
    ending: !!setEndWinner,
    matchOver,
    showLineup,
    showOppLineup,
    requiredOpponentEditor,
    opponentRosterOpen,
  });
  const nextSetAvailable = canPrepareNextSet(view, !!reportMatchId, betweenSets, matchOver);
  const headerActions = liveHeaderActions({
    tracking: view === 'track',
    matchExists,
    preparing: !!preparationStep,
    needsOpponentLineup,
    matchOver,
    serving: !!court.serving,
    needsLineup,
    showConfig,
    teamOpen: !!teamView,
  });
  return (
    <>
      <div lang={lang} inert={!!confirmState} className={`${appShell} selection:bg-primary selection:text-black`}>
        <div className="contents" inert={matchDialogOpen || (view === 'track' && !!teamView)}>
          <MatchHeader
            view={view}
            gameState={gameState}
            headerScore={headerScore}
            analysisMode={analysisMode}
            analysisSet={analysisSet}
            matchExists={matchExists}
            matchOver={matchOver}
            needsOpponentLineup={needsOpponentLineup}
            pauseHome={pauseHome}
            {...pause}
            openLineup={() => openSetPreparation('own')}
            handleUndo={handleUndo}
            redoLast={redoLast}
            canRedo={canRedo}
            timeoutsUsed={timeoutsUsed}
            callTimeout={callTimeout}
            manualEndSet={manualEndSet}
            adjustScore={headerActions.score ? adjustScore : undefined}
            openTeam={headerActions.team ? openLiveTeam : undefined}
          />
          {storageNotice}
          {lifecycleNotice}
        </div>
        {/* MAIN */}
        <main inert={matchDialogOpen} key={lang} className={`${scrollContent} flex flex-col lg:overflow-hidden`}>
          {/* Keep the scout mounted during analysis, including uncommitted selections. */}
          {matchExists && !preparationStep && !needsOpponentLineup && (
            <div className={view === 'track' ? 'flex-1 flex flex-col bg-background min-h-0 w-full' : 'hidden'}>
              {matchOver ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-6 p-6 text-center">
                  <span className="font-display text-sm font-bold tracking-display-wide uppercase text-mute">
                    {t('Match over')}
                  </span>
                  <span
                    className={`font-display text-7xl font-bold tabular-nums ${gameState.sets.own > gameState.sets.opponent ? 'text-primary' : 'text-secondary'}`}
                  >
                    {gameState.sets.own}–{gameState.sets.opponent}
                  </span>
                  <span className="font-display text-lg font-semibold tracking-label-wide text-mute">
                    {gameState.setHistory.map((x) => `${x.own}:${x.opponent}`).join('  ·  ')}
                  </span>
                  <div className="flex flex-wrap justify-center gap-2 mt-2">
                    <button onClick={() => openLiveAnalysis()} className={`${largePrimary} tracking-display`}>
                      {t('Analysis')}
                    </button>
                    <button onClick={newMatch} className={`${largeButton} tracking-display`}>
                      {t('New match')}
                    </button>
                    <button onClick={reopenLastSet} className={`${largeButton} text-mute tracking-display`}>
                      {t('Reopen set {n}', { n: gameState.setHistory.length })}
                    </button>
                  </div>
                </div>
              ) : (
                <RallyView
                  key={rallyResumeVersion}
                  gameState={gameState}
                  initialSelection={restoredLive?.selection}
                  onSelection={recordRallySelection}
                  onDismissRestoredEditor={dismissRestoredRallyEditor}
                  setPending={setPending}
                  commitRally={commitRally}
                  onSub={handleSub}
                  onBack={handleBack}
                  canBack={canBack(gameState)}
                  onRotate={rotateCourt}
                  court={court}
                  onOpenLineup={() =>
                    canEditSetPreparation(gameState)
                      ? openSetPreparation('own')
                      : currentSetHasPlay(gameState)
                        ? setTeamView('own')
                        : openOwnLineup()
                  }
                  onFirstServe={firstServe}
                  onOppEvent={handleOppEvent}
                  onOpponentRotation={observeOpponent}
                  onDoubleSwitch={toggleDoubleSwitch}
                  onOpenOppLineup={() =>
                    gameState.oppScout && canEditSetPreparation(gameState)
                      ? openSetPreparation('opponent')
                      : openOpponentLineup()
                  }
                  teamView={view === 'track' && !showConfig && !opponentRosterOpen ? teamView : null}
                  onTeamView={setTeamView}
                  onTeamRoster={(team) => (team === 'own' ? openRoster() : setOpponentRosterOpen(true))}
                  onLibero={handleLibero}
                  onFixLineup={fixLineup}
                  onFixOpponentLineup={fixOpponentLineup}
                />
              )}
            </div>
          )}
          {view === 'report' && (
            <LiveAnalysis
              gameState={gameState}
              viewedState={viewedState}
              matches={matches}
              matchExists={matchExists}
              preparationStep={preparationStep}
              reportMatchId={reportMatchId}
              selectReportMatch={selectReportMatch}
              analysisMode={analysisMode}
              analysisSet={analysisSet}
              setAnalysisSet={setAnalysisSet}
              betweenSets={betweenSets}
              lifecycleBlocked={lifecycleBlocked}
              handleExport={handleExport}
              deleteMatch={deleteMatch}
              newMatch={newMatch}
              {...pause}
            />
          )}
          {nextSetAvailable && !pause.timeoutSheet && (
            <SetupActionBar>
              <SetupLink
                direction="forward"
                target="Next set"
                onClick={pause.resumeTracking}
                data-next-set
                className={primaryClass}
              />
            </SetupActionBar>
          )}
        </main>

        <LiveMatchDialogs
          view={view}
          gameState={gameState}
          roster={roster}
          matchTeam={matchTeam}
          score={score}
          setNum={setNum}
          setEndWinner={setEndWinner}
          matchOver={matchOver}
          showLineup={showLineup}
          setShowLineup={setShowLineup}
          showOppLineup={showOppLineup}
          setShowOppLineup={setShowOppLineup}
          requiredOpponentEditor={requiredOpponentEditor}
          showConfig={showConfig}
          needsOpponentLineup={needsOpponentLineup}
          matchRosterAvailable={matchRosterAvailable}
          restoredLive={restoredLive}
          opponentDraft={opponentDraft}
          setOpponentDraft={setOpponentDraft}
          protectedRosterVisit={protectedRosterVisit}
          pauseHome={pauseHome}
          pauseLive={pauseLive}
          closeRoster={closeRoster}
          handleUndo={handleUndo}
          closeSet={closeSet}
          saveLineup={saveLineup}
          saveOppLineup={saveOppLineup}
          saveRoster={saveRoster}
          getSavedState={getSavedState}
          isStorageCurrent={local.isActiveCurrent}
          rosterCompact={teamView === 'own'}
        />
        {view === 'track' && opponentRosterOpen && !!gameState.oppRoster?.length && !matchOver && (
          <OpponentRosterSheet
            state={gameState}
            court={oppCourt(gameState, setNum)}
            onSave={saveOpponentRoster}
            onClose={() => setOpponentRosterOpen(false)}
          />
        )}
      </div>
      {confirmModal}
    </>
  );
}
