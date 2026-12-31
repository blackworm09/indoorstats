import { createElement, type SetStateAction } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useLiveMatchActions } from '../../src/application/match/useLiveMatchActions';
import { courtState } from '../../src/domain/lineup/court';
import { scoreForSet } from '../../src/domain/match/scoring';
import type { GameState } from '../../src/contracts/match';
import type { PendingRally } from '../../src/contracts/events';
import { makeGame, point } from '../fixtures/game';

function renderActions(state: GameState) {
  const scope = {};
  const latestSetCompletionScope = { current: scope as object | null };
  const setGameState = vi.fn<(next: SetStateAction<GameState>) => void>();
  const persistMatch = vi.fn<(next: GameState) => boolean>().mockReturnValue(true);
  const openLiveAnalysis = vi.fn();
  const setSetEndWinner = vi.fn();
  const clearRestoredLive = vi.fn();
  const notify = vi.fn();
  const rememberCorrection = vi.fn();
  const capture = vi.fn<(actions: ReturnType<typeof useLiveMatchActions>) => void>();

  function Harness() {
    const actions = useLiveMatchActions(
      {
        gameState: state,
        setGameState,
        getLatestState: () => state,
        undoLast: () => undefined,
        rememberCorrection,
      },
      { persistMatch, canChangeMatches: () => true },
      {
        setNum: 1,
        matchOver: false,
        preparationStep: null,
        showConfig: false,
        setShowConfig: vi.fn(),
        setShowLineup: vi.fn(),
        setShowOppLineup: vi.fn(),
        setOpponentDraft: vi.fn(),
        clearRestoredLive,
        consumeEditor: vi.fn(),
        openLiveAnalysis,
      },
      {
        view: 'track',
        score: scoreForSet(state.events, 1),
        currentSetEvents: state.events,
        court: courtState(state, 1),
        roster: state.players,
        needsLineup: false,
        needsOpponentLineup: false,
        setCompletionScope: scope,
        latestSetCompletionScope,
        invalidateSetCompletionScope: () => {
          latestSetCompletionScope.current = null;
        },
        setSetEndWinner,
        notify,
      },
    );
    capture(actions);
    return null;
  }

  renderToStaticMarkup(createElement(Harness));
  return {
    actions: capture.mock.calls[0][0],
    rememberCorrection,
    setGameState,
    persistMatch,
    openLiveAnalysis,
    setSetEndWinner,
    clearRestoredLive,
    latestSetCompletionScope,
    notify,
  };
}

describe('live match action callbacks', () => {
  it('IDS-165 only exposes redo after the correction was safely stored', () => {
    const state = makeGame(Array.from({ length: 25 }, (_, i) => point(String(i), 'own')));
    const { actions, rememberCorrection, persistMatch, setSetEndWinner } = renderActions(state);
    persistMatch.mockReturnValueOnce(false);
    expect(actions.reopenPoint()).toBe(false);
    expect(rememberCorrection).not.toHaveBeenCalled();
    expect(setSetEndWinner).not.toHaveBeenCalled();
    expect(actions.reopenPoint()).toBe(true);
    expect(rememberCorrection).toHaveBeenCalledWith(persistMatch.mock.calls[1][0], state);
    expect(persistMatch.mock.calls[1][0].events).toEqual(state.events.slice(0, 24));
    expect(setSetEndWinner).toHaveBeenCalledWith(null);
  });
  it('passes the rally snapshot to the commit without a notification message', () => {
    const snapshot: PendingRally = {
      id: 'rally',
      set: 1,
      step: 'our_attack',
      servingTeam: 'own',
      actions: [],
      history: [],
    };
    const state = { ...makeGame(), pending: snapshot };
    const event = { ...point('new-point', 'own'), rallyId: snapshot.id };
    const { actions, setGameState, notify } = renderActions(state);
    actions.commitRally([event], snapshot);
    const update = setGameState.mock.calls[0][0];
    expect(typeof update).toBe('function');
    if (typeof update !== 'function') throw new Error('Expected state transition');
    expect(update(state)).toMatchObject({
      events: [event],
      pending: null,
      lastRally: { set: 1, rallyId: 'rally', pending: snapshot },
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps score corrections on the active set and discards the unfinished rally', () => {
    const pending: PendingRally = {
      id: 'draft',
      set: 1,
      step: 'our_attack',
      servingTeam: 'own',
      actions: [],
      history: [],
    };
    const state = { ...makeGame([point('first-point', 'own')]), pending };
    const { actions, setGameState } = renderActions(state);
    actions.adjustScore('own', -1);
    const update = setGameState.mock.calls[0][0];
    if (typeof update !== 'function') throw new Error('Expected state transition');
    const corrected = update(state);
    expect(scoreForSet(corrected.events, 1)).toEqual({ own: 0, opponent: 0 });
    expect(corrected.events.at(-1)).toMatchObject({ kind: 'scoreCorrection', set: 1, team: 'own' });
    expect(corrected.pending).toBeNull();
    expect(corrected.lastRally).toBeNull();
  });

  it('persists a completed set before closing its dialog and rejects a repeated click', () => {
    const state = makeGame([
      ...Array.from({ length: 25 }, (_, i) => point(`own-${i}`, 'own')),
      ...Array.from({ length: 23 }, (_, i) => point(`opponent-${i}`, 'opponent')),
    ]);
    const { actions, persistMatch, openLiveAnalysis, setSetEndWinner, clearRestoredLive, latestSetCompletionScope } =
      renderActions(state);
    persistMatch.mockReturnValueOnce(false);
    actions.closeSet('own');
    expect(openLiveAnalysis).not.toHaveBeenCalled();
    expect(latestSetCompletionScope.current).not.toBeNull();
    actions.closeSet('own');
    expect(persistMatch.mock.calls[1][0]).toMatchObject({
      sets: { own: 1, opponent: 0 },
      setHistory: [{ own: 25, opponent: 23 }],
    });
    expect(latestSetCompletionScope.current).toBeNull();
    expect(clearRestoredLive).toHaveBeenCalledOnce();
    expect(setSetEndWinner).toHaveBeenCalledWith(null);
    expect(openLiveAnalysis).toHaveBeenCalledExactlyOnceWith(1, false);
    actions.closeSet('own');
    expect(persistMatch).toHaveBeenCalledTimes(2);
  });
});
