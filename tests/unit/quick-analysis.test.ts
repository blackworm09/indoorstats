import { describe, expect, it } from 'vitest';
import { attackByPhase, setterRows } from '../../src/application/analysis/analysis';
import {
  captureOpponentLineup,
  emptyOppLineup,
  oppCourt,
  opponentLineupForCapture,
  rewindOpponentCapture,
} from '../../src/domain/lineup/opponentCourt';
import { pointDistribution } from '../../src/domain/analysis/pointDistribution';
import {
  analysisScore,
  quickPoints,
  rotationExtremes,
  type QuickRotation,
} from '../../src/domain/analysis/quickAnalysis';
import type { AttackCode, MatchEvent, ScaleCode, StatEvent } from '../../src/contracts/events';
import type { OppLineup, OppRole, TeamSide } from '../../src/contracts/lineup';
import { calculateStats } from '../../src/domain/analysis/matchStats';
import { attack, makeGame, point } from '../fixtures/game';

const correction = (id: string, set: number, kind: 'rotate' | 'oppRotate', delta: number): MatchEvent => ({
  id,
  set,
  kind,
  delta,
  timestamp: 1000,
});
const points = (set: number, stem: string, team: TeamSide, count: number) =>
  Array.from({ length: count }, (_, i) => point(stem + i, team, set));
const opponent = (pos: number): OppLineup => ({
  ...emptyOppLineup(),
  nums: ['11', '12', '13', '14', '15', '16'],
  capture: { kind: 'start' },
  roles: Array.from({ length: 6 }, (_, index): OppRole => (index === pos - 1 ? 'S' : 'OH')),
});

// IDS-119 AK08/10/13–15. These oracles count the recorded points before rotations.
describe('quick analysis point and rotation coverage', () => {
  it('classifies scoring events once, preserves unknown legacy causes, and exposes mismatched totals', () => {
    const kill = { ...attack('kill', 'kill', 'own'), rallyId: 'scoring-rally' };
    const duplicate = { ...point('duplicate', 'own'), rallyId: 'scoring-rally' };
    const state = makeGame([
      attack('nonterminal', 'kill'),
      kill,
      duplicate,
      { ...point('block', 'own'), reason: 'opp_blocked' },
      attack('blocked', 'blk', 'opponent'),
      point('legacy', 'opponent'),
    ]);
    const result = pointDistribution(state, 1);
    expect(result.totals).toEqual({ own: 2, opponent: 2 });
    expect(result.scoreMatches).toBe(false);
    expect(result.rows.filter(([, own, opponent]) => own || opponent)).toEqual([
      ['Kills', 1, 0],
      ['Blocks', 1, 1],
    ]);
    expect(result.unknown).toEqual({ own: 0, opponent: 1 });
    expect(pointDistribution(makeGame(state.events.filter((e) => e.id !== 'duplicate')), 1).scoreMatches).toBe(true);
  });

  it('combines SO and BP from counts and preserves per-phase opponent matchups', () => {
    const state = makeGame([
      point('one-loss', 'opponent'),
      point('so-win', 'own'),
      correction('our-fix', 1, 'rotate', -1),
      correction('their-fix', 1, 'oppRotate', -1),
      ...points(1, 'first-bp-', 'own', 5),
      point('bp-loss', 'opponent'),
      ...points(2, 'other-so-', 'opponent', 4),
      point('other-so-win', 'own', 2),
      correction('other-our-fix', 2, 'rotate', -1),
      correction('other-their-fix', 2, 'oppRotate', -1),
      point('other-bp-win', 'own', 2),
      point('other-bp-loss', 'opponent', 2),
      point('last-set-win', 'own', 3),
    ]);
    state.lineups[1].positions = ['B', 'C', 'A', 'D', 'E', 'F'];
    state.lineups[2] = { ...state.lineups[1], positions: ['B', 'C', 'D', 'A', 'E', 'F'] };
    state.lineups[3] = { ...state.lineups[1], firstServe: 'own' };
    state.setHistory = [
      { own: 6, opponent: 2 },
      { own: 2, opponent: 5 },
    ];
    state.oppLineups = { 1: opponent(6), 2: opponent(1), 3: opponent(2) };
    const one = quickPoints(state, 1);
    const two = quickPoints(state, 2);
    const match = quickPoints(state, null);
    expect(one.rotations).toHaveLength(1);
    expect(one.rotations[0]).toMatchObject({
      rotation: 3,
      won: 6,
      total: 8,
      so: { won: 1, total: 2 },
      bp: { won: 5, total: 6 },
    });
    expect(one.rotations[0].so.opponents.get(6)).toEqual({ won: 1, total: 2 });
    expect(one.rotations[0].bp.opponents.get(1)).toEqual({ won: 5, total: 6 });
    expect(two.rotations[0]).toMatchObject({ rotation: 4, won: 2, total: 7 });
    expect(two.rotations[0].so.opponents.get(1)).toEqual({ won: 1, total: 5 });
    expect(two.rotations[0].bp.opponents.get(2)).toEqual({ won: 1, total: 2 });
    expect(match.rotations.find((row) => row.rotation === 3)?.bp.opponents).toEqual(
      new Map([
        [1, { won: 5, total: 6 }],
        [2, { won: 1, total: 1 }],
      ]),
    );
    expect(match.phaseTotals).toMatchObject({ so: { won: 2, total: 7 }, bp: { won: 7, total: 9 } });
    expect(pointDistribution(state, null).scoreMatches).toBe(true);
    expect(analysisScore(state, null)).toEqual({ own: 9, opponent: 7 });
  });

  it('retains known phase or own rotation when the other context is missing', () => {
    const state = makeGame([
      point('first', 'own'),
      point('second', 'own'),
      point('legacy-first', 'opponent', 2),
      point('legacy-second', 'own', 2),
    ]);
    state.lineups[1].firstServe = null;
    const result = quickPoints(state, null);
    expect(result.phaseTotals).toEqual({ so: { total: 1, won: 1 }, bp: { total: 1, won: 1 }, unknown: 2 });
    expect(result.rotations[0]).toMatchObject({ rotation: 1, total: 1, won: 1, unknownPhase: 1 });
    expect(result.unknownRotation).toBe(3);

    state.lineups[1].firstServe = 'own';
    const knownOwn = quickPoints(state, 1);
    expect(knownOwn.rotations[0].bp.opponents.get(null)).toEqual({ total: 2, won: 2 });
    expect(knownOwn.unknownOpponent).toBe(2);
    state.players[1].role = 'setter';
    expect(quickPoints(state, 1).unknownRotation).toBe(2);
  });

  it('replays setter changes and uses the same history after undo, redo or reload', () => {
    const state = makeGame([
      point('before', 'own'),
      { kind: 'sub', id: 'our-setter-swap', set: 1, inId: 'G', outId: 'A', counts: true, timestamp: 1000 },
      { kind: 'oppSub', id: 'old-setter', set: 1, slot: 2, num: '10', role: 'OH', timestamp: 1000 },
      { kind: 'oppSub', id: 'new-setter', set: 1, slot: 4, num: '14', role: 'S', timestamp: 1000 },
      point('after', 'own'),
    ]);
    state.players.push({ id: 'G', name: 'G', number: '7', role: 'setter' });
    state.lineups[1].firstServe = 'own';
    state.oppLineups = { 1: opponent(3) };
    const before = quickPoints({ ...state, events: state.events.slice(0, -1) }, 1);
    expect(before.rotations[0].bp.opponents).toEqual(new Map([[3, { won: 1, total: 1 }]]));
    const after = quickPoints(state, 1);
    expect(after.rotations[0].bp.opponents).toEqual(
      new Map([
        [3, { won: 1, total: 1 }],
        [5, { won: 1, total: 1 }],
      ]),
    );
    expect(quickPoints(JSON.parse(JSON.stringify(state)), 1)).toEqual(after);
  });
});

describe('opponent lineup capture (IDS-119 RV-B01)', () => {
  const sub = (id: string, slot: number, role: OppRole): MatchEvent => ({
    kind: 'oppSub',
    id,
    set: 1,
    slot,
    role,
    num: '2' + slot,
    timestamp: 1000,
  });
  const latePoints = [point('own', 'own'), point('their-side-out', 'opponent'), point('own-again', 'own')];

  it('uses the late capture for Live and later points without replaying prior side-outs', () => {
    const state = makeGame(latePoints);
    state.oppLineups = { 1: captureOpponentLineup(state, 1, opponent(1), 2000) };
    expect(state.oppLineups[1].capture).toEqual({ kind: 'current', afterEventId: 'own-again', at: 2000 });
    expect(oppCourt(state, 1)).toMatchObject({ rotation: 1, serving: 'own', posSlot: [0, 1, 2, 3, 4, 5] });
    expect(quickPoints(state, 1).unknownOpponent).toBe(3);

    const resumed = {
      ...state,
      events: [
        ...latePoints,
        { ...point('new-side-out', 'opponent'), timestamp: 3000 },
        { ...point('new-reception', 'own'), timestamp: 4000 },
      ],
    };
    expect(oppCourt(resumed, 1)).toMatchObject({ rotation: 6, posSlot: [1, 2, 3, 4, 5, 0] });
    const rotations = quickPoints(resumed, 1).rotations;
    expect(rotations.some((row) => row.bp.opponents.get(1)?.total === 1)).toBe(true);
    expect(rotations.some((row) => row.so.opponents.get(6)?.won === 1)).toBe(true);
    expect(quickPoints(resumed, 1).unknownOpponent).toBe(3);
    expect(quickPoints(JSON.parse(JSON.stringify(resumed)), 1)).toEqual(quickPoints(resumed, 1));

    const undone = rewindOpponentCapture(state, { ...state, events: latePoints.slice(0, -1) })!;
    expect(undone).not.toBeNull();
    expect(oppCourt(undone, 1).rotation).toBe(1);
    expect(quickPoints(undone, 1).unknownOpponent).toBe(2);
    expect(oppCourt({ ...undone, events: [...undone.events, ...resumed.events.slice(3)] }, 1).rotation).toBe(1);
    expect(oppCourt(resumed, 1).rotation).toBe(6);
  });

  it('inverts the P1/P6 permutation against a trusted early capture and rejects an unverified replacement', () => {
    const state = makeGame(latePoints);
    const start = captureOpponentLineup(makeGame(), 1, opponent(1), 500);
    expect(start.capture).toEqual({ kind: 'start' });
    state.oppLineups = { 1: start };
    const current = opponentLineupForCapture(state, 1);
    expect(current.roles.indexOf('S') + 1).toBe(6);
    expect(current.nums).toEqual(['12', '13', '14', '15', '16', '11']);
    expect(captureOpponentLineup(state, 1, current, 2000)).toEqual(start);
    expect(quickPoints(state, 1).unknownOpponent).toBe(0);
    expect(captureOpponentLineup(state, 1, opponent(3), 2000).capture?.kind).toBe('current');

    state.oppLineups[1] = { ...start, capture: undefined };
    expect(oppCourt(state, 1).rotation).toBe(6); // Legacy Live behavior
    expect(quickPoints(state, 1).unknownOpponent).toBe(3);
    expect(captureOpponentLineup(state, 1, current, 2000).capture?.kind).toBe('current');
    state.oppLineups[1] = start;
    state.lineups[1].firstServe = null;
    expect(captureOpponentLineup(state, 1, current, 2000).capture?.kind).toBe('current');
  });

  it('keeps a same-slot setter change, excludes two or zero setters, and records the opposite-slot double switch', () => {
    const state = makeGame([
      sub('same-slot', 0, 'S'),
      point('a', 'own'),
      sub('new-setter', 3, 'S'),
      point('ambiguous', 'own'),
      sub('old-setter-out', 0, 'OH'),
      point('opposite-slot', 'own'),
      sub('last-setter-out', 3, 'OH'),
      point('no-setter', 'own'),
    ]);
    state.lineups[1].firstServe = 'own';
    state.oppLineups = { 1: opponent(1) };
    expect(quickPoints(state, 1).rotations[0].bp.opponents).toEqual(
      new Map([
        [1, { won: 1, total: 1 }],
        [null, { won: 2, total: 2 }],
        [4, { won: 1, total: 1 }],
      ]),
    );
    const current = opponentLineupForCapture(state, 1);
    expect(captureOpponentLineup(state, 1, current, 2000)).toEqual(state.oppLineups[1]);
    // The same substitution events cannot establish previous occupants without a prior anchor.
    state.oppLineups = undefined;
    state.oppLineups = { 1: captureOpponentLineup(state, 1, current, 2000) };
    expect(quickPoints(state, 1).unknownOpponent).toBe(4);
    expect(quickPoints(state, 1).phaseTotals.bp).toEqual({ won: 4, total: 4 });
  });
});

describe('rotation selection', () => {
  const row = (rotation: number, won: number, total: number): QuickRotation => ({
    rotation,
    won,
    total,
    unknownPhase: total,
    so: { won: 0, total: 0, opponents: new Map() },
    bp: { won: 0, total: 0, opponents: new Map() },
  });
  it('uses exact rates, disjoint groups, and gives no rank to equal-only samples', () => {
    const rows = [row(1, 200, 400), row(2, 1, 5), row(3, 6, 8), row(4, 2, 7), row(5, 76, 100), row(6, 51, 100)];
    const result = rotationExtremes(rows);
    expect(result.strongest.map((item) => item.rotation)).toEqual([5, 3]);
    expect(result.weakest.map((item) => item.rotation)).toEqual([2, 4]);
    expect(rotationExtremes(rows.slice(0, 3)).strongest).toHaveLength(1);
    expect(rotationExtremes(rows.slice(0, 2)).weakest).toHaveLength(1);
    expect(rotationExtremes([row(1, 0, 0), row(2, 0, 1)]).observations).toEqual([row(2, 0, 1)]);
    expect(rotationExtremes([row(1, 0, 0)]).observations).toEqual([]);
    const tied = rotationExtremes([row(1, 1, 2), row(3, 2, 4)]);
    expect(tied.strongest).toEqual([]);
    expect(tied.tied).toEqual(new Set([1, 3]));
    const shared = rotationExtremes([row(1, 2, 3), row(2, 4, 6), row(3, 0, 3), row(4, 1, 2)]);
    expect(shared.strongest.map((item) => item.rotation)).toEqual([1, 2]);
    expect(shared.tied).toEqual(new Set([1, 2]));
  });
});

const passing = (rallyId: string, code: ScaleCode): StatEvent => ({
  id: `pass-${rallyId}`,
  rallyId,
  kind: 'stat',
  skill: 'pass',
  playerId: 'B',
  code,
  grade: code === '#' || code === '+' ? 'plus' : 'zero',
  point: null,
  set: 1,
  timestamp: 1000,
});
const firstAttack = (rallyId: string, code: AttackCode, passer: ScaleCode, setter = 'A', hitter = 'B') => {
  const hit = { ...attack(`hit-${rallyId}`, code), rallyId, playerId: hitter };
  const credit: StatEvent = { ...hit, id: `set-${rallyId}`, skill: 'set', playerId: setter };
  return [passing(rallyId, passer), credit, hit];
};

// IDS-119 AK07/09/12: the shared setter population changes, Assist % keeps its formula.
describe('reception attacks and setter statistics', () => {
  it('separates kills from net efficiency, filters ! from setters, and counts only the first attack', () => {
    const codes: AttackCode[] = ['kill', 'kill', 'kill', 'kill', 'kill', 'err', 'blk', 'rec', 'play', 'play'];
    const good = codes.flatMap((code, index) => firstAttack(String(index), code, index % 2 === 0 ? '#' : '+'));
    const [pass, credit, hit] = firstAttack('later', 'play', '+');
    const state = makeGame([
      ...good,
      ...firstAttack('out', 'kill', '!'),
      ...firstAttack('negative', 'err', '-'),
      pass,
      credit,
      hit,
      { ...credit, id: 'later-set', code: 'kill', grade: 'plus' },
      { ...hit, id: 'later-hit', code: 'kill', grade: 'plus' },
      passing('never-attacked', '+'),
    ]);
    const clean = makeGame(good);
    expect(setterRows(clean, 1)[0]).toMatchObject({ att: 10, assists: 5, eff: 0.3 });
    expect(calculateStats(clean, 1).team.set.value).toBe(0.5);
    const [team] = attackByPhase(state, 1, true);
    expect(team.byPhase.in).toEqual({ att: 11, kills: 5, neg: 2, eff: 3 / 11 });
    expect(team.byPhase.out).toEqual({ att: 2, kills: 1, neg: 1, eff: 0 });
    expect(team.byPhase.transition.eff).toBeNull();
    expect(setterRows(state, null)[0]).toMatchObject({ att: 11, assists: 5, eff: 3 / 11 });
    expect(calculateStats(state, null).team.set.value).toBe(5 / 11);
  });

  it('excludes ambiguous, legacy unlinked and second-ball credits and keeps negative efficiency', () => {
    const [p, credit, hit] = firstAttack('interrupted', 'kill', '+');
    const state = makeGame([
      ...firstAttack('dump', 'kill', '+', 'A', 'A'),
      ...firstAttack('unknown', 'kill', '+').map((e) => ({ ...e, rallyId: undefined })),
      ...firstAttack('double-pass', 'kill', '+').flatMap((e, i) =>
        i === 0 ? [e, { ...e, id: 'duplicate-pass' }] : [e],
      ),
      p,
      {
        kind: 'oppAttack',
        id: 'a',
        rallyId: 'interrupted',
        set: 1,
        slot: null,
        num: '',
        cat: null,
        rot: null,
        code: 'play',
        timestamp: 1000,
      },
      credit,
      hit,
    ]);
    expect(setterRows(state, 1)).toEqual([]);
    expect(attackByPhase(state, 1, true)[0].byPhase.in.att).toBe(1);
    state.events.push(...firstAttack('lost', 'blk', '#'));
    expect(setterRows(state, 1)[0]).toMatchObject({ att: 1, assists: 0, eff: -1 });
    expect(calculateStats(state, 1).team.set.value).toBe(0);
    state.players[2].role = 'setter';
    expect(setterRows(state, 1)).toEqual([]);
    expect(calculateStats(state, 1).team.set.value).toBeNull();
  });

  it('credits the historical setter across a substitution', () => {
    const state = makeGame([
      ...firstAttack('before', 'kill', '#'),
      { kind: 'sub', id: 'sub', set: 1, inId: 'G', outId: 'A', counts: true, timestamp: 1000 },
      ...firstAttack('after', 'err', '+', 'G'),
    ]);
    state.players.push({ id: 'G', name: 'G', number: '7', role: 'setter' });
    expect(setterRows(state, 1)).toMatchObject([
      { id: 'A', att: 1, eff: 1 },
      { id: 'G', att: 1, eff: -1 },
    ]);
  });
});
