import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trophy, Undo2, Redo2, Home as HomeIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GameState, MatchEvent, PendingRally, Player, TeamSide, ROLE_LABEL, SetLineup, TIMEOUTS_PER_SET } from './types';
import {
  calculateStats, currentSetNumber, formatMatchDate, getSetLimit,
  playerLabel, scoreForSet, formatValue, rotationTable, statsByPosition,
  isMatchOver, willFinishMatch, getSetEndWinner, completeSet, legalSubsIn, validMatchDate, localDate,
} from './utils';
import RallyView from './RallyView';
import ReportView from './ReportView';
import QuickAnalysisView from './QuickAnalysisView';
import { analysisScore } from './quickAnalysis';
import { courtState, defaultLineup } from './court';
import { LineupSheet } from './Lineup';
import { attackByPhase, attackByRotation, historyLog, passRows, serveRows, winLoss } from './analysis';
import { computeAlerts } from './alerts';
import { hasStoredMatch, storedMatchStatus, validPreparedMatch, type openLocalData, type Team, type TestTeamInitialization, newId } from './storage';
import { canEditPreparation, initialPreparationStep, reconfirmPreparation, confirmOwnPreparation, confirmOpponentPreparation, requiresOpponentPreparation } from './matchPreparation';
import { getLang, Lang, setLang, t } from './i18n';
import { Home, matchIdentity, Setup, PreparedLineups } from './Home';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import { OppLineupSheet } from './OppViews';
import { oppCourt, captureOpponentLineup, isCurrentOpponentLineup, opponentLineupForCapture, rewindOpponentCapture, effOf, OPP_CATS, oppDistribution, oppPassRows, OppPhase } from './opp';
import { OppLineup, OpponentRosterPlayer } from './types';
import { activePlayers, lineupIds, usableLineup, validLineup, validateRoster } from './roster';
import { hasMatch, inactiveCourtReference } from './matchRoster';
import { TeamManagement } from './TeamManagement';
import { LiveMatchEditor } from './LiveMatchEditor';
import { emptyOpponentDraft, OpponentSetupFlow } from './OpponentRosterEditor';
import { usableOpponentLineup, validOpponentLineup, validOpponentRoster, validOpponentRosterEvent } from './opponentRoster';
import { buttonClass, primaryClass } from './RosterEditor';
import { FullscreenButton } from './FullscreenButton';
import { MatchHomeButton } from './SetupActionBar';
import { analysisResumeLocation, resumeLocation, bindRestoredLive, readRestoredLive, consumeRestoredEditor, type RestoredLiveSnapshot, type LiveEditorDraft, type PreparedDraft, type RallyEditor, type RallySelection, type ResumeLocation, type SetupDraft } from './resumeContext';

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function freshState(players: Player[]): GameState {
  return {
    players,
    events: [],
    setHistory: [],
    sets: { own: 0, opponent: 0 },
    matchDate: localDate(),
    opponentName: '',
    autoScore: true,
    subLimit: 8,
    pending: null,
    lineups: {},
    templateLineup: null,
  };
}

// Pre-rotation saves used a single 'hitter' role
const readPlayers = (players: Player[]): Player[] =>
  players.map((p, index) => ({ ...p, slot: p.slot ?? index + 1, role: (p.role as string) === 'hitter' ? 'outside' : p.role }));

function readMatch(state: GameState, fallbackTeamId?: string, fallbackTeamName?: string): GameState {
  return {
    ...freshState([]), ...state, players: readPlayers(state.players), lineups: state.lineups ?? {},
    teamId: state.teamId ?? fallbackTeamId, teamName: state.teamName ?? fallbackTeamName,
  };
}

// Events between rallies: Undo takes them off alone
const SIDE_KINDS: MatchEvent['kind'][] = ['sub', 'rotate', 'timeout', 'oppSub', 'oppRotate', 'oppLibero'];

type ConfirmState = { message: string; confirmLabel: string; onConfirm: () => void } | null;

export default function App({ local, testTeamInitialization }: {
  local: ReturnType<typeof openLocalData>;
  testTeamInitialization: TestTeamInitialization;
}) {
  const [testTeamStatus, setTestTeamStatus] = useState(testTeamInitialization);
  const readActive = (state: GameState | null): GameState => {
    if (!state) return freshState([]);
    const teamId = state.teamId ?? (state.matchId ? undefined : local.legacyTeamId ?? undefined);
    return readMatch(state, teamId, local.teams?.find(team => team.id === teamId)?.name);
  };
  const [gameState, setGameState] = useState(() => readActive(local.active));
  const lastSaved = useRef(gameState);
  const latestGame = useRef(gameState);
  useLayoutEffect(() => { latestGame.current = gameState; }, [gameState]);
  const [storageFailed, setStorageFailed] = useState(false);
  const [view, setView] = useState<'home' | 'setup' | 'starting' | 'teams' | 'track' | 'report'>('home');
  // IDS-146 RV-B03: confirmations belong to one committed UI snapshot.
  const setCompletionScope = useMemo(() => ({}), [view, gameState]);
  const latestSetCompletionScope = useRef<object | null>(setCompletionScope);
  useLayoutEffect(() => {
    latestSetCompletionScope.current = setCompletionScope;
  }, [setCompletionScope]);
  const [showConfig, setShowConfig] = useState(false);
  const [restoredSetup, setRestoredSetup] = useState<SetupDraft>();
  const [restoredPreparation, setRestoredPreparation] = useState<PreparedDraft>();
  const [restoredLiveSnapshot, setRestoredLive] = useState<RestoredLiveSnapshot>();
  const restoredLive = readRestoredLive(gameState, restoredLiveSnapshot);
  const [rallyResumeVersion, setRallyResumeVersion] = useState(0);
  const rallySelection = useRef<RallySelection | undefined>(undefined);
  const reviewingFromHome = useRef(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showOppLineup, setShowOppLineup] = useState(false);
  const [opponentDraft, setOpponentDraft] = useState(emptyOpponentDraft);
  const [setEndWinner, setSetEndWinner] = useState<TeamSide | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const confirmDialog = useRosterDialogFocus(!!confirmState);
  const cancelConfirm = () => setConfirmState(null);
  const confirmBackdrop = useBackdropCancel(confirmState?.confirmLabel === 'OK' ? undefined : cancelConfirm);
  const [cleanupFailed, setCleanupFailed] = useState(false);
  const [storageConflict, setStorageConflict] = useState(() => !local.invalid && !local.isLifecycleCurrent());
  useEffect(() => {
    const sync = () => setStorageConflict(!local.invalid && !local.isLifecycleCurrent());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [local]);
  const [showLineup, setShowLineup] = useState(false);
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
  const [matches, setMatches] = useState(local.matches);
  const [reportMatchId, setReportMatchId] = useState<string | null>(null); // null = this match
  const [analysisMode, setAnalysisMode] = useState<'quick' | 'detail'>('detail');
  const [analysisSet, setAnalysisSet] = useState<number | null>(null);
  const [betweenSets, setBetweenSets] = useState(false);

  const notify = (message: string) => setConfirmState({ message: t(message), confirmLabel: 'OK', onConfirm: () => {} });
  const storageMessage = 'Changes could not be saved on this device. Check available storage or reload if another tab changed the data.';
  const persistMatch = (next: GameState, archive?: Parameters<typeof local.saveActive>[1], notifyFailure = true) => {
    if (!local.saveActive(next, archive)) { if (notifyFailure) notify(storageMessage); return false; }
    lastSaved.current = next;
    latestGame.current = next;
    setStorageFailed(false);
    setGameState(next);
    return true;
  };
  useEffect(() => {
    if (gameState === lastSaved.current) return;
    const saved = local.saveActive(gameState);
    if (saved) lastSaved.current = gameState;
    setStorageFailed(!saved);
  }, [gameState, local]);

  const matchStarted = hasMatch(gameState);
  const matchExists = hasStoredMatch(gameState);
  const preparationStep = initialPreparationStep(gameState);
  const matchTeam = teams.find(team => team.id === gameState.teamId);
  const roster = activePlayers(gameState);
  const reportMatch = matches.find(match => match.id === reportMatchId);
  const viewedState = useMemo(() => reportMatch
    ? readMatch(reportMatch.state, reportMatch.teamId ?? undefined, reportMatch.teamName)
    : gameState, [reportMatch, gameState]);
  const lifecycleBlocked = local.invalid || local.lifecycleConflict || storageConflict || storageFailed;

  const canChangeMatches = () => {
    if (gameState !== lastSaved.current || storageFailed) { notify(storageMessage); return false; }
    if (!local.isLifecycleCurrent()) {
      setStorageConflict(!local.invalid);
      notify(storageMessage);
      return false;
    }
    return true;
  };

  const deleteMatch = (id: string | null) => {
    const archived = id === null ? undefined : matches.find(match => match.id === id);
    if ((id !== null && !archived) || (id === null && !matchExists) || !canChangeMatches()) return;
    const activeId = gameState.matchId ?? null;
    const { title } = matchIdentity(archived?.state ?? gameState, archived?.teamName);
    setConfirmState({
      message: t('Permanently delete {match}? This cannot be undone.', { match: title }),
      confirmLabel: t('Delete'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        const deleted = id === null ? local.deleteActiveMatch(activeId) : local.deleteSavedMatch(id);
        if (!deleted) { notify(storageMessage); return; }
        if (id === null) adoptActiveMatch(freshState([]));
        else setMatches(local.matches);
        if (id === null || id === reportMatchId) {
          selectReportMatch(null);
          setView('home');
        }
      },
    });
  };

  const resumeSavedMatch = (id: string) => {
    const target = matches.find(match => match.id === id);
    if (!target || storedMatchStatus(target.state) === 'completed' || !canChangeMatches()) return;
    const { title } = matchIdentity(target.state, target.teamName);
    setConfirmState({
      message: t('Continue {match}? The current match, if any, will be moved to the archive.', { match: title }),
      confirmLabel: t('Resume'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        const result = local.resumeArchivedMatch(id);
        if (!result.ok) { notify(storageMessage); return; }
        const next = readActive(local.active);
        adoptActiveMatch(next);
        const destination = restoreMatchLocation(next, true);
        if (result.cleanupPending) {
          setCleanupFailed(true);
          if (destination === 'starting' || destination === 'setup') {
            notify('The match was recovered. Cleanup of the old copy is still pending.');
          }
        }
      },
    });
  };

  const setNum = currentSetNumber(gameState);
  const setLimit = getSetLimit(setNum);
  const score = useMemo(() => scoreForSet(gameState.events, setNum), [gameState.events, setNum]);
  const matchOver = isMatchOver(gameState.sets);
  const selectReportMatch = (id: string | null) => {
    setReportMatchId(id);
    setAnalysisSet(null);
  };
  const openLiveAnalysis = (completedSet?: number, final = matchOver, mode: 'quick' | 'detail' = final ? 'detail' : 'quick') => {
    setReportMatchId(null);
    setAnalysisMode(mode);
    setAnalysisSet(final ? null : completedSet ?? setNum);
    setBetweenSets(!final && completedSet !== undefined);
    setView('report');
  };
  const resumeTracking = () => {
    if (reviewingFromHome.current) {
      if (!canChangeMatches()) return;
      const current = local.active;
      if (!current) return;
      restoreMatchLocation(readActive(current), true);
      return;
    }
    reviewingFromHome.current = false;
    setBetweenSets(false);
    setView(preparationStep ? 'starting' : 'track');
  };
  function restoreMatchLocation(next: GameState, preferLive = false) {
    // IDS-146 RV-B02: hydrate a new RallyView only at an explicit resume boundary.
    setRallyResumeVersion(version => version + 1);
    reviewingFromHome.current = false;
    const saved = resumeLocation(next);
    const preparation = initialPreparationStep(next);
    const finished = isMatchOver(next.sets);
    setReportMatchId(null);
    setBetweenSets(false);
    setRestoredSetup(undefined);
    setRestoredPreparation(undefined);
    setRestoredLive(undefined);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    rallySelection.current = undefined;
    if (saved?.page === 'analysis') {
      setRestoredLive(bindRestoredLive(next, saved.selection ? { page: 'live', selection: saved.selection } : undefined));
      if (preferLive && !finished) {
        setView(preparation ? 'starting' : 'track');
        return preparation ? 'starting' : 'track';
      }
      setAnalysisMode(saved.mode);
      setAnalysisSet(saved.filter);
      setBetweenSets(saved.betweenSets && !finished);
      setView('report');
      return 'report';
    }
    if (!finished && saved?.page === 'setup' && canEditPreparation(next)) {
      setRestoredSetup(saved.draft);
      setView('setup');
      return 'setup';
    }
    if (!finished && saved?.page === 'live' && (!preparation || saved.analysis)) {
      setRestoredLive(bindRestoredLive(next, saved));
      rallySelection.current = saved.selection;
      const editor = saved.editor;
      if (editor?.kind === 'roster') setShowConfig(true);
      if (editor?.kind === 'own') setShowLineup(true);
      if (editor?.kind === 'opponent' || editor?.kind === 'opponent-setup') setShowOppLineup(true);
      if (editor?.kind === 'opponent-setup') setOpponentDraft(editor.roster);
      if (saved.analysis && !preferLive) {
        setAnalysisMode(saved.analysis.mode);
        setAnalysisSet(saved.analysis.filter);
        setBetweenSets(saved.analysis.betweenSets);
        setView('report');
        return 'report';
      }
    }
    if (!finished && preparation) {
      if (saved?.page === 'starting') setRestoredPreparation(saved.draft);
      setView('starting');
      return 'starting';
    }
    setView(finished ? 'report' : 'track');
    return finished ? 'report' : 'track';
  }
  const resumeCurrentMatch = () => {
    if (matchExists && !matchOver && canChangeMatches()) restoreMatchLocation(readActive(local.active), true);
  };
  const showAnalysis = (mode: 'quick' | 'detail') => {
    if (view === 'report') setAnalysisMode(mode);
    else openLiveAnalysis(undefined, matchOver, mode);
  };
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
    setRestoredLive(undefined);
    setOpponentDraft(emptyOpponentDraft());
    setShowOppLineup(true);
  };

  const saveLineup = (lineup: SetLineup, scoutOpp: boolean) => {
    if (needsOpponentLineup && (
      view !== 'track'
      || latestGame.current !== gameState
      || latestSetCompletionScope.current !== setCompletionScope
    )) return;
    if (!validLineup(lineup, roster)) return;
    if (!persistMatch({ ...gameState, lineups: { ...gameState.lineups, [setNum]: lineup }, templateLineup: lineup, pending: null })) return;
    setRestoredLive(prev => consumeRestoredEditor(gameState, prev, 'own'));
    setShowLineup(false);
    if (scoutOpp) openOpponentLineup();
    flash(`Set ${setNum} lineup saved`);
  };
  const saveOppLineup = (lu: OppLineup, opponentRoster = gameState.oppRoster) => {
    if (needsOpponentLineup && (
      needsLineup || view !== 'track'
      || latestGame.current !== gameState
      || latestSetCompletionScope.current !== setCompletionScope
    )) return;
    if (opponentRoster && (!validOpponentRoster(opponentRoster) || !validOpponentLineup(lu, opponentRoster))) return;
    if (persistMatch({
      ...gameState, oppRoster: opponentRoster, oppScout: true,
      oppLineups: { ...(gameState.oppLineups ?? {}), [setNum]: captureOpponentLineup(gameState, setNum, lu, Date.now()) },
    })) {
      setRestoredLive(prev => consumeRestoredEditor(gameState, prev, 'opponent', 'opponent-setup'));
      setShowOppLineup(false);
    }
  };
  const addOpponentPlayer = (player: OpponentRosterPlayer): boolean => {
    if (!gameState.oppRoster?.length || matchOver) return false;
    const next = [...gameState.oppRoster, { id: player.id, name: player.name.trim(), number: player.number.trim(), role: player.role }];
    if (!validOpponentRoster(next)) return false;
    return persistMatch({ ...gameState, oppRoster: next });
  };
  // Their sub / rotation fix / libero change. A number that was '?' also fixes this set's earlier attacks of that player
  const handleOppEvent = (e: MatchEvent) => setGameState(prev => {
    if (prev.oppRoster?.length && !validOpponentRosterEvent(oppCourt(prev, e.set), prev.oppRoster, e)) return prev;
    let events = prev.events;
    if (e.kind === 'oppSub' && e.fix) events = events.map(x => (x.kind === 'oppAttack' && x.set === e.set && x.slot === e.slot && x.num === '?' ? { ...x, num: e.num } : x));
    return { ...prev, events: [...events, e] };
  });

  const timeoutsUsed = (team: TeamSide) => currentSetEvents.filter(e => e.kind === 'timeout' && e.team === team).length;
  const callTimeout = (team: TeamSide) => {
    if (view !== 'track' || matchOver || timeoutsUsed(team) >= TIMEOUTS_PER_SET) return;
    const event: MatchEvent = { kind: 'timeout', id: uid('e'), set: setNum, team, timestamp: Date.now() };
    setGameState(prev => {
      if (currentSetNumber(prev) !== setNum || isMatchOver(prev.sets)
        || prev.events.filter(e => e.set === setNum && e.kind === 'timeout' && e.team === team).length >= TIMEOUTS_PER_SET) return prev;
      return { ...prev, events: [...prev.events, event] };
    });
    openLiveAnalysis();
  };

  const rotateCourt = (delta: number) => {
    pushEvent({ kind: 'rotate', id: uid('e'), set: setNum, delta, timestamp: Date.now() });
    flash(delta > 0 ? 'Rotated forward' : 'Rotated back');
  };

  // Set end detection
  useEffect(() => {
    setSetEndWinner(getSetEndWinner(score, setNum, matchOver));
  }, [score, setNum, matchOver]);

  // No pop-up notifications during play (kept as a hook in case a quiet status line comes back)
  const flash = (_msg: string) => {};

  const pushEvent = (e: MatchEvent) => setGameState(prev => ({ ...prev, events: [...prev.events, e] }));

  const handleSub = (inId: string, outId: string) => {
    const inP = roster.find(p => p.id === inId);
    const outP = roster.find(p => p.id === outId);
    if (!inP || !outP || inId === outId) return;
    const counts = inP.role !== 'libero' && outP.role !== 'libero';
    if (gameState.activeRosterIds !== undefined) {
      if (!court.display.includes(outId)) return;
      if (counts && !legalSubsIn(gameState, setNum, outId, court.positions).includes(inId)) return;
      if (!counts && (inP.role !== 'libero' || outP.role !== 'libero')) return;
    }
    // Incoming player takes the outgoing player's court position (see court.ts replay)
    setGameState(prev => ({
      ...prev,
      events: [...prev.events, { kind: 'sub', id: uid('e'), set: setNum, inId, outId, counts, timestamp: Date.now() }],
    }));
    flash(`${playerLabel(inP)} in · ${playerLabel(outP)} out`);
  };

  // Back = last action: one step back in the rally; right after a point it reopens that rally at its final rating
  const handleBack = () => {
    const snapshot = gameState.lastRally?.pending;
    if (!gameState.pending && snapshot?.actions.some(e => e.kind === 'stat' && !roster.some(p => p.id === e.playerId))) {
      notify('Reactivate the required player before restoring this court state.');
      return;
    }
    const prev = gameState;
    const s = currentSetNumber(prev);
    const p = prev.pending && prev.pending.set === s ? prev.pending : null;
    if (p && p.history.length > 0) {
      const h = p.history[p.history.length - 1];
      setGameState({ ...prev, pending: { ...p, step: h.step, actions: p.actions.slice(0, h.actionCount), trail: (p.trail ?? []).slice(0, h.trailCount ?? 0), history: p.history.slice(0, -1) } });
      return;
    }
    const lr = prev.lastRally;
    if (!lr || lr.set !== s) return;
    const inSet = prev.events.filter(e => e.set === s);
    if (inSet[inSet.length - 1]?.rallyId !== lr.rallyId) return; // something happened since (sub, timeout)
    const next = rewindOpponentCapture(prev, { ...prev, events: prev.events.filter(e => e.rallyId !== lr.rallyId), pending: lr.pending, lastRally: null });
    if (!next) { notify('Cannot safely undo across the opponent lineup capture.'); return; }
    setGameState(next);
  };
  const canBack = (() => {
    const p = gameState.pending && gameState.pending.set === setNum ? gameState.pending : null;
    if (p && p.history.length > 0) return true;
    const lr = gameState.lastRally;
    return !!lr && lr.set === setNum && currentSetEvents[currentSetEvents.length - 1]?.rallyId === lr.rallyId;
  })();

  // Undo (header) = the whole last rally (or the last sub/rotate/timeout); a rally in progress is dropped too
  const undoRallyOf = (prev: GameState): GameState => {
    const s = currentSetNumber(prev);
    // Mid-rally, Undo first drops the rally in progress (replaces the old Replay button),
    // unless a timeout/sub/rotate came after the rally started: that comes off first, alone.
    const pend = prev.pending && prev.pending.set === s && prev.pending.actions.length > 0 ? prev.pending : null;
    if (pend) {
      const lastEv = [...prev.events].reverse().find(e => e.set === s);
      const sideAfter = lastEv && (SIDE_KINDS.includes(lastEv.kind)) && lastEv.timestamp >= pend.actions[0].timestamp;
      if (!sideAfter) return { ...prev, pending: null };
    }
    let lastIdx = -1;
    for (let i = prev.events.length - 1; i >= 0; i--) {
      if (prev.events[i].set === s) { lastIdx = i; break; }
    }
    if (lastIdx < 0) {
      if (prev.pending) return { ...prev, pending: null };
      // Nothing played yet: undo the first-serve choice so it can be picked again
      const lu = prev.lineups?.[s];
      return lu?.firstServe ? { ...prev, lineups: { ...prev.lineups, [s]: { ...lu, firstServe: null } } } : prev;
    }
    const last = prev.events[lastIdx];
    const events = last.rallyId
      ? prev.events.filter(e => e.rallyId !== last.rallyId)
      : prev.events.filter((_, i) => i !== lastIdx);
    // A timeout/sub comes off alone; the rally in progress stays
    const side = SIDE_KINDS.includes(last.kind);
    return { ...prev, events, pending: side ? prev.pending : null, lastRally: side ? prev.lastRally : null };
  };
  // Redo brings back what Undo removed, as long as nothing else happened in between
  const [redoStack, setRedoStack] = useState<GameState[]>([]);
  const undoResult = useRef<GameState | null>(null);
  useEffect(() => {
    if (gameState !== undoResult.current && redoStack.length) setRedoStack([]);
  }, [gameState]); // eslint-disable-line react-hooks/exhaustive-deps
  const handleUndo = () => {
    const candidate = undoRallyOf(gameState);
    if (candidate === gameState) return;
    const next = rewindOpponentCapture(gameState, candidate);
    if (!next) { notify('Cannot safely undo across the opponent lineup capture.'); return; }
    if (inactiveCourtReference(next)) { notify('Reactivate the required player before restoring this court state.'); return; }
    setRedoStack(r => [...r, gameState]);
    undoResult.current = next;
    setGameState(next);
  };
  const handleRedo = () => {
    const top = redoStack[redoStack.length - 1];
    if (!top) return;
    setRedoStack(r => r.slice(0, -1));
    undoResult.current = top;
    setGameState(top);
  };
  const canUndo = currentSetEvents.length > 0 || !!(gameState.pending && gameState.pending.set === setNum) || !!gameState.lineups?.[setNum]?.firstServe;

  const commitRally = (events: MatchEvent[], message: string, snapshot?: PendingRally) => {
    const rallyId = events.find(e => e.rallyId)?.rallyId;
    setGameState(prev => ({ ...prev, events: [...prev.events, ...events], pending: null,
      lastRally: snapshot && rallyId ? { set: currentSetNumber(prev), rallyId, pending: snapshot } : null }));
    flash(message);
  };

  const setPending = (pending: PendingRally | null) => setGameState(prev => ({ ...prev, pending }));

  const closeSet = (winner: TeamSide, manual = false) => {
    if (needsOpponentLineup) return;
    if (view !== 'track'
      || latestSetCompletionScope.current !== setCompletionScope
      || latestGame.current !== gameState) return;

    if (!manual && getSetEndWinner(score, setNum, matchOver) !== winner) return;

    const next = completeSet(gameState, winner, {
      matchId: gameState.matchId ?? null,
      set: setNum,
    });

    if (next === gameState || !canChangeMatches()) return;

    // Persist first. persistMatch updates latestGame synchronously,
    // so another click on the old dialog cannot complete the next set.
    if (!persistMatch(next)) return;

    latestSetCompletionScope.current = null;
    setRestoredLive(undefined);
    setSetEndWinner(null);
    setShowLineup(false);
    setShowOppLineup(false);
    openLiveAnalysis(setNum, isMatchOver(next.sets));
  };

  // Undo a set end (e.g. the last point of the match was a mistake): the set is open again
  const reopenLastSet = () => {
    const last = gameState.setHistory.at(-1);
    if (!last) return;
    const winner: TeamSide = last.own > last.opponent ? 'own' : 'opponent';
    const next = { ...gameState, setHistory: gameState.setHistory.slice(0, -1),
      sets: { ...gameState.sets, [winner]: Math.max(0, gameState.sets[winner] - 1) } };
    if (inactiveCourtReference(next)) { notify('Reactivate the required player before restoring this court state.'); return; }
    setRestoredLive(undefined);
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

  // IDS-146: opening a draft does not replace the current match.
  const resumeCreation = () => {
    if (!canChangeMatches()) return;
    const draft = local.creationDraft;
    if (!draft) return;
    setRestoredSetup(draft);
    setView('setup');
  };
  const deleteCreation = () => {
    const draft = local.creationDraft;
    if (!draft || !canChangeMatches()) return;
    setConfirmState({
      message: t('Permanently delete the unfinished match setup?'),
      confirmLabel: t('Delete setup draft'),
      onConfirm: () => {
        if (!canChangeMatches()) return;
        if (!local.deleteCreationDraft(draft.id)) { notify(storageMessage); return; }
        setRestoredSetup(undefined);
      },
    });
  };
  const newMatch = () => {
    if (!canChangeMatches()) return;
    if (local.creationDraft) { resumeCreation(); return; }
    setRestoredSetup(undefined);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    setView('setup');
  };
  const prepareMatch = (team: Team, players: Player[], opponent: string, date: string): GameState => {
    return {
      ...freshState(players),
      activeRosterIds: players.map(p => p.id), matchDate: date, opponentName: opponent,
      teamId: team.id, teamName: team.name, subLimit: team.subLimit, autoScore: gameState.autoScore,
    };
  };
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
  // Keep the entire previously saved match until roster confirmation succeeds.
  // Ref equality also rejects a second click before React has rendered the committed state.
  const prepareAndSaveMatch = (draft: GameState): boolean => {
    if (!validPreparedMatch(draft)) return false;
    if (gameState !== lastSaved.current || storageFailed) { notify(storageMessage); return false; }
    if (local.invalid || local.lifecycleConflict) { notify(storageMessage); return false; }
    if (draft.matchId === gameState.matchId) {
      const next = reconfirmPreparation(gameState, draft);
      if (!next) return false;
      if (!local.isLifecycleCurrent()) { notify(storageMessage); return false; }
      return persistMatch(next);
    }
    if (!local.createPreparedMatch(draft)) { notify(storageMessage); return false; }
    adoptActiveMatch(draft);
    return true;
  };

  // Reset only editor state when ownership changes. The accepted snapshot is already persisted.
  function adoptActiveMatch(next: GameState) {
    setRestoredLive(undefined);
    rallySelection.current = undefined;
    lastSaved.current = next;
    latestGame.current = next;
    shownAlerts.current = null;
    undoResult.current = null;
    setRedoStack([]);
    setStorageFailed(false);
    setGameState(next);
    setMatches(local.matches);
    setStorageConflict(false);
    setCleanupFailed(false);
    setAnalysisMode('detail');
    setShowSettings(false);
    selectReportMatch(null);
    setBetweenSets(false);
    setSetEndWinner(null);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    setOpponentDraft(emptyOpponentDraft());
  }
  const savePreparedOwn = (id: string, lineup: SetLineup, scout: boolean): boolean => {
    if (gameState !== lastSaved.current || storageFailed) { notify(storageMessage); return false; }
    if (!local.isLifecycleCurrent()) { notify(storageMessage); return false; }
    const next = confirmOwnPreparation(gameState, id, lineup, scout);
    if (!next || !persistMatch(next)) return false;
    if (!scout) setView('track');
    return true;
  };
  const savePreparedOpponent = (id: string, lineup: OppLineup): boolean => {
    if (gameState !== lastSaved.current || storageFailed) { notify(storageMessage); return false; }
    if (!local.isLifecycleCurrent()) { notify(storageMessage); return false; }
    const next = confirmOpponentPreparation(gameState, id, lineup);
    if (!next || !persistMatch(next)) return false;
    setView('track');
    return true;
  };

  const handleExport = (gameState: GameState) => {
    const st = calculateStats(gameState, null);
    const date = formatMatchDate(gameState.matchDate);
    const opp = gameState.opponentName || 'Opponent';
    let csv = `Match Date: ${date}\nOpponent: ${opp}\nSets: ${gameState.sets.own} - ${gameState.sets.opponent}\n`;
    if (gameState.setHistory.length) {
      csv += `Set Scores: ${gameState.setHistory.map((s, i) => `Set${i + 1} ${s.own}-${s.opponent}`).join(', ')}\n`;
    }
    csv += `\nPlayer,Role,Serve -,Serve 0,Serve #,Serve Eff,Attack -,Attack 0,Attack #,Attack Recycles,Attack Eff,Pass -,Pass 0,Pass #,Pass Eff,Set Attempts,Assists,Assist %,W-L\n`;
    const wlMap = winLoss(gameState, null);
    const line = (label: string, role: string, s: typeof st.team, wlv: string) =>
      `${label},${role},${s.serve.minus},${s.serve.zero},${s.serve.plus},${formatValue('serve', s.serve.value)},` +
      `${s.attack.minus},${s.attack.zero - s.attack.recycle},${s.attack.plus},${s.attack.recycle},${formatValue('attack', s.attack.value)},` +
      `${s.pass.minus},${s.pass.zero},${s.pass.plus},${formatValue('pass', s.pass.value)},` +
      `${s.set.total},${s.set.plus},${formatValue('set', s.set.value)},${wlv}\n`;
    st.players.forEach(ps => {
      const idx = gameState.players.findIndex(p => p.id === ps.player.id);
      csv += line(playerLabel(ps.player, idx), ROLE_LABEL[ps.player.role], ps, String(wlMap[ps.player.id] ?? 0));
    });
    csv += line('TEAM', '', st.team, '');
    csv += `\nBY ROTATION\nRotation,Won,Lost,Side-out won,Side-out total,Break won,Break total\n`;
    rotationTable(gameState, null).forEach(r => { csv += `R${r.rotation},${r.won},${r.lost},${r.soWon},${r.soTotal},${r.bpWon},${r.bpTotal}\n`; });
    csv += `\nBY POSITION\nPlayer,Position,Serve Eff,Serve n,Attack Eff,Attack n,Pass Eff,Pass n\n`;
    gameState.players.forEach((pl, idx) => {
      const bp = statsByPosition(gameState, pl.id, null);
      Object.keys(bp).map(Number).sort().forEach(pos => {
        const b = bp[pos];
        csv += `${playerLabel(pl, idx)},P${pos},${formatValue('serve', b.serve.value)},${b.serve.total},${formatValue('attack', b.attack.value)},${b.attack.total},${formatValue('pass', b.pass.value)},${b.pass.total}\n`;
      });
    });
    const o = st.opponent;
    csv += `\nOPPONENT\nAttack points,${o.opp_attack_point}\nAces,${o.opp_ace}\nAttack mistakes,${o.opp_attack_error}\nService mistakes,${o.opp_serve_error}\nOur blocks,${o.opp_blocked}\nOur unforced errors,${o.own_error}\nOther points us,${o.other_us}\nOther points them,${o.other_them}\n`;
    const p100 = (v: number | null) => (v === null ? '' : `${Math.round(v * 100)}%`);
    csv += `\nPASSING (scale)\nPlayer,N,=,/,-,!,+,#,Positive %,Perfect %,Error %\n`;
    passRows(gameState, null).forEach(r => { const c = r.counts; csv += `${r.name},${r.n},${c['=']},${c['/']},${c['-']},${c['!']},${c['+']},${c['#']},${p100((c['#'] + c['+']) / r.n)},${p100(c['#'] / r.n)},${p100(c['='] / r.n)}\n`; });
    csv += `\nSERVING (scale)\nPlayer,N,=,-,!,+,/,#,Pressure %\n`;
    serveRows(gameState, null).forEach(r => { const c = r.counts; csv += `${r.name},${r.n},${c['=']},${c['-']},${c['!']},${c['+']},${c['/']},${c['#']},${p100((c['#'] + c['+'] + c['/']) / r.n)}\n`; });
    csv += `\nATTACK BY ROTATION (eff / attempts)\nPlayer,R1,R2,R3,R4,R5,R6,All\n`;
    attackByRotation(gameState, null).rows.forEach(r => { csv += `${r.name},${r.byRot.map(l => l.att ? `${p100(l.eff)} / ${l.att}` : '').join(',')},${p100(r.all.eff)} / ${r.all.att}\n`; });
    csv += `\nATTACK BY PASS (eff / attempts)\nPlayer,In system,Out of system,Transition\n`;
    attackByPhase(gameState, null).forEach(r => { const f = (l: { eff: number | null; att: number }) => (l.att ? `${p100(l.eff)} / ${l.att}` : ''); csv += `${r.name},${f(r.byPhase.in)},${f(r.byPhase.out)},${f(r.byPhase.transition)}\n`; });
    // Opponent scouting (whole match, every player who played)
    const oppAtt = gameState.events.filter(e => e.kind === 'oppAttack');
    const oppPass = oppPassRows(gameState, null, null);
    if (oppAtt.length || oppPass.length) {
      const eff100 = (l: { n: number; kill: number; err: number }) => (l.n ? p100(effOf({ ...l, nums: {} })) : '');
      csv += `\nOPPONENT PASSING (scale)\nPlayer,N,=,/,-,!,+,#,Positive %,Perfect %,Error %\n`;
      oppPass.forEach(r => { const c = r.counts; csv += `${r.id === 'team' ? 'TEAM' : r.name},${r.n},${c['=']},${c['/']},${c['-']},${c['!']},${c['+']},${c['#']},${p100((c['#'] + c['+']) / r.n)},${p100(c['#'] / r.n)},${p100(c['='] / r.n)}\n`; });
      const byNum: Record<string, { cat: Set<string>; all: { n: number; kill: number; err: number }; good: { n: number; kill: number; err: number } }> = {};
      oppAtt.forEach(e => {
        if (e.kind !== 'oppAttack' || !e.num) return;
        const r = (byNum[e.num] ??= { cat: new Set(), all: { n: 0, kill: 0, err: 0 }, good: { n: 0, kill: 0, err: 0 } });
        if (e.cat) r.cat.add(e.cat);
        for (const l of [r.all, ...(e.pass === '#' || e.pass === '+' ? [r.good] : [])]) { l.n++; if (e.code === 'kill') l.kill++; if (e.code === 'err' || e.code === 'blk') l.err++; }
      });
      csv += `\nOPPONENT ATTACK BY PLAYER\nPlayer,Role,Attempts,Kills,Errors (incl. our blocks),Eff,Attempts after #/+ pass,Eff after #/+ pass\n`;
      Object.entries(byNum).sort((a, b) => b[1].all.n - a[1].all.n).forEach(([n, r]) => { csv += `#${n},${[...r.cat].join('/')},${r.all.n},${r.all.kill},${r.all.err},${eff100(r.all)},${r.good.n},${eff100(r.good)}\n`; });
      const untapped = oppAtt.filter(e => e.kind === 'oppAttack' && !e.num).length;
      if (untapped) csv += `No attacker tapped,,${untapped}\n`;
      const phases: [OppPhase, string][] = [['all', 'all attacks'], ['good', 'after their #/+ pass'], ['bad', 'after their −/! pass']];
      phases.forEach(([ph, label]) => {
        const d = oppDistribution(gameState, null, ph, null);
        csv += `\nOPPONENT SETTER DISTRIBUTION · ${label} (share / attempts / eff)\nRotation,${OPP_CATS.join(',')},Setter dump,Total\n`;
        for (let r = 1; r <= 6; r++) {
          const b = d[r];
          const cell = (l: { n: number; kill: number; err: number }) => (l.n ? `${p100(l.n / b.total)} / ${l.n} / ${eff100(l)}` : '');
          csv += `R${r},${OPP_CATS.map(c => cell(b.cats[c])).join(',')},${cell(b.cats.S)},${b.total}\n`;
        }
      });
    }
    csv += `\nEVENT LOG (time = when the scout tapped)\nTime,Set,Score,Event\n`;
    historyLog(gameState, null).forEach(h => { csv += `${new Date(h.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })},${h.set},${h.kind === 'point' || h.kind === 'alert' ? `${h.own}:${h.opponent}` : ''},${h.kind === 'alert' ? `${t('Alert')}: ` : ''}${h.text.replace(/,/g, ' ')}\n`; });
    // Share sheet with a CSV file (Mail, AirDrop, Files, WhatsApp...). Fallback: download. No mailto: it opens whatever the default mail app is and cuts long bodies
    const safe = (x: string) => x.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');
    const fileName = `IndoorStats_${(gameState.matchDate || new Date().toISOString()).slice(0, 10)}_${safe(opp)}.csv`;
    const file = new File(['\ufeff' + csv], fileName, { type: 'text/csv' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare && nav.canShare({ files: [file] })) {
      nav.share({ files: [file], title: `IndoorStats · vs ${opp} · ${date}` }).catch(() => { /* cancelled */ });
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  const openMatch = (id: string | null) => {
    const target = id === null ? local.active : matches.find(match => match.id === id)?.state;
    const saved = target && analysisResumeLocation(id === null ? target : { ...target, matchId: id });
    if (id === null && preparationStep && !saved) { resumeCurrentMatch(); return; }
    reviewingFromHome.current = true;
    setRestoredLive(bindRestoredLive(gameState, id === null && saved?.selection ? { page: 'live', selection: saved.selection } : undefined));
    selectReportMatch(id);
    setAnalysisMode(saved?.mode ?? 'detail');
    if (saved) setAnalysisSet(saved.filter);
    setBetweenSets(id === null && !!saved?.betweenSets && !matchOver);
    setView('report');
  };

  function pauseAndGoHome(write: () => boolean, committed?: () => void) {
    if (!write()) {
      setStorageConflict(!local.invalid && !local.isLifecycleCurrent());
      setConfirmState({ message: t(storageMessage), confirmLabel: t('Retry'),
        onConfirm: () => pauseAndGoHome(write, committed) });
      return;
    }
    committed?.();
    latestSetCompletionScope.current = null;
    setRestoredLive(undefined);
    setShowConfig(false);
    setShowLineup(false);
    setShowOppLineup(false);
    setView('home');
  }

  const pauseActive = (location: ResumeLocation, fromSavedAnalysis = false) => {
    const next = latestGame.current;
    pauseAndGoHome(
      () => latestGame.current === next && local.pauseActive(next, location, fromSavedAnalysis),
      () => { lastSaved.current = next; setStorageFailed(false); },
    );
  };
  // IDS-146 RV-N03: explicit dismissal of a restored rally editor consumes
  // just that editor. It is not a new match action or a pause to Home.
  const dismissRestoredRallyEditor = (editor: RallyEditor, selection: RallySelection): boolean => {
    const next = latestGame.current;
    const owned = readRestoredLive(next, restoredLiveSnapshot);
    if (JSON.stringify(owned?.selection?.editor) !== JSON.stringify(editor)) return true;
    if (view !== 'track' || reviewingFromHome.current || next !== gameState
      || next !== lastSaved.current || storageFailed || !local.isLifecycleCurrent()) {
      notify(storageMessage);
      return false;
    }
    const stored = local.active;
    const saved = stored && resumeLocation(stored);
    if (!stored || (stored.matchId ?? null) !== (next.matchId ?? null)
      || currentSetNumber(stored) !== currentSetNumber(next)) {
      notify(storageMessage);
      return false;
    }
    if ((saved?.page === 'live' || saved?.page === 'analysis') && saved.selection?.editor) {
      if (JSON.stringify(saved.selection.editor) !== JSON.stringify(editor)) {
        notify(storageMessage);
        return false;
      }
      const review = analysisResumeLocation(stored);
      const location: ResumeLocation = saved.page === 'live'
        ? { ...saved, selection, ...(saved.analysis ? { analysis: { ...(review ?? saved.analysis), selection } } : {}) }
        : { ...(review ?? saved), selection };
      if (!local.pauseActive(next, location)) {
        notify(storageMessage);
        return false;
      }
    } else if (saved && saved.page !== 'live' && saved.page !== 'analysis') {
      notify(storageMessage);
      return false;
    }
    rallySelection.current = selection;
    setRestoredLive(prev => {
      const current = readRestoredLive(next, prev);
      return current && JSON.stringify(current.selection?.editor) === JSON.stringify(editor)
        ? bindRestoredLive(next, { ...current, selection }) : prev;
    });
    return true;
  };
  const analysisLocation = (): Extract<ResumeLocation, { page: 'analysis' }> =>
    ({ page: 'analysis', mode: analysisMode, filter: analysisSet, betweenSets,
      selection: reportMatchId || preparationStep || matchOver ? undefined : rallySelection.current });
  const pauseLive = (editor?: LiveEditorDraft, selection = rallySelection.current) => pauseActive({ page: 'live',
    selection, editor, analysis: editor && view === 'report' ? analysisLocation() : undefined });
  const pauseHome = () => {
    if (view === 'report' && reportMatchId) {
      pauseAndGoHome(() => gameState === lastSaved.current && local.pauseSavedAnalysis(reportMatchId, analysisLocation()),
        () => setMatches(local.matches));
    } else if (view === 'report' && matchExists) pauseActive(analysisLocation(), reviewingFromHome.current);
    else if (view === 'track' && matchExists && !matchOver) pauseLive();
    else setView('home');
  };
  const pauseSetup = (draft: SetupDraft) => {
    if (gameState.matchId === draft.id) pauseActive({ page: 'setup', draft });
    else pauseAndGoHome(() => local.saveCreationDraft(draft));
  };
  const confirmModal = renderConfirm();
  const storageNotice = (local.invalid || storageFailed) && (
    <div role="alert" className="bg-card px-4 py-2 text-bad text-sm">
      {t(local.invalid ? 'Some local data could not be read. The original data is retained.' : storageMessage)}
      {storageFailed && <button className="ml-3 underline" onClick={() => persistMatch(gameState)}>{t('Retry')}</button>}
    </div>
  );
  const pendingCleanup = local.legacyCleanupPending;
  const lifecycleNotice = <>
    {(storageConflict || local.lifecycleConflict) && <p role="alert" className="bg-card px-4 py-2 text-sm text-bad">
      {t('Saved match data conflicts with this session. Reload before changing matches.')}
    </p>}
    {pendingCleanup.length > 0 && <div className="bg-card px-4 py-2 text-sm">
      <p role="status">{t('The match was recovered. Cleanup of the old copy is still pending.')}</p>
      {cleanupFailed && <p role="alert" className="text-bad">{t('The old match copy could not be removed.')}</p>}
      <button type="button" className={buttonClass} disabled={lifecycleBlocked} onClick={() => {
        if (!canChangeMatches()) return;
        const remaining = local.legacyCleanupPending;
        const failed = remaining.some(id => !local.retryLegacyCleanup(id));
        setCleanupFailed(failed);
        setMatches(local.matches);
      }}>{t('Retry cleanup')}</button>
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
  // IDS-146 RV-B07: visiting Team is not ownership of a paused editor.
  const storedForTeam = local.active;
  const storedTeamResume = storedForTeam
    && (storedForTeam.matchId ?? null) === (gameState.matchId ?? null)
    && storedForTeam.setHistory.length === gameState.setHistory.length
    ? resumeLocation(storedForTeam) : undefined;
  const protectedRosterVisit = !!storedTeamResume
    && restoredLive?.editor?.kind !== 'roster'
    && (
      storedTeamResume.page === 'setup'
      || storedTeamResume.page === 'starting'
      || (storedTeamResume.page === 'live'
        && !!(storedTeamResume.editor || storedTeamResume.selection?.editor))
    );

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
          <button onClick={() => { setRestoredLive(undefined); setShowConfig(true); }} data-nav="team" aria-label={t('Own match roster')} disabled={!matchRosterAvailable}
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
              <button onClick={handleUndo} disabled={!canUndo} data-undo-rally aria-label={t('Undo last rally')} title={t('Undo last rally')}
                className="h-9 w-9 rounded-md border border-line flex items-center justify-center disabled:opacity-30"><Undo2 className="w-4 h-4" /></button>
              <button onClick={handleRedo} disabled={!redoStack.length} data-redo-rally aria-label={t('Redo')} title={t('Redo')}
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
              initialSelection={restoredLive?.selection} onSelection={selection => { rallySelection.current = selection; }}
              onPause={selection => pauseLive(undefined, selection)}
              onDismissRestoredEditor={dismissRestoredRallyEditor}
              setPending={setPending}
              commitRally={commitRally}
              onSub={handleSub}
              onBack={handleBack}
              canBack={canBack}
              onRotate={rotateCourt}
              court={court}
              onOpenLineup={() => {
                const lineup = gameState.lineups[setNum];
                if (lineup && lineupIds(lineup).some(id => id && !roster.some(p => p.id === id))) {
                  notify('Reactivate the required player before editing this lineup.');
                  return;
                }
                setRestoredLive(undefined);
                setShowLineup(true);
              }}
              onFirstServe={team => setGameState(prev => prev.lineups?.[setNum] ? ({ ...prev, lineups: { ...prev.lineups, [setNum]: { ...prev.lineups[setNum], firstServe: team } } }) : prev)}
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
        onPause={draft => {
          if (protectedRosterVisit && storedTeamResume) {
            // Preserve the actual paused editor, not the additional visit.
            if (view === 'report') pauseActive(analysisLocation(), true);
            else pauseActive(storedTeamResume);
            return;
          }
          if (draft) pauseLive({ kind: 'roster', draft });
          else if (view === 'report') pauseActive(analysisLocation(), reviewingFromHome.current);
          else pauseLive();
        }}
        getSavedState={() => lastSaved.current}
        isStorageCurrent={local.isActiveCurrent}
        onSave={(expected, next) => lastSaved.current === expected && persistMatch(next, undefined, false)}
        onClose={() => {
          if (protectedRosterVisit) {
            setShowConfig(false);
            return;
          }

          const stored = local.active;
          const saved = stored && resumeLocation(stored);
          const resumed = restoredLive?.editor;

          if (saved?.page === 'live' && saved.editor?.kind === 'roster'
            && resumed?.kind === 'roster') {
            if (JSON.stringify(saved.editor.draft) !== JSON.stringify(resumed.draft)) {
              notify(storageMessage);
              return;
            }
            // B08: consume only the owned roster draft, retaining the
            // saved analysis preference and any other rally editor.
            const next = latestGame.current;
            const selection = saved.selection?.editor ? saved.selection : rallySelection.current ?? saved.selection;
            if (next !== lastSaved.current || storageFailed || !local.isLifecycleCurrent()
              || !local.pauseActive(next, { page: 'live', selection })) {
              notify(storageMessage);
              return;
            }
          }

          setRestoredLive(prev => consumeRestoredEditor(latestGame.current, prev, 'roster'));
          setShowConfig(false);
        }} />}
    </div>
    {confirmModal}
  </>;
}
