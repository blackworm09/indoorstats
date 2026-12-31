import { useEffect, useRef, type RefObject } from 'react';
import { emptyOpponentDraft } from '../setup/opponentDraft';
import { computeAlerts } from '../analysis/alerts';
import { appendWithLiberoRest, type courtState } from '../../domain/lineup/court';
import {
  appendMatchEvent,
  applyOpponentEvent,
  applyTimeout,
  back,
  changeLibero,
  chooseFirstServe,
  commitRally as commitMatchRally,
  countTimeouts,
  correctScore,
  finishSet,
  observeOpponentRotation,
  reopenPoint,
  reopenSet,
  toggleOpponentDoubleSwitch,
  substitution,
  updatePending,
} from '../../domain/match/matchEngine';
import { fixOpponentLineup as fixOpponent, fixOwnLineup } from '../../domain/match/lineupFix';
import { uid } from '../../infrastructure/identity/eventId';
import { captureOpponentLineup, oppCourt } from '../../domain/lineup/opponentCourt';
import { currentSetHasPlay } from '../../domain/match/setup';
import { correctOpponentRoster, validOpponentLineup, validOpponentRoster } from '../../domain/roster/opponentRoster';
import { lineupIds, validLineup } from '../../domain/roster/roster';
import { getSetEndWinner, isMatchOver, scoreForSet } from '../../domain/match/scoring';
import {
  TIMEOUTS_PER_SET,
  type LiberoEvent,
  type MatchEvent,
  type PendingRally,
  type RotateEvent,
  type SubEvent,
  type TimeoutEvent,
} from '../../contracts/events';
import { type GameState } from '../../contracts/match';
import {
  type OppLineup,
  type OpponentRosterPlayer,
  type Player,
  type SetLineup,
  type TeamSide,
} from '../../contracts/lineup';
import type { useMatchController } from './useMatchController';
import type { useMatchLifecycle } from './useMatchLifecycle';
import type { MatchView, useMatchResume } from '../resume/useMatchResume';

// Events between rallies: Undo takes them off alone
const historyError = {
  'opponent-capture': 'Cannot safely undo across the opponent lineup capture.',
  'inactive-player': 'Reactivate the required player before restoring this court state.',
};

export function useLiveMatchActions(
  match: Pick<
    ReturnType<typeof useMatchController>,
    'gameState' | 'setGameState' | 'getLatestState' | 'undoLast' | 'rememberCorrection'
  >,
  lifecycle: Pick<ReturnType<typeof useMatchLifecycle>, 'persistMatch' | 'canChangeMatches'>,
  resume: Pick<
    ReturnType<typeof useMatchResume>,
    | 'setNum'
    | 'matchOver'
    | 'preparationStep'
    | 'showConfig'
    | 'setShowConfig'
    | 'setShowLineup'
    | 'setShowOppLineup'
    | 'setOpponentDraft'
    | 'clearRestoredLive'
    | 'consumeEditor'
    | 'openLiveAnalysis'
  >,
  {
    view,
    score,
    currentSetEvents,
    court,
    roster,
    needsLineup,
    needsOpponentLineup,
    setCompletionScope,
    latestSetCompletionScope,
    invalidateSetCompletionScope,
    setSetEndWinner,
    notify,
  }: {
    view: MatchView;
    score: ReturnType<typeof scoreForSet>;
    currentSetEvents: MatchEvent[];
    court: ReturnType<typeof courtState>;
    roster: Player[];
    needsLineup: boolean;
    needsOpponentLineup: boolean;
    setCompletionScope: object;
    latestSetCompletionScope: RefObject<object | null>;
    invalidateSetCompletionScope: () => void;
    setSetEndWinner: (winner: TeamSide | null) => void;
    notify: (message: string) => void;
  },
) {
  const { gameState, setGameState, getLatestState, undoLast } = match;
  const { persistMatch, canChangeMatches } = lifecycle;
  const {
    setNum,
    matchOver,
    preparationStep,
    showConfig,
    setShowConfig,
    setShowLineup,
    setShowOppLineup,
    setOpponentDraft,
    clearRestoredLive,
    consumeEditor,
    openLiveAnalysis,
  } = resume;

  // Alert log: record each alert when it shows up on the live screen (top 3), with set and score
  const shownAlerts = useRef<Set<string> | null>(null);
  useEffect(() => {
    // No logging once the match is over
    const now = matchOver || preparationStep ? [] : computeAlerts(gameState, court.rotation, court.display).slice(0, 3);
    const ids = new Set(now.map((a) => a.id));
    if (shownAlerts.current === null) {
      shownAlerts.current = ids;
      return;
    } // first render / reload: don't re-log
    const fresh = now.filter((a) => !shownAlerts.current!.has(a.id));
    shownAlerts.current = ids;
    if (!fresh.length) return;
    const sc = scoreForSet(gameState.events, setNum);
    setGameState((prev) => ({
      ...prev,
      alertLog: [
        ...(prev.alertLog ?? []),
        ...fresh.map((a) => ({
          id: a.id,
          set: setNum,
          time: Date.now(),
          own: sc.own,
          opponent: sc.opponent,
          text: a.text,
        })),
      ],
    }));
  }, [gameState, court.rotation, court.display, matchOver, preparationStep, setGameState, setNum]);

  // New set without a lineup: open the lineup screen (after the roster is closed)
  useEffect(() => {
    if (needsLineup && !showConfig && view === 'track') setShowLineup(true);
  }, [needsLineup, showConfig, view, setShowLineup]);

  const openOpponentLineup = () => {
    if (
      gameState.oppRoster?.length &&
      gameState.oppLineups?.[setNum] &&
      (currentSetEvents.length || gameState.pending?.set === setNum)
    ) {
      notify('Use substitutions to change the opponent lineup once play has started.');
      return;
    }
    clearRestoredLive();
    setOpponentDraft(emptyOpponentDraft());
    setShowOppLineup(true);
  };

  const saveLineup = (lineup: SetLineup, scoutOpp: boolean) => {
    if (currentSetHasPlay(getLatestState()) || getLatestState() !== gameState) return;
    if (
      needsOpponentLineup &&
      (view !== 'track' || getLatestState() !== gameState || latestSetCompletionScope.current !== setCompletionScope)
    )
      return;
    if (!validLineup(lineup, roster)) return;
    if (
      !persistMatch({
        ...gameState,
        lineups: { ...gameState.lineups, [setNum]: lineup },
        templateLineup: lineup,
        pending: null,
      })
    )
      return;
    consumeEditor('own');
    setShowLineup(false);
    if (scoutOpp) openOpponentLineup();
  };
  const saveOppLineup = (lu: OppLineup, opponentRoster = gameState.oppRoster) => {
    if (
      needsOpponentLineup &&
      (needsLineup ||
        view !== 'track' ||
        getLatestState() !== gameState ||
        latestSetCompletionScope.current !== setCompletionScope)
    )
      return;
    if (opponentRoster && (!validOpponentRoster(opponentRoster) || !validOpponentLineup(lu, opponentRoster))) return;
    if (
      persistMatch({
        ...gameState,
        oppRoster: opponentRoster,
        oppScout: true,
        oppLineups: {
          ...(gameState.oppLineups ?? {}),
          [setNum]: captureOpponentLineup(gameState, setNum, lu, Date.now()),
        },
      })
    ) {
      consumeEditor('opponent', 'opponent-setup');
      setShowOppLineup(false);
    }
  };
  const saveOpponentRoster = (next: OpponentRosterPlayer[]): boolean => {
    const state = matchOver ? null : correctOpponentRoster(gameState, next, oppCourt(gameState, setNum));
    return !!state && persistMatch(state);
  };
  const applyFix = (state: GameState | null) => {
    if (state && !matchOver) persistMatch(state);
  };
  const fixLineup = (a: string, b: string) =>
    applyFix(fixOwnLineup(gameState, setNum, a, b, { id: uid('e'), timestamp: Date.now() }));
  const fixOpponentLineup = (a: number | string, b: number | string) =>
    applyFix(fixOpponent(gameState, setNum, a, b, { id: uid('e'), timestamp: Date.now() }));
  const handleLibero = (next: Pick<LiberoEvent, 'liberoId' | 'libero2Id' | 'replaces'>) => {
    const state = changeLibero(gameState, setNum, roster, court, next, { id: uid('e'), timestamp: Date.now() });
    if (state) setGameState(state);
  };
  const handleOppEvent = (event: MatchEvent) => setGameState((prev) => applyOpponentEvent(prev, event));

  const observeOpponent = (rotation: number | null) => {
    const event = { id: uid('e'), timestamp: Date.now() };
    setGameState((prev) => observeOpponentRotation(prev, setNum, rotation, event));
  };
  const toggleDoubleSwitch = () => {
    const event = { id: uid('e'), timestamp: Date.now() };
    setGameState((prev) => toggleOpponentDoubleSwitch(prev, setNum, event));
  };

  const timeoutsUsed = (team: TeamSide) => countTimeouts(currentSetEvents, setNum, team);
  const callTimeout = (team: TeamSide) => {
    if (view !== 'track' || matchOver || timeoutsUsed(team) >= TIMEOUTS_PER_SET) return;
    const event: TimeoutEvent = { kind: 'timeout', id: uid('e'), set: setNum, team, timestamp: Date.now() };
    setGameState((prev) => applyTimeout(prev, event));
    openLiveAnalysis();
  };

  const rotateCourt = (delta: number) => {
    const event: RotateEvent = { kind: 'rotate', id: uid('e'), set: setNum, delta, timestamp: Date.now() };
    setGameState((prev) => appendMatchEvent(prev, event));
  };

  // Set end detection
  useEffect(() => {
    setSetEndWinner(getSetEndWinner(score, setNum, matchOver));
  }, [score, setNum, matchOver, setSetEndWinner]);

  const handleSub = (inId: string, outId: string) => {
    const sub = substitution(gameState, setNum, roster, court, inId, outId);
    if (!sub) return;
    const event: SubEvent = {
      kind: 'sub',
      id: uid('e'),
      set: setNum,
      inId,
      outId,
      counts: sub.counts,
      timestamp: Date.now(),
    };
    setGameState((prev) => (sub.counts ? appendWithLiberoRest(prev, event) : appendMatchEvent(prev, event)));
  };

  const handleBack = () => {
    const next = back(gameState, roster);
    if (typeof next === 'string') {
      notify(historyError[next]);
      return;
    }
    if (next !== gameState) setGameState(next);
  };

  const handleUndo = () => {
    const failure = undoLast();
    if (failure) notify(historyError[failure]);
  };

  const commitRally = (events: MatchEvent[], snapshot?: PendingRally) => {
    const rallyId = events.find((e) => e.rallyId)?.rallyId;
    setGameState((prev) => commitMatchRally(prev, events, rallyId, snapshot));
  };

  const adjustScore = (team: TeamSide, delta: 1 | -1) => {
    if (view !== 'track' || preparationStep || needsLineup || needsOpponentLineup || matchOver) return;
    const event = { id: uid('e'), timestamp: Date.now() };
    setGameState((prev) => correctScore(prev, team, delta, event));
  };

  const setPending = (pending: PendingRally | null) => setGameState((prev) => updatePending(prev, pending));

  const closeSet = (winner: TeamSide) => {
    if (needsOpponentLineup) return;
    if (view !== 'track' || latestSetCompletionScope.current !== setCompletionScope || getLatestState() !== gameState)
      return;

    // The guards bind the displayed score and the set transition to the same committed snapshot.
    const next = finishSet(
      gameState,
      winner,
      {
        matchId: gameState.matchId ?? null,
        set: setNum,
      },
      score,
    );

    if (next === gameState || !canChangeMatches()) return;

    // Persist first so another click on the old dialog cannot complete the next set.
    if (!persistMatch(next)) return;

    invalidateSetCompletionScope();
    clearRestoredLive();
    setSetEndWinner(null);
    setShowLineup(false);
    setShowOppLineup(false);
    openLiveAnalysis(setNum, isMatchOver(next.sets));
  };

  const correctLastPoint = (fromBreak: boolean) => {
    if (getLatestState() !== gameState || !canChangeMatches()) return false;
    const before = fromBreak ? reopenSet(gameState) : gameState;
    if (typeof before === 'string') {
      notify(historyError[before]);
      return false;
    }
    if (fromBreak && before === gameState) return false;
    const next = reopenPoint(before, roster);
    if (typeof next === 'string') {
      notify(historyError[next]);
      return false;
    }
    if (next === before) {
      notify('This point cannot be reopened safely.');
      return false;
    }
    if (!persistMatch(next)) return false;
    match.rememberCorrection(next, before);
    invalidateSetCompletionScope();
    setSetEndWinner(null);
    clearRestoredLive();
    return true;
  };

  const openOwnLineup = () => {
    const lineup = gameState.lineups[setNum];
    if (lineup && lineupIds(lineup).some((id) => id && !roster.some((p) => p.id === id))) {
      notify('Reactivate the required player before editing this lineup.');
      return;
    }
    clearRestoredLive();
    setShowLineup(true);
  };
  const firstServe = (team: TeamSide) => setGameState((prev) => chooseFirstServe(prev, setNum, team));
  const openRoster = () => {
    clearRestoredLive();
    setShowConfig(true);
  };
  const resetShownAlerts = () => {
    shownAlerts.current = null;
  };

  return {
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
    reopenPoint: () => correctLastPoint(false),
    openOpponentLineup,
    openOwnLineup,
    openRoster,
    reopenLastSet: () => correctLastPoint(true),
    resetShownAlerts,
    rotateCourt,
    saveLineup,
    saveOppLineup,
    setPending,
    timeoutsUsed,
  };
}
