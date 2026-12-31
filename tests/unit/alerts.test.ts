import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AttackCode, Grade, ScaleCode, StatEvent } from '../../src/contracts/events';
import { attack, makeGame, point } from '../fixtures/game';

let alerts: typeof import('../../src/application/analysis/alerts');

beforeAll(async () => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  alerts = await import('../../src/application/analysis/alerts');
});

afterAll(() => vi.unstubAllGlobals());

function attackSeries(label: string, playerId: string, codes: AttackCode[], set = 1, rot = 1): StatEvent[] {
  return codes.map((code, index) => ({
    ...attack(
      `${label}-${index}`,
      code,
      code === 'kill' ? 'own' : code === 'err' || code === 'blk' ? 'opponent' : null,
      set,
    ),
    playerId,
    rot,
  }));
}

function pass(id: string, code: ScaleCode, grade: Grade, playerId = 'A'): StatEvent {
  return {
    kind: 'stat',
    id: `pass-${id}`,
    rallyId: id,
    set: 1,
    playerId,
    skill: 'pass',
    code,
    grade,
    point: null,
    timestamp: 1000,
  };
}

// IDS-114 / QAT-02: these are characterizations of the existing alert catalog,
// not newly approved tactical thresholds. IDS-10 keeps the definitions open.
describe('current alert behavior', () => {
  it('does not produce a rate without a denominator or alerts without observations', () => {
    expect(alerts.effOf([])).toEqual({ att: 0, kills: 0, neg: 0, eff: null });
    expect(alerts.computeAlerts(makeGame(), null)).toEqual([]);
  });

  it('resets the streak at the next set and only reports a current on-court player', () => {
    const earlier = attackSeries('previous', 'A', ['err', 'blk', 'err'], 1);
    const current = attackSeries('current', 'A', ['err', 'blk', 'err'], 2);
    const state = { ...makeGame(earlier), setHistory: [{ own: 23, opponent: 25 }], sets: { own: 0, opponent: 1 } };
    expect(alerts.computeAlerts(state, null)).toEqual([]);
    const next = { ...state, events: [...earlier, ...current] };
    const before = JSON.stringify(next);
    expect(alerts.computeAlerts(next, null, ['A']).map((a) => a.id)).toEqual(['A1s-A']);
    expect(alerts.computeAlerts(next, null, ['B'])).toEqual([]);
    expect(JSON.stringify(next)).toBe(before);
  });

  it('breaks a negative streak with a neutral attack and requires five attempts for A2', () => {
    const four = attackSeries('sample', 'A', ['err', 'blk', 'err', 'play']);
    expect(alerts.computeAlerts(makeGame(four), null).map((a) => a.id)).toEqual([]);
    const fifth = attack('fifth', 'play');
    expect(alerts.computeAlerts(makeGame([...four, fifth]), null).map((a) => a.id)).toContain('A2-A');
  });

  it('uses the inclusive fifteen-point negative-rate difference over the recent ten attempts', () => {
    const recent = attackSeries('A', 'A', [
      'err',
      'play',
      'play',
      'blk',
      'play',
      'play',
      'err',
      'play',
      'play',
      'play',
    ]);
    const teammates = attackSeries('B', 'B', Array<AttackCode>(10).fill('kill'));
    // 3/10 vs 3/20 is exactly 15 percentage points; 3/19 is a larger team rate.
    expect(alerts.computeAlerts(makeGame([...recent, ...teammates]), null).map((a) => a.id)).toContain('A1-A');
    expect(alerts.computeAlerts(makeGame([...recent, ...teammates.slice(1)]), null).map((a) => a.id)).not.toContain(
      'A1-A',
    );
  });

  it('compares the current rotation only after five attempts', () => {
    const strong = attackSeries('strong', 'A', Array<AttackCode>(5).fill('kill'), 1, 2);
    const weak = attackSeries('weak', 'A', Array<AttackCode>(5).fill('play'));
    expect(alerts.computeAlerts(makeGame([...strong, ...weak]), 1).map((a) => a.id)).toContain('A3-A');
    expect(alerts.computeAlerts(makeGame([...strong, ...weak.slice(1)]), 1).map((a) => a.id)).not.toContain('A3-A');
  });

  it('uses observed side-out counts and the minimum sample in the selected rotation', () => {
    const receive = [
      point('lost-1', 'opponent'),
      point('lost-2', 'opponent'),
      point('lost-3', 'opponent'),
      point('lost-4', 'opponent'),
    ];
    const sideOuts = [
      point('won-1', 'own'),
      point('serve-lost-1', 'opponent'),
      point('won-2', 'own'),
      point('serve-lost-2', 'opponent'),
      point('won-3', 'own'),
    ];
    // R1: 1/5; team: 3/7. With only 4 R1 receptions the alert is suppressed.
    expect(alerts.computeAlerts(makeGame([...receive, ...sideOuts]), 1).map((a) => a.id)).toEqual(['A4']);
    expect(alerts.computeAlerts(makeGame([...receive.slice(1), ...sideOuts]), 1)).toEqual([]);
  });

  it('uses only the first attack after reception for the in/out comparison', () => {
    const good = Array.from({ length: 5 }, (_, i) => {
      const id = `good-${i}`;
      return [pass(id, '#', 'plus'), { ...attack(id, 'kill', 'own'), rallyId: id }];
    }).flat();
    const weak = Array.from({ length: 5 }, (_, i) => {
      const id = `weak-${i}`;
      return [pass(id, '-', 'zero'), { ...attack(id, 'err', 'opponent'), rallyId: id }];
    }).flat();
    const events = [...good, ...weak];
    expect(alerts.computeAlerts(makeGame(events), null).map((a) => a.id)).toContain('A5');
    expect(alerts.computeAlerts(makeGame(events.slice(0, -2)), null).map((a) => a.id)).not.toContain('A5');
    const rally = [
      pass('recycle', '+', 'plus'),
      { ...attack('first', 'rec'), rallyId: 'recycle' },
      { ...attack('second', 'kill', 'own'), rallyId: 'recycle' },
    ];
    expect(alerts.attackInfo(makeGame(rally)).map((a) => a.phase)).toEqual(['in', 'transition']);
  });

  it('uses the last ten team attempts rather than the whole set for load concentration', () => {
    const sequence = ['A', 'B', 'A', 'C', 'A', 'B', 'A', 'C', 'A', 'B', 'C'];
    const events = sequence.map((id, i) => ({ ...attack(`load-${i}`, 'kill', 'own'), playerId: id }));
    expect(alerts.computeAlerts(makeGame(events.slice(0, 9)), null).map((a) => a.id)).not.toContain('A6');
    expect(alerts.computeAlerts(makeGame(events.slice(0, 10)), null).map((a) => a.id)).toContain('A6');
    expect(alerts.computeAlerts(makeGame(events), null).map((a) => a.id)).not.toContain('A6');
  });

  it.each([
    [1, 19, 19, false],
    [1, 20, 18, true],
    [1, 20, 17, false],
    [5, 9, 9, false],
    [5, 10, 8, true],
    [5, 10, 7, false],
  ] as const)('uses the prior set %i score %i:%i for crunch = %s', (set, own, opponent, expected) => {
    const points = [
      ...Array.from({ length: own }, (_, i) => point(`own-${i}`, 'own', set)),
      ...Array.from({ length: opponent }, (_, i) => point(`opp-${i}`, 'opponent', set)),
    ];
    expect(alerts.attackInfo(makeGame([...points, attack('probe', 'play', null, set)]))[0].crunch).toBe(expected);
  });

  it('does not report crunch mistakes when all attacks merely stay in play', () => {
    const early = attackSeries('early', 'A', Array<AttackCode>(5).fill('kill'));
    const points = [
      ...Array.from({ length: 15 }, (_, i) => point(`own-${i}`, 'own')),
      ...Array.from({ length: 20 }, (_, i) => point(`opp-${i}`, 'opponent')),
    ];
    const neutral = attackSeries('neutral', 'A', Array<AttackCode>(5).fill('play'));
    const mistakes = attackSeries('mistakes', 'A', ['err', 'blk', 'play', 'play', 'play']);
    expect(alerts.computeAlerts(makeGame([...early, ...points, ...neutral]), null).map((a) => a.id)).not.toContain(
      'A7',
    );
    expect(alerts.computeAlerts(makeGame([...early, ...points, ...mistakes]), null).map((a) => a.id)).toContain('A7');
  });

  it('checks reception quality only after the minimum sample and ranks alerts by severity', () => {
    const weak = Array.from({ length: 5 }, (_, i) => pass(`weak-${i}`, '-', 'zero'));
    const good = Array.from({ length: 5 }, (_, i) => pass(`good-${i}`, '#', 'plus', 'B'));
    const events = [...weak, ...good, ...attackSeries('errors', 'A', ['err', 'blk', 'err', 'err', 'err'])];
    expect(alerts.computeAlerts(makeGame([...weak.slice(1), ...good]), null).map((a) => a.id)).not.toContain('A8-A');
    const ranked = alerts.computeAlerts(makeGame(events), null);
    expect(ranked.map((a) => a.id)).toEqual(['A1s-A', 'A8-A', 'A2-A']);
    expect(ranked.map((a) => a.severity)).toEqual([85, 75, 70]);
  });

  it('keeps the attack board scoped to rotation and shows players currently on court before others', () => {
    const events = [
      ...attackSeries('A', 'A', ['kill', 'err', 'play'], 1, 2),
      ...attackSeries('B', 'B', ['kill'], 1, 1),
      ...attackSeries('B-other', 'B', ['blk'], 1, 2),
    ];
    const state = makeGame(events);
    const rows = alerts.attackBoard(state, 1, ['B', 'C']);
    expect(rows.map((row) => row.playerId)).toEqual(['B', 'C', 'A']);
    expect(rows[0]).toMatchObject({
      match: { att: 2, kills: 1, neg: 1, eff: 0 },
      now: { att: 1, kills: 1, neg: 0, eff: 1 },
    });
    expect(rows[1]).toMatchObject({ match: { att: 0, eff: null }, now: { att: 0, eff: null } });
    expect(rows[2].match).toEqual({ att: 3, kills: 1, neg: 1, eff: 0 });
  });
});
