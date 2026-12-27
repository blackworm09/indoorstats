import { useEffect, useRef, type RefObject } from 'react';
import { emptyOpponentDraft } from './opponentDraft';
import { computeAlerts } from './alerts';
import { appendWithLiberoRest, type courtState } from './court';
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
  reopenSet,
  toggleOpponentDoubleSwitch,
  substitution,
  updatePending,
} from './domain/match/matchEngine';
import { fixOpponentLineup as fixOpponent, fixOwnLineup } from './domain/match/lineupFix';
import { t } from './i18n';
import { uid } from './eventId';
import { captureOpponentLineup, oppCourt } from './opp';
import { currentSetHasPlay } from './matchPreparation';
import { correctOpponentRoster, validOpponentLineup, validOpponentRoster } from './opponentRoster';
import { lineupIds, validLineup } from './roster';
import { getSetEndWinner, isMatchOver, scoreForSet } from './scoring';
import {
  TIMEOUTS_PER_SET,
  type GameState,
  type LiberoEvent,
  type MatchEvent,
  type OppLineup,
  type OpponentRosterPlayer,
  type PendingRally,
  type Player,
  type RotateEvent,
  type SetLineup,
  type SubEvent,
  type TeamSide,
  type TimeoutEvent,
} from './types';
import type { useMatchController } from './useMatchController';
import type { MatchConfirmation, useMatchLifecycle } from './useMatchLifecycle';
import type { MatchView, useMatchResume } from './useMatchResume';

// Events between rallies: Undo takes them off alone
const historyError = {
  'opponent-capture': 'Cannot safely undo across the opponent lineup capture.',
  'inactive-player': 'Reactivate the required player before restoring this court state.',
};

export function useLiveMatchActions(
  match: Pick<ReturnType<typeof useMatchController>, 'gameState' | 'setGameState' | 'getLatestState' | 'undoLast'>,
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
    setLimit,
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
    setConfirmState,
    notify,
  }: {
    view: MatchView;
    setLimit: number;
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
    setConfirmState: (confirmation: MatchConfirmation) => void;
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

  const closeSet = (winner: TeamSide, manual = false) => {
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
      manual,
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

  const reopenLastSet = () => {
    const next = reopenSet(gameState);
    if (typeof next === 'string') {
      notify(historyError[next]);
      return false;
    }
    if (next === gameState) return false;
    clearRestoredLive();
    setGameState(next);
    return true;
  };

  const manualEndSet = () => {
    if (needsOpponentLineup) return;
    if (score.own === score.opponent) {
      setConfirmState({
        message: t('Score is tied {a}:{b}. Add the last point first.', { a: score.own, b: score.opponent }),
        confirmLabel: 'OK',
        onConfirm: () => {},
      });
      return;
    }
    const winner: TeamSide = score.own > score.opponent ? 'own' : 'opponent';
    setConfirmState({
      message: t('End set {n} at {a}:{b}? Sets go to {l}, win by 2.', {
        n: setNum,
        a: score.own,
        b: score.opponent,
        l: setLimit,
      }),
      confirmLabel: t('End set'),
      onConfirm: () => closeSet(winner, true),
    });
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
  };
}
