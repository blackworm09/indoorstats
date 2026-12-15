import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trophy, Undo2, Redo2, Home as HomeIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { TIMEOUTS_PER_SET } from './types';
import type {
  GameState, MatchEvent, OppLineup, OpponentRosterPlayer, PendingRally, RotateEvent, SetLineup, Team, TeamSide, TimeoutEvent,
} from './types';
import { getSetLimit, scoreForSet, isMatchOver, willFinishMatch, getSetEndWinner } from './scoring';
import { formatMatchDate, validMatchDate } from './matchDate';
import { playerLabel } from './utils';
import RallyView from './RallyView';
import ReportView from './ReportView';
import QuickAnalysisView from './QuickAnalysisView';
import { analysisScore } from './quickAnalysis';
import { courtState, defaultLineup } from './court';
import { LineupSheet } from './Lineup';
import { attackByPhase, historyLog, passRows, serveRows } from './analysis';
import { createMatchCsv } from './features/export/matchCsv';
import { deliverCsv } from './infrastructure/export/browserCsv';
import { computeAlerts } from './alerts';
import { storedMatchStatus, type openLocalData, type TestTeamInitialization, newId } from './storage';
import { requiresOpponentPreparation } from './matchPreparation';
import { getLang, Lang, setLang, t } from './i18n';
import { Home, matchIdentity } from './Home';
import { Setup } from './Setup';
import { PreparedLineups } from './PreparedLineups';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import { OppLineupSheet } from './OppViews';
import { captureOpponentLineup, isCurrentOpponentLineup, opponentLineupForCapture } from './opp';
import { activePlayers, lineupIds, usableLineup, validLineup, validateRoster } from './roster';
import { hasMatch } from './matchRoster';
import { TeamManagement } from './TeamManagement';
import { LiveMatchEditor } from './LiveMatchEditor';
import { emptyOpponentDraft, OpponentSetupFlow } from './OpponentRosterEditor';
import { usableOpponentLineup, validOpponentLineup, validOpponentRoster } from './opponentRoster';
import { buttonClass, primaryClass } from './RosterEditor';
import { FullscreenButton } from './FullscreenButton';
import { MatchHomeButton } from './SetupActionBar';
import {
  appendMatchEvent, applyOpponentEvent, applyTimeout, back, canBack, canUndo, chooseFirstServe,
  commitRally as commitMatchRally, countTimeouts, finishSet, reopenSet, substitution, updatePending,
} from './domain/match/matchEngine';
import { useMatchController } from './useMatchController';
import { readActiveMatch, readMatch, readPlayers, storageMessage, useMatchLifecycle, type MatchConfirmation } from './useMatchLifecycle';
import { useMatchResume, type MatchView } from './useMatchResume';

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// Events between rallies: Undo takes them off alone
const historyError = {
  'opponent-capture': 'Cannot safely undo across the opponent lineup capture.',
  'inactive-player': 'Reactivate the required player before restoring this court state.',
};

type ConfirmState = MatchConfirmation | null;

export default function App({ local, testTeamInitialization }: {
  local: ReturnType<typeof openLocalData>;
  testTeamInitialization: TestTeamInitialization;
}) {
  const [testTeamStatus, setTestTeamStatus] = useState(testTeamInitialization);
  const match = useMatchController(() => readActiveMatch(local, local.active), local);
  const {
    gameState, setGameState, getSavedState, getLatestState, storageFailed,
    saveRoster, canRedo, undoLast, redoLast,
  } = match;
  const [view, setView] = useState<MatchView>('home');
  // IDS-146 RV-B03: confirmations belong to one committed UI snapshot.
  const setCompletionScope = useMemo(() => ({}), [view, gameState]);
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
  const changeLang = (l: Lang) => { setLang(l); setLangState(l); };

  const [teams, setTeams] = useState<Team[]>(() => {
    return local.teams?.length ? local.teams.map(team => ({
      ...team, subLimit: team.subLimit ?? 8, players: readPlayers(team.players),
    })) : [{
      id: gameState.teamId ?? local.legacyTeamId ?? newId('t'), name: t('My team'),
      players: readPlayers(local.roster ?? local.active?.players ?? []), subLimit: 8,
    }];
  });
  const notify = (message: string) => setConfirmState({ message: t(message), confirmLabel: 'OK', onConfirm: () => {} });
  const lifecycle = useMatchLifecycle(local, match, {
    notify, confirm: setConfirmState, describeMatch: matchIdentity, resetMatchUi,
  });
  const {
    matches, matchExists, lifecycleBlocked, storageConflict, cleanupFailed,
    pendingCleanup, retryCleanup, canChangeMatches, persistMatch, prepareMatch, prepareAndSaveMatch,
    requestDeleteMatch, requestResumeSavedMatch, requestDeleteCreation, confirmPreparedOwn, confirmPreparedOpponent,
  } = lifecycle;
  const {
    preparationStep, setNum, matchOver,
    showConfig, setShowConfig, showLineup, setShowLineup, showOppLineup, setShowOppLineup,
    opponentDraft, setOpponentDraft, restoredSetup, restoredPreparation, restoredLive,
    rallyResumeVersion, recordRallySelection, reportMatchId, analysisMode, analysisSet, setAnalysisSet, betweenSets,
    resetResume, clearRestoredSetup, clearRestoredLive, consumeEditor,
    openMatch, selectReportMatch, restoreMatchLocation, resumeTracking, resumeCurrentMatch, openLiveAnalysis, showAnalysis,
    resumeCreation, newMatch, pauseHome, pauseSetup, pauseActive, pauseLive, dismissRestoredRallyEditor,
    protectedRosterVisit, pauseRoster, closeRoster,
  } = useMatchResume(local, match, lifecycle, {
    view, setView, notify, confirm: setConfirmState, createOpponentDraft: emptyOpponentDraft,
    invalidateSetCompletion: () => { latestSetCompletionScope.current = null; },
  });
  const matchStarted = hasMatch(gameState);
  const matchTeam = teams.find(team => team.id === gameState.teamId);
  const roster = activePlayers(gameState);
  const reportMatch = matches.find(match => match.id === reportMatchId);
  const viewedState = useMemo(() => reportMatch
    ? readMatch(reportMatch.state, reportMatch.teamId ?? undefined, reportMatch.teamName)
    : gameState, [reportMatch, gameState]);
  const deleteMatch = (id: string | null) => requestDeleteMatch(id, () => {
    if (id === null || id === reportMatchId) {
      selectReportMatch(null);
      setView('home');
    }
  });
  const resumeSavedMatch = (id: string) => requestResumeSavedMatch(id, next => restoreMatchLocation(next, true));

  const setLimit = getSetLimit(setNum);
  const score = useMemo(() => scoreForSet(gameState.events, setNum), [gameState.events, setNum]);
  const currentSetEvents = gameState.events.filter(e => e.set === setNum);
  const court = useMemo(() => courtState(gameState, setNum), [gameState, setNum]);
  const needsLineup = !court.hasLineup && !matchOver;
  const needsOpponentLineup = requiresOpponentPreparation(gameState);

  // The obligation is derived from the match, not a transient dialog flag.
  const requiredOpponentEditor = needsOpponentLineup && !needsLineup
    && !showLineup && !showConfig;

  // Alert log: record each alert when it shows up on the live screen (top 3), with set and score
  const shownAlerts = useRef<Set<string> | null>(null);
  useEffect(() => {
    // No logging once the match is over
    const now = matchOver || preparationStep ? [] : computeAlerts(gameState, court.rotation, court.display).slice(0, 3);
    const ids = new Set(now.map(a => a.id));
    if (shownAlerts.current === null) { shownAlerts.current = ids; return; } // first render / reload: don't re-log
    const fresh = now.filter(a => !shownAlerts.current!.has(a.id));
    shownAlerts.current = ids;
    if (!fresh.length) return;
    const sc = scoreForSet(gameState.events, setNum);
    setGameState(prev => ({
      ...prev,
      alertLog: [...(prev.alertLog ?? []), ...fresh.map(a => ({ id: a.id, set: setNum, time: Date.now(), own: sc.own, opponent: sc.opponent, text: a.text }))],
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState.events, court.rotation]);


  // New set without a lineup: open the lineup screen (after the roster is closed)
  useEffect(() => {
    if (needsLineup && !showConfig && view === 'track') setShowLineup(true);
  }, [needsLineup, showConfig, view]);

  const openOpponentLineup = () => {
    if (gameState.oppRoster?.length && gameState.oppLineups?.[setNum]
      && (currentSetEvents.length || gameState.pending?.set === setNum)) {
      notify('Use substitutions to change the opponent lineup once play has started.');
      return;
    }
    clearRestoredLive();
    setOpponentDraft(emptyOpponentDraft());
    setShowOppLineup(true);
  };

  const saveLineup = (lineup: SetLineup, scoutOpp: boolean) => {
    if (needsOpponentLineup && (
      view !== 'track'
      || getLatestState() !== gameState
      || latestSetCompletionScope.current !== setCompletionScope
    )) return;
    if (!validLineup(lineup, roster)) return;
    if (!persistMatch({ ...gameState, lineups: { ...gameState.lineups, [setNum]: lineup }, templateLineup: lineup, pending: null })) return;
    consumeEditor('own');
    setShowLineup(false);
    if (scoutOpp) openOpponentLineup();
    flash(`Set ${setNum} lineup saved`);
  };
  const saveOppLineup = (lu: OppLineup, opponentRoster = gameState.oppRoster) => {
    if (needsOpponentLineup && (
      needsLineup || view !== 'track'
      || getLatestState() !== gameState
      || latestSetCompletionScope.current !== setCompletionScope
    )) return;
    if (opponentRoster && (!validOpponentRoster(opponentRoster) || !validOpponentLineup(lu, opponentRoster))) return;
    if (persistMatch({
      ...gameState, oppRoster: opponentRoster, oppScout: true,
      oppLineups: { ...(gameState.oppLineups ?? {}), [setNum]: captureOpponentLineup(gameState, setNum, lu, Date.now()) },
    })) {
      consumeEditor('opponent', 'opponent-setup');
      setShowOppLineup(false);
    }
  };
  const addOpponentPlayer = (player: OpponentRosterPlayer): boolean => {
    if (!gameState.oppRoster?.length || matchOver) return false;
    const next = [...gameState.oppRoster, { id: player.id, name: player.name.trim(), number: player.number.trim(), role: player.role }];
    if (!validOpponentRoster(next)) return false;
    return persistMatch({ ...gameState, oppRoster: next });
  };
  const handleOppEvent = (event: MatchEvent) => setGameState(prev => applyOpponentEvent(prev, event));

  const timeoutsUsed = (team: TeamSide) => countTimeouts(currentSetEvents, setNum, team);
  const callTimeout = (team: TeamSide) => {
    if (view !== 'track' || matchOver || timeoutsUsed(team) >= TIMEOUTS_PER_SET) return;
    const event: TimeoutEvent = { kind: 'timeout', id: uid('e'), set: setNum, team, timestamp: Date.now() };
    setGameState(prev => applyTimeout(prev, event));
    openLiveAnalysis();
  };

  const rotateCourt = (delta: number) => {
    const event: RotateEvent = { kind: 'rotate', id: uid('e'), set: setNum, delta, timestamp: Date.now() };
    setGameState(prev => appendMatchEvent(prev, event));
    flash(delta > 0 ? 'Rotated forward' : 'Rotated back');
  };

  // Set end detection
  useEffect(() => {
    setSetEndWinner(getSetEndWinner(score, setNum, matchOver));
  }, [score, setNum, matchOver]);

  // No pop-up notifications during play (kept as a hook in case a quiet status line comes back)
  const flash = (_msg: string) => {};

  const handleSub = (inId: string, outId: string) => {
    const sub = substitution(gameState, setNum, roster, court, inId, outId);
    if (!sub) return;
    setGameState(prev => appendMatchEvent(prev, {
      kind: 'sub', id: uid('e'), set: setNum, inId, outId, counts: sub.counts, timestamp: Date.now(),
    }));
    flash(`${playerLabel(sub.inPlayer)} in · ${playerLabel(sub.outPlayer)} out`);
  };

  const handleBack = () => {
    const next = back(gameState, roster);
    if (typeof next === 'string') { notify(historyError[next]); return; }
    if (next !== gameState) setGameState(next);
  };

  const handleUndo = () => {
    const failure = undoLast();
    if (failure) notify(historyError[failure]);
  };

  const commitRally = (events: MatchEvent[], message: string, snapshot?: PendingRally) => {
    const rallyId = events.find(e => e.rallyId)?.rallyId;
    setGameState(prev => commitMatchRally(prev, events, rallyId, snapshot));
    flash(message);
  };

  const setPending = (pending: PendingRally | null) => setGameState(prev => updatePending(prev, pending));

  const closeSet = (winner: TeamSide, manual = false) => {
    if (needsOpponentLineup) return;
    if (view !== 'track'
      || latestSetCompletionScope.current !== setCompletionScope
      || getLatestState() !== gameState) return;

    // The guards bind the displayed score and the set transition to the same committed snapshot.
    const next = finishSet(gameState, winner, {
      matchId: gameState.matchId ?? null,
      set: setNum,
    }, score, manual);

    if (next === gameState || !canChangeMatches()) return;

    // Persist first so another click on the old dialog cannot complete the next set.
    if (!persistMatch(next)) return;

    latestSetCompletionScope.current = null;
    clearRestoredLive();
    setSetEndWinner(null);
    setShowLineup(false);
    setShowOppLineup(false);
    openLiveAnalysis(setNum, isMatchOver(next.sets));
  };

  const reopenLastSet = () => {
    const next = reopenSet(gameState);
    if (typeof next === 'string') { notify(historyError[next]); return; }
    if (next === gameState) return;
    clearRestoredLive();
    setGameState(next);
  };

  const manualEndSet = () => {
    if (needsOpponentLineup) return;
    if (score.own === score.opponent) {
      setConfirmState({ message: t('Score is tied {a}:{b}. Add the last point first.', { a: score.own, b: score.opponent }), confirmLabel: 'OK', onConfirm: () => {} });
      return;
    }
    const winner: TeamSide = score.own > score.opponent ? 'own' : 'opponent';
    setConfirmState({
      message: t('End set {n} at {a}:{b}? Sets go to {l}, win by 2.', { n: setNum, a: score.own, b: score.opponent, l: setLimit }),
      confirmLabel: t('End set'),
      onConfirm: () => closeSet(winner, true),
    });
  };

  const deleteCreation = () => requestDeleteCreation(clearRestoredSetup);
  const renameSetupTeam = (team: Team, name: string) => {
    if (!local.renameTeam(team, name)) return false;
    setTeams(prev => prev.map(record => record.id === team.id ? { ...record, name } : record));
    return true;
  };
  const addSetupTeam = (team: Team) => {
    if (!local.addSetupTeam(team, teams)) return false;
    setTeams(prev => [...prev, team]);
    return true;
  };
  function resetMatchUi() {
    resetResume();
    shownAlerts.current = null;
    setShowSettings(false);
    setSetEndWinner(null);
  }
  const savePreparedOwn = (id: string, lineup: SetLineup, scout: boolean) => {
    if (!confirmPreparedOwn(id, lineup, scout)) return false;
    if (!scout) setView('track');
    return true;
  };
  const savePreparedOpponent = (id: string, lineup: OppLineup) => {
    if (!confirmPreparedOpponent(id, lineup)) return false;
    setView('track');
    return true;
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
      formatEventTime: time => new Date(time).toLocaleTimeString([], {
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      }),
    });
    deliverCsv(csv);
  };

  function renderConfirm() {
    return (
      <>
      {/* CONFIRM MODAL */}
      <AnimatePresence>
        {confirmState && (
          <div {...confirmBackdrop} className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/80">
            <motion.div ref={confirmDialog} role="dialog" aria-modal="true" aria-labelledby="app-confirm-message" tabIndex={-1}
              onKeyDown={event => { if (event.key === 'Escape') cancelConfirm(); }} initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface border border-line p-6 rounded-2xl w-full max-w-sm space-y-5">
              <p id="app-confirm-message" className="text-base wrap-anywhere">{confirmState.message}</p>
              <div className="flex gap-2">
                {confirmState.confirmLabel !== 'OK' && (
                  <button onClick={cancelConfirm}
                    className="flex-1 h-12 border border-line font-display font-bold uppercase text-sm tracking-[0.1em] rounded-lg">{t('Cancel')}</button>
                )}
                {/* Close first, so onConfirm can open a follow-up message */}
                <button onClick={() => { const c = confirmState; setConfirmState(null); c.onConfirm(); }}
                  className="flex-1 h-12 bg-ink text-[#0D0F12] font-display font-bold uppercase text-sm tracking-[0.1em] rounded-lg">{confirmState.confirmLabel}</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      </>
    );
  }
  const confirmModal = renderConfirm();
  const storageNotice = (local.invalid || storageFailed) && (
    <div role="alert" className="bg-card px-4 py-2 text-bad text-sm">
      {t(local.invalid ? 'Some local data could not be read. The original data is retained.' : storageMessage)}
      {storageFailed && <button className="ml-3 underline" onClick={() => persistMatch(gameState)}>{t('Retry')}</button>}
    </div>
  );
  const lifecycleNotice = <>
    {(storageConflict || local.lifecycleConflict) && <p role="alert" className="bg-card px-4 py-2 text-sm text-bad">
      {t('Saved match data conflicts with this session. Reload before changing matches.')}
    </p>}
    {pendingCleanup.length > 0 && <div className="bg-card px-4 py-2 text-sm">
      <p role="status">{t('The match was recovered. Cleanup of the old copy is still pending.')}</p>
      {cleanupFailed && <p role="alert" className="text-bad">{t('The old match copy could not be removed.')}</p>}
      <button type="button" className={buttonClass} disabled={lifecycleBlocked} onClick={retryCleanup}>{t('Retry cleanup')}</button>
    </div>}
  </>;
  const testTeamNotice = !local.invalid && testTeamStatus !== 'ready' && (
    <p role={testTeamStatus === 'failed' ? 'alert' : 'status'} className="bg-card px-4 py-2 text-sm text-mute">
      {t(testTeamStatus === 'legacy' ? 'Test teams will be added when you save your existing team in team management.'
        : 'Test teams could not be added on this device. Check storage and reload to try again.')}
    </p>
  );
  if (view === 'home' || view === 'setup' || view === 'starting' || view === 'teams') {
    return (
      <div lang={lang} className="flex h-[100dvh] flex-col">
        {storageNotice}
        {lifecycleNotice}
        {testTeamNotice}
        <div className="min-h-0 flex-1" inert={!!confirmState}>
        {view === 'home' && <Home state={gameState} matches={matches} lifecycleBlocked={lifecycleBlocked}
          onResume={resumeCurrentMatch} onResumeSaved={resumeSavedMatch} onDelete={deleteMatch} onNew={newMatch} onOpen={openMatch} onTeam={() => setView('teams')}
          onSettings={() => setShowSettings(true)} onHistory={() => openMatch(matchOver || !matches.length ? null : matches[0].id)}
          creation={local.creationDraft} onResumeCreation={resumeCreation} onDeleteCreation={deleteCreation} />}
        {view === 'setup' && <Setup teams={teams} prepare={prepareMatch} renameTeam={renameSetupTeam} addTeam={addSetupTeam}
          initial={restoredSetup} onPause={pauseSetup}
          onPrepare={prepareAndSaveMatch} onSaveOwn={savePreparedOwn} onSaveOpponent={savePreparedOpponent} onClose={() => setView('home')} />}
        {view === 'starting' && <PreparedLineups key={gameState.matchId} state={gameState} initial={restoredPreparation}
          onPause={draft => pauseActive({ page: 'starting', draft })}
          onSaveOwn={savePreparedOwn} onSaveOpponent={savePreparedOpponent} onClose={() => setView('home')} />}
        {view === 'teams' && <TeamManagement teams={teams} onClose={() => setView('home')}
          onSave={next => {
            if (!local.saveTeams(next)) { notify(storageMessage); return; }
            if (testTeamStatus === 'legacy') setTestTeamStatus(local.initializeTestTeams());
            setTeams(local.teams ?? next);
            setView('home');
          }} confirmDefault={(name, change) => setConfirmState({
            message: t('{team} will no longer be the default team.', { team: name }), confirmLabel: t('Apply'), onConfirm: change,
          })} />}
        </div>
        {showSettings && (
          <div className="fixed inset-0 z-[100] bg-black/80 grid place-items-center p-5">
            <div role="dialog" aria-modal="true" aria-label={t('Settings')} className="bg-surface text-ink border border-line rounded-xl p-5 space-y-3 w-full max-w-sm">
              <h2 className="font-display text-2xl font-bold uppercase">{t('Settings')}</h2>
              <div className="flex gap-2" role="group" aria-label={t('Language')}>
                {(['de', 'en'] as Lang[]).map(l => <button key={l} onClick={() => changeLang(l)} aria-pressed={lang === l}
                  className={lang === l ? primaryClass : buttonClass}>{l}</button>)}
              </div>
              <button onClick={() => setShowSettings(false)} className={buttonClass}>{t('Done')}</button>
            </div>
          </div>
        )}
        {confirmModal}
      </div>
    );
  }

  const headerScore = view === 'report' ? analysisScore(viewedState, analysisSet) : score;
  const matchRosterAvailable = !preparationStep && !matchOver && (view === 'track' || (!reportMatchId && matchStarted));
  const nextSetAvailable = view === 'report' && !reportMatchId && betweenSets && !matchOver;
  const reportSelector = matches.length > 0 ? (
    <select value={reportMatchId ?? ''} onChange={e => selectReportMatch(e.target.value || null)} aria-label={t('Match')}
      className="h-10 max-w-full bg-card border border-line rounded-lg px-3 font-display font-bold uppercase tracking-[0.06em] text-sm outline-none focus:border-ink">
      <option value="" disabled={!!preparationStep}>{t('This match')}{matchExists && storedMatchStatus(gameState) !== 'prepared'
        && ` · ${gameState.sets.own}–${gameState.sets.opponent}`}</option>
      {matches.map((match, index) => (
        <option key={`${match.id}-${index}`} value={match.id}>
          {matchIdentity(match.state, match.teamName).title}
          {storedMatchStatus(match.state) !== 'prepared' && match.state.sets && ` · ${match.state.sets.own}–${match.state.sets.opponent}`}
        </option>
      ))}
    </select>
  ) : null;
  return <>
    <div lang={lang} inert={!!confirmState} className="h-[100dvh] flex flex-col font-sans bg-background text-ink selection:bg-primary selection:text-black">
      {/* HEADER */}
      <header className="sticky top-0 z-50 flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-2 py-1 lg:px-4">
        <nav className="grid min-w-0 w-full grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-stretch gap-1 sm:flex sm:w-auto sm:gap-2">
          <button onClick={pauseHome} data-nav="home" aria-label={t('Home')} className="w-11 min-h-11 rounded-lg border border-line flex items-center justify-center text-mute"><HomeIcon className="w-5 h-5" /></button>
          {([
            { id: 'track', label: 'Live', active: view === 'track', select: resumeTracking },
            { id: 'quick', label: 'Quick Analysis', active: view === 'report' && analysisMode === 'quick', select: () => showAnalysis('quick') },
            { id: 'detail', label: 'Detail Analysis', active: view === 'report' && analysisMode === 'detail', select: () => showAnalysis('detail') },
          ] as const).map(({ id, label, active, select }) => (
            <button key={id} onClick={select} data-nav={id} aria-current={active ? 'page' : undefined} disabled={id === 'track' && (!matchExists || matchOver)}
              className={`min-h-11 min-w-0 rounded-lg border px-1.5 sm:px-3 font-display font-bold uppercase leading-tight tracking-wide text-sm disabled:opacity-40 [overflow-wrap:anywhere] ${active ? 'border-ink text-ink' : 'border-line text-mute'}`}>{t(label)}</button>
          ))}
          <button onClick={() => { clearRestoredLive(); setShowConfig(true); }} data-nav="team" aria-label={t('Own match roster')} disabled={!matchRosterAvailable}
            className="min-h-11 rounded-lg border border-line px-2 sm:px-3 font-display font-bold tracking-wide uppercase text-sm text-mute disabled:opacity-40">{t('Team')}</button>
        </nav>
        <div className="flex flex-1 items-center justify-center gap-1 sm:gap-3">
          <span className="font-display text-[11px] font-bold tracking-[0.14em] text-primary hidden xl:inline">{t("US")}</span>
          <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">{headerScore.own}</span>
          <span className="font-display text-2xl text-mute leading-none">:</span>
          <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">{headerScore.opponent}</span>
          <span className="font-display text-[11px] font-bold tracking-[0.14em] text-secondary hidden xl:inline">{t("THEM")}</span>
          {view === 'report' ? (
            <span className="ml-2 whitespace-nowrap font-display text-[11px] font-semibold tracking-[0.12em] text-mute">
              {analysisSet === null ? t('Match points') : t('Set {n}', { n: analysisSet })}
            </span>
          ) : (
            <span className="font-display text-[11px] font-semibold tracking-[0.12em] text-mute ml-2 hidden xl:inline whitespace-nowrap">
              {`${t('SET')} ${matchOver ? '–' : setNum} · ${gameState.sets.own}–${gameState.sets.opponent}`}{view === 'track' && ` · ${t('TO {n}', { n: setLimit })}`}
            </span>
          )}
        </div>
        {view === 'track' && !needsOpponentLineup && (
          <div className="flex flex-wrap items-center gap-1.5">
            {!matchOver && <>
              <button onClick={handleUndo} disabled={!canUndo(gameState)} data-undo-rally aria-label={t('Undo last rally')} title={t('Undo last rally')}
                className="h-9 w-9 rounded-md border border-line flex items-center justify-center disabled:opacity-30"><Undo2 className="w-4 h-4" /></button>
              <button onClick={redoLast} disabled={!canRedo} data-redo-rally aria-label={t('Redo')} title={t('Redo')}
                className="h-9 w-9 rounded-md border border-line flex items-center justify-center disabled:opacity-30"><Redo2 className="w-4 h-4" /></button>
            </>}
            {(['own', 'opponent'] as TeamSide[]).map(team => {
              const n = timeoutsUsed(team);
              return (
                <button key={team} onClick={() => callTimeout(team)} disabled={matchOver || n >= TIMEOUTS_PER_SET}
                  aria-label={t(team === 'own' ? 'Our timeout' : 'Their timeout')}
                  className={`h-9 px-2.5 rounded-md border font-display font-bold tracking-[0.1em] uppercase text-xs whitespace-nowrap disabled:opacity-35 ${team === 'own' ? 'border-primary/50 text-primary' : 'border-secondary/50 text-secondary'}`}>
                  {t('TO')} {n}/{TIMEOUTS_PER_SET}
                </button>
              );
            })}
            <button data-manual-end-set onClick={manualEndSet} disabled={matchOver}
              className="h-9 px-2.5 rounded-md border border-line font-display font-bold tracking-[0.1em] uppercase text-xs whitespace-nowrap disabled:opacity-30">{t("End set")}</button>
          </div>
        )}
        {nextSetAvailable && <button type="button" onClick={resumeTracking} data-next-set
          className="ml-auto min-h-11 rounded-md bg-ink px-3 font-display font-bold uppercase tracking-wide text-background">{t('Next set')}</button>}
        <div className="hidden lg:block"><FullscreenButton /></div>
      </header>
      {storageNotice}
      {lifecycleNotice}

      {/* MAIN */}
      <main key={lang} className="flex-1 flex flex-col overflow-y-auto lg:overflow-hidden min-h-0">
          {/* Keep the scout mounted during analysis, including uncommitted selections. */}
          {matchExists && !preparationStep && !needsOpponentLineup && <div className={view === 'track' ? 'flex-1 flex flex-col bg-background min-h-0 w-full' : 'hidden'}>
            {matchOver ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-6 p-6 text-center">
                <span className="font-display text-sm font-bold tracking-[0.14em] uppercase text-mute">{t('Match over')}</span>
                <span className={`font-display text-7xl font-bold tabular-nums ${gameState.sets.own > gameState.sets.opponent ? 'text-primary' : 'text-secondary'}`}>{gameState.sets.own}–{gameState.sets.opponent}</span>
                <span className="font-display text-lg font-semibold tracking-[0.08em] text-mute">{gameState.setHistory.map(x => `${x.own}:${x.opponent}`).join('  ·  ')}</span>
                <div className="flex flex-wrap justify-center gap-2 mt-2">
                  <button onClick={() => openLiveAnalysis()} className="h-14 px-6 rounded-lg bg-ink text-[#0D0F12] font-display font-bold uppercase tracking-[0.12em] text-lg">{t('Analysis')}</button>
                  <button onClick={newMatch} className="h-14 px-6 rounded-lg border border-line font-display font-bold uppercase tracking-[0.12em]">{t('New match')}</button>
                  <button onClick={reopenLastSet} className="h-14 px-6 rounded-lg border border-line text-mute font-display font-bold uppercase tracking-[0.12em]">{t('Reopen set {n}', { n: gameState.setHistory.length })}</button>
                </div>
              </div>
            ) : (
            <RallyView
              key={rallyResumeVersion}
              gameState={gameState}
              initialSelection={restoredLive?.selection} onSelection={recordRallySelection}
              onPause={selection => pauseLive(undefined, selection)}
              onDismissRestoredEditor={dismissRestoredRallyEditor}
              setPending={setPending}
              commitRally={commitRally}
              onSub={handleSub}
              onBack={handleBack}
              canBack={canBack(gameState)}
              onRotate={rotateCourt}
              court={court}
              onOpenLineup={() => {
                const lineup = gameState.lineups[setNum];
                if (lineup && lineupIds(lineup).some(id => id && !roster.some(p => p.id === id))) {
                  notify('Reactivate the required player before editing this lineup.');
                  return;
                }
                clearRestoredLive();
                setShowLineup(true);
              }}
              onFirstServe={team => setGameState(prev => chooseFirstServe(prev, setNum, team))}
              onOppEvent={handleOppEvent}
              onOpenOppLineup={openOpponentLineup}
              onAddOpponentPlayer={addOpponentPlayer}
            />
            )}
          </div>}
        {view === 'report' && (
          <div className="min-h-0 flex-1 flex flex-col bg-background">
            <div key={analysisMode} className="min-h-0 flex-1 overflow-y-auto">
            {analysisMode === 'quick' ? (
              <QuickAnalysisView gameState={viewedState} setFilter={analysisSet} onSetFilter={setAnalysisSet}
                selector={reportSelector}
                completedSet={betweenSets && !reportMatchId ? gameState.setHistory.length : null} />
            ) : <ReportView
              gameState={viewedState}
              setFilter={analysisSet}
              onSetFilter={setAnalysisSet}
              onExport={() => handleExport(viewedState)}
              onReset={reportMatchId ? () => deleteMatch(reportMatchId) : newMatch} resetDisabled={lifecycleBlocked}
              past={!!reportMatchId}
              selector={reportSelector}
            />}
            </div>
          </div>
        )}
      </main>

      {/* SET END MODAL */}
      <AnimatePresence>
        {view === 'track' && setEndWinner && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-black/80">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface border border-line p-7 rounded-2xl w-full max-w-sm text-center space-y-5">
              <div className="flex justify-end"><MatchHomeButton onHome={pauseHome} /></div>
              <Trophy className={`w-10 h-10 mx-auto ${setEndWinner === 'own' ? 'text-primary' : 'text-secondary'}`} />
              <div>
                <h3 className="font-display text-3xl font-bold uppercase tracking-[0.04em]">{t('Set {n}', { n: setNum })} · {score.own}:{score.opponent}</h3>
                <p className={`font-display text-lg font-bold uppercase tracking-[0.08em] mt-1 ${setEndWinner === 'own' ? 'text-primary' : 'text-secondary'}`}>
                  {setEndWinner === 'own' ? t('We win the set') : t('{name} wins the set', { name: gameState.opponentName || t('Opponent') })}
                </p>
              </div>
              <div className="space-y-2">
                <button data-set-end-confirm onClick={() => closeSet(setEndWinner)}
                  className="w-full h-14 bg-ink text-[#0D0F12] font-display font-bold uppercase tracking-[0.12em] text-lg rounded-lg">
                  {willFinishMatch(gameState.sets, setEndWinner) ? t('Finish match') : t('End set')}
                </button>
                <button onClick={handleUndo}
                  className="w-full h-12 border border-line font-display font-bold uppercase tracking-[0.1em] text-sm rounded-lg">{t('Undo last point')}</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* LINEUP SHEET */}
      <AnimatePresence>
        {view === 'track' && showLineup && !matchOver && (
          <LineupSheet
            key={`lineup-${setNum}`}
            players={roster}
            setNum={setNum}
            initial={restoredLive?.editor?.kind === 'own' ? restoredLive.editor.draft.lineup
              : gameState.lineups[setNum] ? usableLineup(gameState.lineups[setNum], roster) : defaultLineup(gameState, setNum)}
            initialEditor={restoredLive?.editor?.kind === 'own' ? restoredLive.editor.draft.editor : undefined}
            onPause={draft => pauseLive({ kind: 'own', draft })}
            requiredOpponent={needsOpponentLineup}
            onSave={saveLineup}
            onClose={() => setShowLineup(false)}
          />
        )}
      </AnimatePresence>

      {view === 'track' && (showOppLineup || requiredOpponentEditor) && !matchOver && (
        gameState.oppRoster?.length === 0 ? (
          <OpponentSetupFlow key={setNum} setNum={setNum} current={isCurrentOpponentLineup(gameState, setNum)}
            opponentName={gameState.opponentName} draft={opponentDraft} onChange={setOpponentDraft}
            initial={restoredLive?.editor?.kind === 'opponent-setup' ? restoredLive.editor : undefined}
            onPause={pauseLive}
            onSave={(roster, lineup) => saveOppLineup(lineup, roster)} onClose={() => setShowOppLineup(false)} />
        ) : (
          <OppLineupSheet key={setNum} setNum={setNum} roster={gameState.oppRoster} current={isCurrentOpponentLineup(gameState, setNum)}
            initial={gameState.oppRoster ? usableOpponentLineup(opponentLineupForCapture(gameState, setNum), gameState.oppRoster) : opponentLineupForCapture(gameState, setNum)}
            editor={restoredLive?.editor?.kind === 'opponent' ? restoredLive.editor.draft : undefined}
            onPause={draft => pauseLive({ kind: 'opponent', draft })}
            onSave={saveOppLineup} onClose={() => setShowOppLineup(false)} />
        )
      )}

      {matchRosterAvailable && showConfig && <LiveMatchEditor state={gameState} teamPlayers={matchTeam?.players ?? []} teamName={matchTeam?.name}
        initialDraft={restoredLive?.editor?.kind === 'roster' ? restoredLive.editor.draft : undefined}
        readOnly={protectedRosterVisit}
        onPause={pauseRoster}
        getSavedState={getSavedState}
        isStorageCurrent={local.isActiveCurrent}
        onSave={saveRoster}
        onClose={closeRoster} />}
    </div>
    {confirmModal}
  </>;
}
