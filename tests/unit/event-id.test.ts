import { describe, expect, it, vi } from 'vitest';
import { courtState } from '../../src/domain/lineup/court';
import { transitionRally } from '../../src/domain/rally/rallyEngine';
import { uid } from '../../src/infrastructure/identity/eventId';
import { newRally } from '../../src/features/live/RallyView';
import { makeGame } from '../fixtures/game';

function withSources<T>(times: number[], randoms: number[], run: () => T) {
  const calls: string[] = [];
  const time = vi.spyOn(Date, 'now').mockImplementation(() => {
    calls.push('time');
    const value = times.shift();
    if (value === undefined) throw new Error('Unexpected clock read');
    return value;
  });
  const random = vi.spyOn(Math, 'random').mockImplementation(() => {
    calls.push('random');
    const value = randoms.shift();
    if (value === undefined) throw new Error('Unexpected random read');
    return value;
  });
  try {
    return { value: run(), calls };
  } finally {
    random.mockRestore();
    time.mockRestore();
  }
}

describe('C6c event and rally ID compatibility', () => {
  it('T01 preserves base36 IDs with e and r prefixes and five random digits', () => {
    const { value, calls } = withSources([36, 1296], [0.1, 0.2], () => [uid('e'), uid('r')]);
    expect(value).toStrictEqual(['e-10-3llll', 'r-100-77777']);
    expect(calls).toStrictEqual(['time', 'random', 'time', 'random']);
  });

  it('T02 reads the clock then random for every invocation', () => {
    const { value, calls } = withSources([35, 36, 37], [0.25, 0.75, 0.125], () => [uid('e'), uid('e'), uid('e')]);
    expect(value).toStrictEqual(['e-z-9', 'e-10-r', 'e-11-4i']);
    expect(calls).toStrictEqual(['time', 'random', 'time', 'random', 'time', 'random']);
  });

  it('T03 retains empty and short suffixes without padding at time zero', () => {
    const { value, calls } = withSources([0, 0], [0, 0.5], () => [uid('e'), uid('r')]);
    expect(value).toStrictEqual(['e-0-', 'r-0-i']);
    expect(calls).toStrictEqual(['time', 'random', 'time', 'random']);
  });

  it('T04 preserves arbitrary prefixes without normalization', () => {
    const { value, calls } = withSources([1, 1], [0.5, 0.5], () => [uid(''), uid('A-b c')]);
    expect(value).toStrictEqual(['-1-i', 'A-b c-1-i']);
    expect(calls).toStrictEqual(['time', 'random', 'time', 'random']);
  });

  it('T05 preserves the complete fresh rally wrapper snapshot', () => {
    const { value, calls } = withSources([72, 73], [0.5, 0.25], () => [newRally('opponent', 3), newRally('own', 2)]);
    expect(value).toStrictEqual([
      { id: 'r-20-i', set: 3, servingTeam: 'opponent', step: 'opp_serve', actions: [], trail: [], history: [] },
      { id: 'r-21-9', set: 2, servingTeam: 'own', step: 'our_serve', actions: [], trail: [], history: [] },
    ]);
    expect(calls).toStrictEqual(['time', 'random', 'time', 'random']);
  });

  it('T06 keeps event IDs, separate timestamps, ordering and no-op consumption', () => {
    const gameState = makeGame();
    const court = courtState(gameState, 1);
    const rally = {
      id: 'rally',
      set: 1,
      servingTeam: 'opponent',
      step: 'opp_serve',
      actions: [],
      trail: [],
      history: [],
    } as const;
    const pending = { ...rally, actions: [], trail: [], history: [] };
    const context = { gameState, court, set: 1, selected: 'B', opponent: null };
    const { value, calls } = withSources([36, 1001, 37, 1002], [0.25, 0.75], () => {
      const values = { eventId: () => uid('e'), now: Date.now };
      return {
        result: transitionRally(pending, { kind: 'pass', code: '=' }, context, values),
        noRally: transitionRally(null, { kind: 'theirFault' }, context, values),
        noSelection: transitionRally(pending, { kind: 'pass', code: '=' }, { ...context, selected: null }, values),
        noFreeball: transitionRally(pending, { kind: 'freeball' }, context, values),
      };
    });
    expect(value.result).toStrictEqual({
      kind: 'commit',
      snapshot: pending,
      message: { kind: 'pass', code: '=', playerId: 'B' },
      events: [
        {
          kind: 'stat',
          id: 'e-10-9',
          rallyId: 'rally',
          set: 1,
          playerId: 'B',
          skill: 'pass',
          code: '=',
          grade: 'minus',
          point: null,
          timestamp: 1001,
          pos: 2,
          rot: 1,
        },
        { kind: 'point', id: 'e-11-r', rallyId: 'rally', set: 1, team: 'opponent', reason: 'opp_ace', timestamp: 1002 },
      ],
    });
    if (value.result?.kind !== 'commit') throw new Error('Expected commit');
    expect(value.result.snapshot).toBe(pending);
    expect([value.noRally, value.noSelection, value.noFreeball]).toStrictEqual([null, null, null]);
    expect(calls).toStrictEqual(['time', 'random', 'time', 'time', 'random', 'time']);
  });
});
