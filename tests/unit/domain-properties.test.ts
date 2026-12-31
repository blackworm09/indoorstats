import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { courtState } from '../../src/domain/lineup/court';
import { commitRally, redoCandidate, undo } from '../../src/domain/match/matchEngine';
import { freshRally, transitionRally } from '../../src/domain/rally/rallyEngine';
import { calculateStats } from '../../src/domain/analysis/matchStats';
import { oppCourt } from '../../src/domain/lineup/opponentCourt';
import { isSetWon, scoreForSet } from '../../src/domain/match/scoring';
import { openLocalData } from '../../src/infrastructure/persistence/storage';
import type { AttackCode } from '../../src/contracts/events';
import type { TeamSide } from '../../src/contracts/lineup';
import { attack, makeGame, point } from '../fixtures/game';

const options = {
  numRuns: 80,
  seed: Number(process.env.FC_SEED ?? '2012026'),
  path: process.env.FC_PATH,
};
const side = fc.constantFrom<TeamSide>('own', 'opponent');
const setNumber = fc.integer({ min: 1, max: 5 });
const winners = fc.array(side, { maxLength: 24 });

function rotated<T>(positions: T[], initial: TeamSide, points: TeamSide[], team: TeamSide): T[] {
  const precedingServers = [initial, ...points];
  const shifts = points.filter((winner, index) => winner === team && precedingServers[index] !== team).length % 6;
  return [...positions.slice(shifts), ...positions.slice(0, shifts)];
}

describe('IDS-201 domain properties', () => {
  // IDS-41 T03 / DM-BR03: each side-out shifts the receiving team by one slot.
  it('rotates both teams only on gaining service', async () => {
    await fc.assert(
      fc.property(side, winners, (firstServe, points) => {
        const state = makeGame(points.map((winner, index) => point('p-' + index, winner)));
        state.lineups[1].firstServe = firstServe;
        state.oppScout = true;
        state.oppLineups = {
          1: {
            nums: ['1', '2', '3', '4', '5', '6'],
            roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
            libero: { mode: 'none', rec: '', def: '', replaces: [] },
          },
        };
        const own = rotated(['A', 'B', 'C', 'D', 'E', 'F'], firstServe, points, 'own');
        const opponent = rotated([0, 1, 2, 3, 4, 5], firstServe, points, 'opponent');
        const serving = points.at(-1) ?? firstServe;
        expect(courtState(state, 1)).toMatchObject({ positions: own, rotation: own.indexOf('A') + 1, serving });
        expect(oppCourt(state, 1)).toMatchObject({ posSlot: opponent, rotation: opponent.indexOf(0) + 1, serving });
      }),
      options,
    );
  });

  // IDS-41 T01-T02 / DM-BR01-02.
  it('counts each stored point in its own set', async () => {
    const outcome = fc.constantFrom<{ winner: TeamSide | null; code: AttackCode }>(
      { winner: 'own', code: 'kill' },
      { winner: 'opponent', code: 'err' },
      { winner: null, code: 'play' },
    );
    await fc.assert(
      fc.property(
        fc.array(fc.record({ set: setNumber, outcome, explicit: fc.boolean() }), { maxLength: 40 }),
        setNumber,
        (entries, set) => {
          const events = entries.map(({ set, outcome: { winner, code }, explicit }, index) =>
            explicit && winner ? point('p-' + index, winner, set) : attack('a-' + index, code, winner, set),
          );
          const selected = entries.filter((entry) => entry.set === set);
          expect(scoreForSet(events, set)).toEqual({
            own: selected.filter((entry) => entry.outcome.winner === 'own').length,
            opponent: selected.filter((entry) => entry.outcome.winner === 'opponent').length,
          });
        },
      ),
      options,
    );
  });

  it('requires the set target and a two-point lead', async () => {
    const score = fc.integer({ min: 0, max: 70 });
    await fc.assert(
      fc.property(score, score, setNumber, (own, opponent, set) => {
        const target = set === 5 ? 15 : 25;
        expect(isSetWon({ own, opponent }, set)).toBe(
          Math.max(own, opponent) >= target && Math.abs(own - opponent) >= 2,
        );
      }),
      options,
    );
  });

  // IDS-41 T04 / DM-BR08: aggregate counts before dividing; no denominator is null.
  // Signed net efficiency preserves the current report contract pending IDS-89.
  it('aggregates attack counts across sets before calculating efficiency', async () => {
    const grade = fc.constantFrom<AttackCode>('kill', 'err', 'blk', 'play', 'rec');
    await fc.assert(
      fc.property(fc.array(fc.record({ set: setNumber, code: grade }), { maxLength: 40 }), (entries) => {
        const events = entries.map(({ set, code }, index) => attack('a-' + index, code, null, set));
        const plus = entries.filter((entry) => entry.code === 'kill').length;
        const minus = entries.filter((entry) => entry.code === 'err' || entry.code === 'blk').length;
        const total = entries.length;
        expect(calculateStats(makeGame(events), null).team.attack).toMatchObject({
          total,
          plus,
          minus,
          zero: total - plus - minus,
          value: total === 0 ? null : (plus - minus) / total,
        });
      }),
      options,
    );
  });

  // QAT-02 T06: undo removes one complete rally; redo restores its snapshot.
  it('undoes a whole rally and restores the original event sequence on redo', async () => {
    await fc.assert(
      fc.property(fc.array(side, { minLength: 1, maxLength: 24 }), (points) => {
        const events = points.flatMap((winner, i) => [
          { ...attack('a-' + i, 'play'), rallyId: 'r-' + i },
          { ...point('p-' + i, winner), rallyId: 'r-' + i },
        ]);
        const original = makeGame(events);
        const removed = undo(original);
        if (typeof removed === 'string') throw new Error(removed);
        expect(removed.events).toEqual(events.slice(0, -2));
        expect(redoCandidate([original])?.events).toEqual(events);
        expect(original.events).toEqual(events);
      }),
      options,
    );
  });

  // IDS-172/174 event identity and existing committed-match storage contract.
  it('preserves generated event and rally identities through commit and reload', async () => {
    const player = fc.constantFrom('A', 'B', 'C', 'D', 'E', 'F');
    await fc.assert(
      fc.property(fc.array(player, { minLength: 1, maxLength: 24 }), (players) => {
        const initial = { ...makeGame(), matchId: 'synthetic-match', teamId: 'synthetic-team' };
        let number = 0;
        const values = { eventId: () => 'e-' + ++number, now: () => 1000 + number };
        const completed = players.reduce((state, selected, index) => {
          const rallyId = 'r-' + index;
          const context = { gameState: state, set: 1, court: courtState(state, 1), selected, opponent: null };
          const result = transitionRally(
            freshRally('opponent', 1, rallyId),
            { kind: 'pass', code: '=' },
            context,
            values,
          );
          if (result?.kind !== 'commit') throw new Error('Expected terminal reception');
          expect(result.events.map((event) => event.rallyId)).toEqual([rallyId, rallyId]);
          expect(result.events.map((event) => event.id)).toEqual(['e-' + (2 * index + 1), 'e-' + (2 * index + 2)]);
          return commitRally(state, result.events, rallyId, result.snapshot);
        }, initial);
        expect(scoreForSet(completed.events, 1)).toEqual({ own: 0, opponent: players.length });
        expect(new Set(completed.events.map((event) => event.id)).size).toBe(2 * players.length);

        const memory = new Map([['indoorstats_match', JSON.stringify(initial)]]);
        vi.stubGlobal('localStorage', {
          getItem: (key: string) => memory.get(key) ?? null,
          setItem: (key: string, value: string) => {
            memory.set(key, value);
          },
        });
        try {
          expect(openLocalData().saveActive(completed)).toBe(true);
          expect(openLocalData().active).toEqual(completed);
        } finally {
          vi.unstubAllGlobals();
        }
      }),
      options,
    );
  });
});
