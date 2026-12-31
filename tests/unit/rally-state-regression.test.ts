import { afterEach, describe, expect, it, vi } from 'vitest';
import { courtState, pointLog } from '../../src/domain/lineup/court';
import { commitRally, back, redoCandidate, undo, updatePending } from '../../src/domain/match/matchEngine';
import { freshRally, transitionRally } from '../../src/domain/rally/rallyEngine';
import { calculateStats, rotationTable } from '../../src/domain/analysis/matchStats';
import { oppCourt } from '../../src/domain/lineup/opponentCourt';
import { pointDistribution } from '../../src/domain/analysis/pointDistribution';
import { scoreForSet } from '../../src/domain/match/scoring';
import { openLocalData } from '../../src/infrastructure/persistence/storage';
import { makeGame, point } from '../fixtures/game';

afterEach(() => vi.unstubAllGlobals());

// QAT-02 T01-T04/T06, DM-BR01-04, IDS-104 R3 / IDS-119:
// The first attack after positive reception receives the setter credit.
function completedRecycleRally() {
  const initial = { ...makeGame(), matchId: 'synthetic-match', teamId: 'synthetic-team' };
  const context = { gameState: initial, set: 1, court: courtState(initial, 1), selected: 'B', opponent: null };
  let number = 0;
  const values = { eventId: () => `event-${++number}`, now: () => 1000 + number };
  const reception = transitionRally(
    freshRally('opponent', 1, 'rally-one'),
    { kind: 'pass', code: '#' },
    context,
    values,
  );
  if (reception?.kind !== 'pending') throw new Error('Expected reception to leave a pending rally');
  const recycle = transitionRally(
    reception.pending,
    { kind: 'attack', code: 'rec' },
    { ...context, selected: 'C' },
    values,
  );
  if (recycle?.kind !== 'pending') throw new Error('Expected recycle to keep the rally pending');
  const draft = updatePending(initial, recycle.pending);
  const finish = transitionRally(
    recycle.pending,
    { kind: 'attack', code: 'kill' },
    { ...context, selected: 'C' },
    values,
  );
  if (finish?.kind !== 'commit') throw new Error('Expected a terminal attack');
  const completed = commitRally(draft, finish.events, 'rally-one', finish.snapshot);
  return { initial, draft, recycle: recycle.pending, completed };
}

describe('rally and saved match consistency', () => {
  it('commits a recycled attack and later kill as exactly one point', () => {
    const { initial, draft, completed } = completedRecycleRally();
    expect(scoreForSet(draft.events, 1)).toEqual({ own: 0, opponent: 0 });
    expect(scoreForSet(completed.events, 1)).toEqual({ own: 1, opponent: 0 });
    expect(pointDistribution(completed, 1)).toMatchObject({
      totals: { own: 1, opponent: 0 },
      conflicts: 0,
      scoreMatches: true,
    });
    expect(courtState(completed, 1)).toMatchObject({
      serving: 'own',
      rotation: 6,
      positions: ['B', 'C', 'D', 'E', 'F', 'A'],
    });
    const team = calculateStats(completed, 1).team;
    expect(team.attack).toMatchObject({ total: 2, plus: 1, zero: 1, minus: 0, value: 0.5, recycle: 1 });
    expect(team.set).toMatchObject({ total: 1, plus: 0, zero: 1, value: 0 });
    expect(team.pass).toMatchObject({ total: 1, plus: 1 });
    expect(new Set(completed.events.map((e) => e.id)).size).toBe(5);
    expect(completed.pending).toBeNull();

    expect(initial.events).toEqual([]);
  });

  it('restores a committed rally through storage, Back, Undo and Redo', () => {
    const { initial, recycle, completed } = completedRecycleRally();
    const memory = new Map([['indoorstats_match', JSON.stringify(initial)]]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
    });
    expect(openLocalData().saveActive(completed)).toBe(true);
    const reloaded = openLocalData().active!;
    expect(reloaded).toEqual(completed);
    const reopened = back(reloaded, reloaded.players);
    if (typeof reopened === 'string') throw new Error(reopened);
    expect(reopened.pending).toEqual(recycle);
    expect(reopened.events).toEqual([]);
    expect(courtState(reopened, 1)).toMatchObject({ serving: 'opponent', rotation: 1 });
    const removed = undo(reloaded);
    if (typeof removed === 'string') throw new Error(removed);
    expect(removed.events).toEqual([]);
    expect(scoreForSet(removed.events, 1)).toEqual({ own: 0, opponent: 0 });
    expect(calculateStats(removed, 1).team.attack).toMatchObject({ total: 0, value: null });
    expect(redoCandidate([reloaded])).toBe(reloaded);
    expect(openLocalData().saveActive(removed)).toBe(true);
    expect(openLocalData().active?.events).toEqual([]);
    expect(openLocalData().saveActive(reloaded)).toBe(true);
    expect(openLocalData().active).toEqual(completed);
    expect(initial.events).toEqual([]);
  });

  it('completes exactly six side-outs for each team without changing either starting lineup', () => {
    const events = Array.from({ length: 6 }, (_, index) => [
      point(`own-${index}`, 'own'),
      point(`opponent-${index}`, 'opponent'),
    ]).flat();
    const state = makeGame(events);
    state.oppScout = true;
    state.oppLineups = {
      1: {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        libero: { mode: 'none', rec: '', def: '', replaces: [] },
      },
    };
    const before = JSON.stringify(state);
    expect(scoreForSet(events, 1)).toEqual({ own: 6, opponent: 6 });
    expect(courtState(state, 1)).toMatchObject({
      positions: ['A', 'B', 'C', 'D', 'E', 'F'],
      serving: 'opponent',
      rotation: 1,
    });
    expect(oppCourt(state, 1)).toMatchObject({ posSlot: [0, 1, 2, 3, 4, 5], serving: 'opponent', rotation: 1 });
    expect(pointLog(state).map((p) => p.rotation)).toEqual([1, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1]);
    expect(rotationTable(state, 1)).toEqual(
      [1, 2, 3, 4, 5, 6].map((rotation) => ({ rotation, won: 1, lost: 1, soWon: 1, soTotal: 1, bpWon: 0, bpTotal: 1 })),
    );
    expect(JSON.stringify(state)).toBe(before);
  });
});
