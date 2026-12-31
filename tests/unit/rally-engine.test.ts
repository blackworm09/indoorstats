import { describe, expect, it } from 'vitest';
import { courtState } from '../../src/domain/lineup/court';
import {
  freshRally,
  isEligible,
  transitionRally,
  type RallyAction,
  type RallyContext,
} from '../../src/domain/rally/rallyEngine';
import type { OppCourt } from '../../src/domain/lineup/opponentCourt';
import type { MatchEvent, PendingRally } from '../../src/contracts/events';
import { makeGame } from '../fixtures/game';

const gameState = makeGame();
const court = courtState(gameState, 1);
const opponentCourt: OppCourt = {
  has: true,
  posSlot: [1, 2, 3, 4, 5, 0],
  nums: ['11', '12', '13', '14', '15', '16'],
  roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
  libero: { mode: 'one', rec: '17', def: '', replaces: [] },
  liberoNum: '17',
  liberoPos: 6,
  serving: 'own',
  rotation: 6,
};
const own = freshRally('own', 1, 'rally');
const receiving = freshRally('opponent', 1, 'rally');
const attack = { ...receiving, step: 'our_attack' } as const;
const theirAttack = { ...own, step: 'opp_attack' } as const;

function run(rally: PendingRally | null, action: RallyAction, changes: Partial<RallyContext> = {}) {
  const calls: string[] = [];
  const result = transitionRally(
    rally,
    action,
    {
      gameState,
      court,
      set: 1,
      selected: 'B',
      opponent: null,
      ...changes,
    },
    {
      eventId: () => {
        calls.push('id');
        return `e-${calls.length}`;
      },
      now: () => {
        calls.push('time');
        return 100 + calls.length;
      },
    },
  );
  return { result, calls };
}

function events(result: ReturnType<typeof run>['result']) {
  if (!result) throw new Error('Expected a rally transition');
  return result.kind === 'commit' ? result.events : result.pending.actions;
}

describe('R3a rally ratings and point attribution', () => {
  it.each([
    ['#', 'commit', null, 'own', 'plus'],
    ['=', 'commit', null, 'opponent', 'minus'],
    ['/', 'pending', 'our_attack', null, 'zero'],
    ['-', 'pending', 'opp_attack', null, 'zero'],
    ['!', 'pending', 'opp_attack', null, 'zero'],
    ['+', 'pending', 'opp_attack', null, 'zero'],
  ] as const)('records serve %s', (code, kind, step, point, grade) => {
    const { result } = run(own, { kind: 'serve', code });
    expect(result?.kind).toBe(kind);
    if (result?.kind === 'pending') expect(result.pending.step).toBe(step);
    expect(events(result)).toEqual([
      {
        kind: 'stat',
        skill: 'serve',
        code,
        point,
        grade,
        playerId: 'B',
        rallyId: 'rally',
        set: 1,
        id: 'e-1',
        timestamp: 102,
        pos: 2,
        rot: 1,
      },
    ]);
  });

  it.each([
    ['=', '#', 'own', null],
    ['/', '/', null, 'our_attack'],
    ['-', '+', null, 'opp_attack'],
    ['!', '!', null, 'opp_attack'],
    ['+', '-', null, 'opp_attack'],
    ['#', '-', null, 'opp_attack'],
  ] as const)('records opponent pass %s alongside the corresponding serve rating', (pass, code, point, step) => {
    const { result } = run(
      own,
      { kind: 'theirPass', code: pass },
      {
        opponent: { court: opponentCourt, selected: 1 },
      },
    );
    expect(result?.kind).toBe(point ? 'commit' : 'pending');
    if (result?.kind === 'pending') expect(result.pending.step).toBe(step);
    expect(events(result)).toMatchObject([
      {
        kind: 'stat',
        skill: 'serve',
        playerId: 'B',
        code,
        oppPass: pass,
        point,
        oppPassSlot: 1,
        oppPassNum: '12',
      },
    ]);
  });

  it.each([
    ['=', 'minus', null],
    ['/', 'minus', 'opp_attack'],
    ['-', 'zero', 'our_attack'],
    ['!', 'zero', 'our_attack'],
    ['+', 'plus', 'our_attack'],
    ['#', 'plus', 'our_attack'],
  ] as const)('records own pass %s', (code, grade, step) => {
    const { result, calls } = run(receiving, { kind: 'pass', code });
    expect(result?.kind).toBe(step ? 'pending' : 'commit');
    const pass = { kind: 'stat', skill: 'pass', playerId: 'B', code, grade, point: null };
    if (result?.kind === 'pending') {
      expect(result.pending.step).toBe(step);
      expect(events(result)).toMatchObject([pass]);
    } else {
      expect(events(result)).toMatchObject([
        pass,
        {
          kind: 'point',
          team: 'opponent',
          reason: 'opp_ace',
          id: 'e-3',
          timestamp: 104,
        },
      ]);
      expect(calls).toEqual(['id', 'time', 'id', 'time']);
    }
  });

  it.each([
    ['kill', 'own', null, 'plus'],
    ['err', 'opponent', null, 'minus'],
    ['blk', 'opponent', null, 'minus'],
    ['rec', null, 'our_attack', 'zero'],
    ['play', null, 'opp_attack', 'zero'],
  ] as const)('records the setter before own attack %s', (code, point, step, grade) => {
    const { result, calls } = run(attack, { kind: 'attack', code });
    expect(result?.kind).toBe(point ? 'commit' : 'pending');
    const written = events(result);
    expect(written).toMatchObject([
      {
        kind: 'stat',
        skill: 'set',
        playerId: 'A',
        pos: 1,
        rot: 1,
        id: 'e-1',
        timestamp: 102,
        code,
        grade,
        point: null,
      },
      { kind: 'stat', skill: 'attack', playerId: 'B', pos: 2, rot: 1, id: 'e-3', timestamp: 104, code, grade, point },
    ]);
    expect(written.map((event) => 'recycle' in event)).toEqual([code === 'rec', code === 'rec']);
    if (result?.kind === 'pending') {
      expect(result.pending).toMatchObject({ step, lastAt: 105 });
      expect(calls).toEqual(['id', 'time', 'id', 'time', 'time']);
    } else {
      expect(result?.snapshot).toBe(attack);
      expect(calls).toEqual(['id', 'time', 'id', 'time']);
    }
  });

  it('omits self-credit and credit for an ambiguous setter lineup', () => {
    const ambiguous = {
      ...gameState,
      players: gameState.players.map((player) => (player.id === 'C' ? { ...player, role: 'setter' as const } : player)),
    };
    for (const context of [{ selected: 'A' }, { gameState: ambiguous }]) {
      const { result } = run(attack, { kind: 'attack', code: 'kill' }, context);
      expect(events(result)).toMatchObject([{ kind: 'stat', skill: 'attack', point: 'own' }]);
    }
  });

  it.each([
    ['err', 'own', 'opp_attack_error', null],
    ['blk', 'own', 'opp_blocked', null],
    ['kill', 'opponent', 'opp_attack_point', null],
    ['rec', null, null, 'opp_attack'],
    ['play', null, null, 'our_attack'],
  ] as const)('records opponent attack %s with scouting on and off', (code, team, reason, step) => {
    for (const opponent of [null, { court: opponentCourt, selected: 1 }]) {
      const { result, calls } = run(theirAttack, { kind: 'oppAttack', code }, { opponent });
      expect(result?.kind).toBe(team ? 'commit' : 'pending');
      const expected: MatchEvent[] = opponent
        ? [
            {
              kind: 'oppAttack',
              code,
              slot: 1,
              num: '12',
              cat: 'PIPE',
              rot: 6,
              pass: null,
              id: 'e-1',
              timestamp: 102,
              rallyId: 'rally',
              set: 1,
            },
          ]
        : [];
      if (result?.kind === 'pending') {
        expect(result.pending.step).toBe(step);
        expect(calls).toEqual(opponent ? ['id', 'time', 'time'] : ['time']);
      }
      if (team && reason)
        expected.push({
          kind: 'point',
          team,
          reason,
          id: opponent ? 'e-3' : 'e-1',
          timestamp: opponent ? 104 : 102,
          rallyId: 'rally',
          set: 1,
        });
      expect(events(result)).toStrictEqual(expected);
    }
  });
});

describe('R3a rally compatibility characterization', () => {
  it('records an optional attacker and copies their pass only on the first attack after reception', () => {
    const context = { opponent: { court: opponentCourt, selected: null } };
    const { result: pass } = run(own, { kind: 'theirPass', code: '+' }, context);
    if (pass?.kind !== 'pending') throw new Error('Expected opponent attack to follow reception');
    const { result: recycle } = run(pass.pending, { kind: 'oppAttack', code: 'rec' }, context);
    if (recycle?.kind !== 'pending') throw new Error('Expected recycle to keep the rally pending');
    const { result: finish } = run(recycle.pending, { kind: 'oppAttack', code: 'kill' }, context);
    expect(events(finish).slice(1)).toMatchObject([
      { kind: 'oppAttack', slot: null, num: '', cat: null, pass: '+', code: 'rec' },
      { kind: 'oppAttack', slot: null, num: '', cat: null, pass: null, code: 'kill' },
      { kind: 'point', team: 'opponent', reason: 'opp_attack_point' },
    ]);
  });

  it('attributes the active libero without inventing an identity for an ambiguous number', () => {
    const duplicate = { ...opponentCourt, nums: ['17', ...opponentCourt.nums.slice(1)] };
    const action = { kind: 'theirPass', code: '+' } as const;
    const unique = run(own, action, { opponent: { court: opponentCourt, selected: 'libero' } });
    const ambiguous = run(own, action, { opponent: { court: duplicate, selected: 'libero' } });
    expect(events(unique.result)[0]).toMatchObject({ oppPass: '+', oppPassNum: '17' });
    expect(events(unique.result)[0]).not.toHaveProperty('oppPassSlot');
    expect(events(ambiguous.result)[0]).not.toHaveProperty('oppPassNum');
    expect(events(ambiguous.result)[0]).not.toHaveProperty('oppPassSlot');
  });

  it('leaves legacy inputs intact and preserves the action reference for either freeball', () => {
    const { trail: _, ...legacy } = attack;
    Object.freeze(legacy.actions);
    Object.freeze(legacy.history);
    Object.freeze(legacy);
    for (const [rally, step] of [
      [legacy, 'opp_attack'],
      [theirAttack, 'our_attack'],
    ] as const) {
      const { result, calls } = run(rally, { kind: 'freeball' });
      if (result?.kind !== 'pending') throw new Error('Expected a pending freeball');
      expect(result.pending).toMatchObject({
        step,
        lastAt: 101,
        history: [{ step: rally.step, actionCount: 0, trailCount: 0 }],
      });
      expect(result.pending.actions).toBe(rally.actions);
      expect(rally.history).toEqual([]);
      expect(calls).toEqual(['time']);
    }
    expect(legacy).not.toHaveProperty('trail');
  });

  it.each([
    [{ kind: 'theirFault' }, 'own', 'other'],
    [{ kind: 'theirServiceError' }, 'own', 'opp_serve_error'],
    [{ kind: 'ourFault' }, 'opponent', 'other'],
    [{ kind: 'unforcedError', playerId: 'B' }, 'opponent', 'own_error'],
    [{ kind: 'theirUnforcedError', num: '7' }, 'own', 'other'],
  ] as const)('commits %j with the original snapshot', (action, team, reason) => {
    const { result, calls } = run(attack, action);
    expect(result?.kind).toBe('commit');
    if (result?.kind === 'commit') expect(result.snapshot).toBe(attack);
    expect(events(result)).toStrictEqual([
      {
        kind: 'point',
        team,
        reason,
        rallyId: 'rally',
        set: 1,
        id: 'e-1',
        timestamp: 102,
        ...('playerId' in action ? { playerId: 'B' } : {}),
        ...('num' in action ? { oppNum: '7' } : {}),
      },
    ]);
    expect(calls).toEqual(['id', 'time']);
  });

  it('consumes no ID or time on missing rally, missing own selection or freeball during serve', () => {
    for (const action of [
      { kind: 'serve', code: '#' },
      { kind: 'theirPass', code: '=' },
      { kind: 'pass', code: '=' },
      { kind: 'attack', code: 'kill' },
      { kind: 'freeball' },
    ] as const) {
      expect(run(own, action, { selected: null })).toEqual({ result: null, calls: [] });
    }
    expect(run(null, { kind: 'theirFault' })).toEqual({ result: null, calls: [] });
  });

  it('retains the explicit fresh ID and selection eligibility for each court role', () => {
    expect(freshRally('opponent', 3, 'generated')).toStrictEqual({
      id: 'generated',
      set: 3,
      servingTeam: 'opponent',
      step: 'opp_serve',
      actions: [],
      trail: [],
      history: [],
    });
    const [setter, outside] = gameState.players;
    const libero = { ...outside, role: 'libero' as const };
    expect(isEligible('our_serve', libero, court)).toBe(false);
    expect(isEligible('opp_serve', libero, court)).toBe(true);
    expect(isEligible('our_attack', libero, court)).toBe(false);
    expect(isEligible('our_attack', setter, court)).toBe(false);
    expect(isEligible('our_attack', setter, { ...court, display: ['B', 'A'] })).toBe(true);
    expect(isEligible('our_attack', outside, court)).toBe(true);
    expect(isEligible('opp_attack', outside, court)).toBe(false);
  });
});
