import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { quickData } from '../../src/features/analysis/quickData';
import { detailData } from '../../src/features/detail/detailData';
import { decidedBy, setRows } from '../../src/features/detail/detailRallies';
import { detailTarget } from '../../src/features/detail/detailTarget';
import ReportView from '../../src/features/analysis/ReportView';
import type { AttackCode, MatchEvent, OppAttackEvent, ScaleCode, StatEvent } from '../../src/contracts/events';
import type { GameState } from '../../src/contracts/match';
import { attack, makeGame, point } from '../fixtures/game';
import { syntheticMatch } from '../fixtures/syntheticMatch';

// Synthetic data. Expected values are counted by hand.
let n = 0;
const stat = (
  skill: StatEvent['skill'],
  playerId: string,
  code: string,
  extra: Partial<StatEvent> = {},
): StatEvent => ({
  ...attack(`d${n++}`, 'play'),
  skill,
  playerId,
  code: code as StatEvent['code'],
  grade: 'zero',
  ...extra,
});
const theirHit = (num: string, code: AttackCode, pass: ScaleCode | null, rot = 1): OppAttackEvent => ({
  kind: 'oppAttack',
  id: `d${n++}`,
  rallyId: `r${n}`,
  set: 1,
  slot: 0,
  num,
  cat: num === '5' ? 'MB' : 'OH',
  rot,
  code,
  pass,
  timestamp: 1,
});
const scouted = (events: MatchEvent[]): GameState => ({ ...makeGame(events), oppScout: true });

describe('IDS-213 detail data', () => {
  it('counts their attack, reception and other faults like ours', () => {
    const state = scouted([
      theirHit('16', 'kill', '#'),
      theirHit('16', 'kill', '#'),
      theirHit('16', 'err', '!'),
      theirHit('5', 'blk', '+'),
      stat('serve', 'A', '#', { oppPass: '=', oppPassNum: '16' }),
      stat('serve', 'A', '!', { oppPass: '+', oppPassNum: '16' }),
      { ...point('fault', 'own'), reason: 'other', oppNum: '5' },
    ]);
    const data = detailData(state, 1, 'opponent');
    expect(data.attack.map(({ id, total, kills, errors, blocked }) => [id, total, kills, errors, blocked])).toEqual([
      ['16', 3, 2, 1, 0],
      ['5', 1, 0, 0, 1],
    ]);
    expect(data.attackTeam.situations.in).toEqual({ eff: 1 / 3, total: 3 }); // 2 kills, 1 blocked
    expect(data.attackTeam.situations.out).toEqual({ eff: -1, total: 1 });
    expect(data.reception).toEqual([{ id: '16', total: 2, errors: 1, positive: 1, perfect: 0 }]);
    expect(data.points.rows).toEqual([
      { id: '16', kills: 2, aces: 0, total: 2, balance: 0 }, // 2 kills, 1 error, aced once
      { id: '5', kills: 0, aces: 0, total: 0, balance: -2 }, // blocked and a fault
    ]);
    expect(data.person('16')).toMatchObject({ number: '16', role: 'OH' });
  });

  it('shows who gets the ball per rotation and overall in one table', () => {
    const state = scouted([
      ...['16', '16', '5'].map((num) => theirHit(num, 'play', '+', 1)),
      ...['16', '5'].map((num) => theirHit(num, 'play', '#', 2)),
      theirHit('5', 'play', '!', 2),
    ]);
    const { rows, team } = detailData(state, 1, 'opponent').setter;
    expect(rows).toEqual([
      { id: '16', rotations: [2, 1, 0, 0, 0, 0], good: { count: 3, share: 3 / 5 }, ok: { count: 0, share: null } },
      { id: '5', rotations: [1, 1, 0, 0, 0, 0], good: { count: 2, share: 2 / 5 }, ok: { count: 1, share: 1 } },
    ]);
    expect(team).toEqual({ rotations: [3, 2, 0, 0, 0, 0], good: 5, ok: 1 });
  });

  it('splits the attack of both teams by rotation', () => {
    const state = scouted([
      theirHit('16', 'kill', '#', 1),
      theirHit('16', 'err', '!', 1),
      theirHit('5', 'kill', null, 1),
      theirHit('5', 'blk', '+', 6),
      stat('attack', 'B', 'kill', { rot: 3 }),
      stat('attack', 'B', 'play', { rot: 3 }),
    ]);
    const { rows, team } = detailData(state, 1, 'opponent').attackRotations;
    expect(rows.find((row) => row.id === '16')?.rotations[0]).toEqual({ total: 2, eff: 0 });
    expect(rows.find((row) => row.id === '5')?.rotations[5]).toEqual({ total: 1, eff: -1 });
    expect(team[0]).toEqual({ total: 3, eff: 1 / 3 });
    expect(team[1]).toEqual({ total: 0, eff: null });
    expect(detailData(state, 1, 'own').attackRotations.rows).toMatchObject([
      { id: 'B', rotations: [{}, {}, { total: 2, eff: 1 / 2 }, {}, {}, {}] },
    ]);
  });

  it('agrees with Quick and between both teams on a whole match', () => {
    const state = syntheticMatch({ scouted: true, points: 400 });
    for (const set of [null, 1, 2]) {
      const quick = quickData(state, set, false);
      const own = detailData(state, set, 'own');
      const their = detailData(state, set, 'opponent');
      expect(own.attackTeam.total).toBe(quick.attack?.att);
      expect(own.sideOut).toEqual(quick.phases.so);
      expect(their.sideOut.won).toBe(own.breakPoint.total - own.breakPoint.won);
      expect(their.breakPoint.total).toBe(own.sideOut.total);
      const rows = setRows(state, set);
      const total = (team: 'own' | 'opponent', i: number) => rows.reduce((sum, row) => sum + row[team][i], 0);
      for (const [team, data] of [
        ['own', own],
        ['opponent', their],
      ] as const) {
        const { kills, aces, blocks } = data.points.team;
        expect([kills, aces, blocks]).toEqual([0, 1, 2].map((i) => total(team, i)));
        const { situations } = data.attackTeam;
        expect(situations.in.total + situations.out.total + situations.transition.total).toBe(data.attackTeam.total);
        expect(data.attack.reduce((sum, row) => sum + row.total, 0)).toBe(data.attackTeam.total);
        expect(data.attackRotations.team.reduce((sum, part) => sum + part.total, 0)).toBe(data.attackTeam.total);
        expect(data.setter.team.rotations.reduce((sum, balls) => sum + balls, 0)).toBe(data.setter.team.good);
      }
      for (const row of rows) expect(row.own.reduce((a, b) => a + b)).toBe(row.score.own);
    }
  });

  it('reads the score when the first team gets to 8, 16 and 21', () => {
    const events = [
      ...Array.from({ length: 7 }, (_, i) => point(`a${i}`, 'own')),
      ...Array.from({ length: 9 }, (_, i) => point(`b${i}`, 'opponent')),
    ];
    const [row] = setRows(makeGame(events), 1);
    expect(row.stages).toEqual([{ own: 7, opponent: 8 }, null, null]);
    expect(row.score).toEqual({ own: 7, opponent: 9 });
  });

  it('knows which player decided a rally', () => {
    const lost = { ...theirHit('16', 'kill', '#'), rallyId: 'x' };
    const events: MatchEvent[] = [
      lost,
      { ...point('p1', 'opponent'), rallyId: 'x', reason: 'opp_attack_point' },
      { ...stat('attack', 'B', 'kill', { point: 'own' }), id: 'p2', rallyId: 'y' },
    ];
    const state = scouted(events);
    expect(decidedBy(state, 'opponent').get('p1')).toEqual(['16']);
    expect(decidedBy(state, 'own').get('p1')).toEqual([]);
    expect(decidedBy(state, 'own').get('p2')).toEqual(['B']);
  });

  it('sends serving pressure to their reception only when their passers are known', () => {
    expect(detailTarget('serving', true)).toEqual({ section: 'reception', team: 'opponent' });
    expect(detailTarget('serving', false)).toEqual({ section: 'serve', team: 'own' });
  });
});

describe('IDS-213 detail screen', () => {
  const render = (state: GameState, target?: Parameters<typeof ReportView>[0]['target']) =>
    renderToStaticMarkup(
      createElement(ReportView, {
        gameState: state,
        setFilter: null,
        onSetFilter: () => {},
        onExport: () => {},
        onReset: () => {},
        target,
      }),
    );
  const sections = (html: string) => [...html.matchAll(/data-section="(\w+)"/g)].map(([, id]) => id);
  const ALL = [
    'overview',
    'attack',
    'attackRotations',
    'setter',
    'reception',
    'serve',
    'rotations',
    'points',
    'rallies',
  ];

  it('has the same sections for both teams and marks the tapped player', () => {
    const state = syntheticMatch({ scouted: true, points: 115 });
    expect(sections(render(state))).toEqual(ALL);
    const their = render(state, { section: 'attack', team: 'opponent', player: '13' });
    expect(sections(their)).toEqual(ALL);
    expect(their.match(/data-row="13" data-marked/g)?.length).toBeGreaterThan(2);
    expect(their).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('keeps the match log and the impact on US only', () => {
    const state = syntheticMatch({ scouted: true, points: 115 });
    const cards = (html: string) => [...html.matchAll(/data-card="(\w+)"/g)].map(([, id]) => id);
    expect(cards(render(state)).slice(8)).toEqual(['history', 'impact']);
    expect(cards(render(state, { section: 'attack', team: 'opponent' }))).toHaveLength(8);
  });

  it('leaves THEM empty without opponent scouting and survives an empty match', () => {
    const state = syntheticMatch({ scouted: false, points: 60 });
    expect(sections(render(state, { section: 'attack', team: 'opponent' }))).toEqual([]);
    for (const team of ['own', 'opponent'] as const) {
      expect(render(scouted([]), { section: 'attack', team })).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});
