import { describe, expect, it } from 'vitest';
import { courtState } from '../../src/domain/lineup/court';
import { fixOpponentLineup, fixOwnLineup } from '../../src/domain/match/lineupFix';
import { historyLog } from '../../src/application/analysis/analysis';
import { oppCourt } from '../../src/domain/lineup/opponentCourt';
import { legalOpponentSubs } from '../../src/domain/roster/opponentRoster';
import { legalSubsIn, returnFor, subsUsed } from '../../src/domain/lineup/substitutions';
import type { GameState } from '../../src/contracts/match';
import type { MatchEvent, OppAttackEvent, StatEvent } from '../../src/contracts/events';
import { makeGame, point } from '../fixtures/game';

const now = { id: 'fix', timestamp: 5000 };
// Synthetic set: A (setter) P1, B P2, C P3, D P4, E P5, F P6. We serve first. G and H on the bench, libero L for E, M free.
const stat = (
  id: string,
  playerId: string,
  skill: StatEvent['skill'],
  pos: number,
  rot: number,
  set = 1,
): StatEvent => ({
  kind: 'stat',
  id,
  set,
  rallyId: `r${id}`,
  playerId,
  skill,
  code: '+',
  grade: 'plus',
  point: null,
  pos,
  rot,
  timestamp: 1000,
});

function game(events: MatchEvent[]): GameState {
  const g = makeGame(events);
  g.players.push(
    { id: 'G', name: 'G', number: '7', role: 'outside' },
    { id: 'H', name: 'H', number: '8', role: 'outside' },
    { id: 'L', name: 'L', number: '9', role: 'libero' },
    { id: 'M', name: 'M', number: '10', role: 'libero' },
  );
  g.lineups[1] = { ...g.lineups[1], firstServe: 'own', liberoId: 'L', liberoReplaces: ['E'] };
  g.lineups[2] = { ...g.lineups[1] };
  return g;
}
const who = (g: GameState) =>
  g.events.flatMap((e) => (e.kind === 'stat' ? [`${e.id}:${e.playerId}@${e.pos}/R${e.rot}`] : []));

// Serve by A, we lose it, they serve: B passes at P2, we win and rotate, so B serves from P1.
const rallies = () => [
  stat('1', 'A', 'serve', 1, 1),
  point('p1', 'opponent'),
  stat('2', 'B', 'pass', 2, 1),
  point('p2', 'own'),
  stat('3', 'B', 'serve', 1, 6),
];

describe('fix a wrong lineup after play has started', () => {
  it('gives the place and all actions of this set to the player who was really there', () => {
    const g = game([...rallies(), stat('9', 'B', 'pass', 2, 1, 2)]);
    const next = fixOwnLineup(g, 1, 'B', 'G', now)!;
    expect(next.lineups[1].positions).toEqual(['A', 'G', 'C', 'D', 'E', 'F']);
    expect(who(next)).toEqual(['1:A@1/R1', '2:G@2/R1', '3:G@1/R6', '9:B@2/R1']); // set 2 is untouched
    expect(next.lineups[2]).toEqual(g.lineups[2]);
    expect(subsUsed(next.events, 1)).toBe(0);
  });

  it('swaps two places: passes stay with the player, serves go to who really served', () => {
    const next = fixOwnLineup(game(rallies()), 1, 'B', 'C', now)!;
    expect(next.lineups[1].positions).toEqual(['A', 'C', 'B', 'D', 'E', 'F']);
    expect(who(next)).toEqual(['1:A@1/R1', '2:B@3/R1', '3:C@1/R6']);
    expect(fixOwnLineup(next, 1, 'B', 'C', now)).toEqual(game(rallies())); // the same fix again takes it back
  });

  it('recalculates the rotation when the setter was in the wrong spot', () => {
    const next = fixOwnLineup(game(rallies()), 1, 'A', 'B', now)!;
    expect(who(next)).toEqual(['1:B@1/R2', '2:B@1/R2', '3:A@1/R1']);
  });

  it('swaps the places of players who came in by a sub, and keeps the sub', () => {
    const g = game([
      ...rallies(),
      { kind: 'sub', id: 's', set: 1, inId: 'G', outId: 'D', counts: true, timestamp: 2000 },
    ]);
    const next = fixOwnLineup(g, 1, 'G', 'F', now)!;
    expect(next.lineups[1].positions).toEqual(['A', 'B', 'C', 'F', 'E', 'D']);
    expect(courtState(next, 1).positions).toEqual(['B', 'C', 'F', 'E', 'G', 'A']);
    expect(subsUsed(next.events, 1)).toBe(1);
    expect(fixOwnLineup(g, 1, 'G', 'H', now)!.events.at(-1)).toMatchObject({ inId: 'H', outId: 'D' });
  });

  it('takes back a sub that never happened, with everything recorded since', () => {
    const g = game([
      ...rallies(),
      { kind: 'sub', id: 's', set: 1, inId: 'G', outId: 'D', counts: true, timestamp: 2000 },
      stat('5', 'G', 'attack', 3, 6),
    ]);
    const next = fixOwnLineup(g, 1, 'G', 'D', now)!;
    expect(next.events.some((e) => e.kind === 'sub')).toBe(false);
    expect(who(next).at(-1)).toBe('5:D@3/R6');
    expect(subsUsed(next.events, 1)).toBe(0);
  });

  it('allows a player who was on court elsewhere, from now on and without counting', () => {
    const g = game([
      ...rallies(),
      { kind: 'sub', id: 's', set: 1, inId: 'G', outId: 'D', counts: true, timestamp: 2000 },
    ]);
    const next = fixOwnLineup(g, 1, 'F', 'D', now)!;
    expect(courtState(next, 1).positions).toEqual(['B', 'C', 'G', 'E', 'D', 'A']);
    expect(who(next)).toEqual(who(g));
    expect(subsUsed(next.events, 1)).toBe(1);
    expect(fixOwnLineup(next, 1, 'D', 'F', now)).not.toBeNull();
  });

  it('still knows who has to come back after a fix', () => {
    const g = game([
      ...rallies(),
      { kind: 'sub', id: 's', set: 1, inId: 'G', outId: 'D', counts: true, timestamp: 2000 },
    ]);
    expect(returnFor(g, 1, 'G')).toBe('D');
    expect(legalSubsIn(g, 1, 'G', courtState(g, 1).positions)).toEqual(['D']);
    const next = fixOwnLineup(g, 1, 'G', 'H', now)!;
    expect(returnFor(next, 1, 'H')).toBe('D');
    expect(returnFor(next, 1, 'A')).toBeNull();
  });

  it('fixes the libero, but never mixes libero and court players or changes a running rally', () => {
    const g = game([...rallies(), stat('4', 'L', 'pass', 4, 6)]);
    const next = fixOwnLineup(g, 1, 'L', 'M', now)!;
    expect(next.lineups[1].liberoId).toBe('M');
    expect(who(next).at(-1)).toMatch(/^4:M/);
    expect(fixOwnLineup(g, 1, 'L', 'G', now)).toBeNull();
    expect(fixOwnLineup(g, 1, 'B', 'M', now)).toBeNull();
    g.pending = {
      id: 'r',
      set: 1,
      servingTeam: 'own',
      step: 'our_attack',
      actions: [stat('x', 'A', 'pass', 1, 6)],
      history: [],
    };
    expect(fixOwnLineup(g, 1, 'B', 'G', now)).toBeNull();
  });

  it('keeps the copy used by Back in step', () => {
    const g = game(rallies());
    g.lastRally = {
      set: 1,
      rallyId: 'r3',
      pending: {
        id: 'r3',
        set: 1,
        servingTeam: 'own',
        step: 'our_serve',
        actions: [g.events[4] as StatEvent],
        history: [],
      },
    };
    expect(fixOwnLineup(g, 1, 'B', 'G', now)!.lastRally!.pending.actions[0]).toMatchObject({ playerId: 'G' });
    expect(fixOwnLineup(g, 1, 'B', 'C', now)!.lastRally!.pending.actions[0]).toMatchObject({ playerId: 'C' });
  });
});

describe('fix a wrong opponent lineup', () => {
  const hit = (id: string, slot: number, num: string, cat: OppAttackEvent['cat']): OppAttackEvent => ({
    kind: 'oppAttack',
    id,
    set: 1,
    slot,
    num,
    cat,
    rot: 1,
    code: 'kill',
    timestamp: 1000,
  });
  const opp = (events: MatchEvent[]): GameState => ({
    ...game(events),
    oppScout: true,
    oppRoster: ['1', '2', '3', '4', '5', '6', '12', '14'].map((n, i) => ({
      id: `o${n}`,
      number: n,
      name: '',
      role: (['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'outside', 'libero'] as const)[i],
    })),
    oppLineups: {
      1: {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
        capture: { kind: 'start' },
        libero: { mode: 'none', rec: '', def: '', replaces: [2, 5] },
      },
    },
  });

  it('does not infer a return obligation from partial or legacy opponent history', () => {
    const state = opp([{ kind: 'oppSub', id: 's', set: 1, slot: 1, num: '12', role: 'OH', timestamp: 2000 }]);
    const lineup = state.oppLineups![1];
    const options = () => legalOpponentSubs(state, 1, oppCourt(state, 1), 1);
    expect(options().returning).toBe('o2');
    lineup.capture = { kind: 'current', afterEventId: null, at: 1000 };
    expect(options()).toMatchObject({ returning: null, players: [{ number: '2' }] });
    delete lineup.capture;
    expect(options()).toMatchObject({ returning: null, players: [{ number: '2' }] });
  });

  it('hands place and actions to the right number', () => {
    const next = fixOpponentLineup(opp([hit('a', 1, '2', 'OH'), hit('b', 4, '5', 'PIPE')]), 1, 1, 'o12', now)!;
    expect(oppCourt(next, 1).nums).toEqual(['1', '12', '3', '4', '5', '6']);
    expect(next.events).toMatchObject([
      { slot: 1, num: '12' },
      { slot: 4, num: '5' },
    ]);
    expect(fixOpponentLineup(opp([]), 1, 1, 'o14', now)).toBeNull(); // a libero cannot take a court place
  });

  it('takes back their sub, and allows anyone from now on', () => {
    const g = opp([
      hit('a', 1, '2', 'OH'),
      { kind: 'oppSub', id: 's', set: 1, slot: 1, num: '12', role: 'OH', timestamp: 2000 },
      hit('b', 1, '12', 'OH'),
    ]);
    expect(fixOpponentLineup(g, 1, 1, 'o2', now)!.events).toMatchObject([
      { id: 'a', num: '2' },
      { id: 'b', num: '2' },
    ]);
    const other = fixOpponentLineup(g, 1, 2, 'o2', now)!;
    expect(oppCourt(other, 1).nums).toEqual(['1', '12', '2', '4', '5', '6']);
    expect(other.events.slice(0, 3)).toEqual(g.events);
  });

  it('swaps places and recalculates rotation and attack category', () => {
    const g = opp([hit('a', 1, '2', 'OH')]);
    const next = fixOpponentLineup(g, 1, 0, 1, now)!;
    expect(oppCourt(next, 1)).toMatchObject({ nums: ['2', '1', '3', '4', '5', '6'], rotation: 2 });
    expect(next.events[0]).toMatchObject({ num: '2', slot: 0, rot: 2, cat: 'PIPE' }); // #2 was in the back row
    expect(fixOpponentLineup(next, 1, 0, 1, now)).toEqual(g);
  });

  it('uses our substitution rules: one way back, nobody twice, and a fix does not count', () => {
    const sub = (id: string, slot: number, num: string): MatchEvent => ({
      kind: 'oppSub',
      id,
      set: 1,
      slot,
      num,
      role: 'OH',
      timestamp: 2000,
    });
    const legal = (g: GameState, slot: number) => {
      const r = legalOpponentSubs(g, 1, oppCourt(g, 1), slot);
      return [r.players.map((p) => p.number), r.returning];
    };
    expect(legal(opp([]), 1)).toEqual([['12'], null]);
    expect(legal(opp([sub('a', 1, '12')]), 1)).toEqual([['2'], 'o2']);
    expect(legal(opp([sub('a', 1, '12')]), 4)).toEqual([[], null]); // #2 may only come back for #12
    expect(legal(opp([sub('a', 1, '12'), sub('b', 1, '2')]), 1)).toEqual([[], null]);
    // #3 was really #2 from now on: that is no substitution, and #3 counts as never having played.
    const fixed = fixOpponentLineup(opp([sub('a', 1, '12'), sub('b', 1, '2')]), 1, 2, 'o12', now)!;
    expect(oppCourt(fixed, 1).nums).toEqual(['1', '2', '12', '4', '5', '6']);
    expect(legal(fixed, 2)).toEqual([['3'], null]);
  });

  it('moves a recorded unforced error with the player', () => {
    const error: MatchEvent = {
      kind: 'point',
      id: 'e',
      set: 1,
      team: 'own',
      reason: 'other',
      oppNum: '2',
      timestamp: 1000,
    };
    expect(fixOpponentLineup(opp([error]), 1, 1, 'o12', now)!.events[0]).toMatchObject({ oppNum: '12' });
    expect(historyLog(opp([error]), 1)[0]).toMatchObject({ winner: 'own', text: '#2 unforced error' });
  });
});
