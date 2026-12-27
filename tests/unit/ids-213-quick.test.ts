import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveAnalysis } from '../../src/LiveAnalysis';
import QuickAnalysisView from '../../src/QuickAnalysisView';
import { PauseSheet } from '../../src/features/analysis/PauseSheet';
import { pauseBlocks } from '../../src/features/analysis/pauseBlocks';
import { moveBlock, quickBlocks, readChoices, readOrder } from '../../src/features/analysis/quickBlocks';
import { edgeScroll } from '../../src/features/analysis/useBlockDrag';
import { quickData, setterView } from '../../src/features/analysis/quickData';
import { recentSetHistory } from '../../src/recentSetHistory';
import { scoreForSet } from '../../src/scoring';
import type { GameState, MatchEvent, OppAttackEvent, ScaleCode, StatEvent } from '../../src/types';
import { attack, makeGame, point } from '../fixtures/game';
import { syntheticMatch } from '../fixtures/syntheticMatch';

const shown = (scouted: boolean, choices = {}) =>
  quickBlocks(scouted, choices).flatMap((block) => (block.shown ? [block.id] : []));

describe('IDS-213 quick blocks', () => {
  it('replaces the setter with our rotations without opponent scouting', () => {
    expect(shown(true)).toEqual(['hitting', 'serving', 'setter', 'reception', 'history']);
    expect(shown(false)).toEqual(['hitting', 'serving', 'reception', 'rotations', 'history']);
  });

  it('never offers blocks that need scouting, whatever was chosen before', () => {
    expect(shown(false, { theirs: true, setter: true, positions: true })).toEqual(shown(false));
  });

  it('applies saved choices and ignores damaged or unknown ones', () => {
    expect(shown(true, readChoices('{"hitting":false,"team":true,"first":true,"players":"yes"}'))).toEqual([
      'serving',
      'setter',
      'reception',
      'history',
      'team',
    ]);
    for (const raw of [null, '', '{', '7', '[]']) expect(readChoices(raw)).toEqual({});
  });

  it('restores a saved order and completes damaged ones', () => {
    const standard = readOrder(null);
    expect(standard).toHaveLength(12);
    expect(readOrder('["team","first",7,"team","setter"]')).toEqual([
      'team',
      'setter',
      ...standard.filter((id) => id !== 'team' && id !== 'setter'),
    ]);
    for (const raw of ['', '{', '7', '{}']) expect(readOrder(raw)).toEqual(standard);
  });

  it('puts a block in the place of the target, forwards and backwards', () => {
    expect(moveBlock(['hitting', 'serving', 'setter', 'team'], 'hitting', 'setter')).toEqual([
      'serving',
      'setter',
      'hitting',
      'team',
    ]);
    expect(moveBlock(['hitting', 'serving', 'setter', 'team'], 'setter', 'hitting')).toEqual([
      'setter',
      'hitting',
      'serving',
      'team',
    ]);
  });

  it('scrolls only while a block is held near the edge', () => {
    expect(edgeScroll(400, 100, 800)).toBe(0);
    expect(edgeScroll(110, 100, 800)).toBeLessThan(0);
    expect(edgeScroll(790, 100, 800)).toBeGreaterThan(0);
    expect(edgeScroll(5000, 100, 800)).toBe(14);
  });
});

describe('IDS-213 quick data', () => {
  let n = 0;
  const serve = (pass: ScaleCode, num?: string): StatEvent => ({
    ...attack(`s${n++}`, 'play'),
    skill: 'serve',
    code: pass === '=' ? '#' : '!',
    oppPass: pass,
    ...(num ? { oppPassNum: num } : {}),
  });
  const times = (count: number, make: () => MatchEvent) => Array.from({ length: count }, make);

  it('names their weakest passer first and keeps small samples below', () => {
    const data = quickData(
      makeGame([
        ...times(2, () => serve('+', '4')),
        ...times(4, () => serve('!', '4')), // 2 of 6
        ...times(4, () => serve('#', '16')),
        serve('=', '16'), // 4 of 5, one ace
        serve('-', '11'), // 0 of 1
      ]),
      1,
      true,
    ).serving;
    expect(data.their).toBe(true);
    expect(data.rows.map((row) => row.name)).toEqual(['4', '16', '11']);
    expect(data.positive).toBeCloseTo(6 / 12);
    expect(data.aces).toBe(1);
  });

  it('shows our servers when no passer was tapped', () => {
    const data = quickData(makeGame([serve('+'), serve('!')]), 1, true).serving;
    expect(data.their).toBe(false);
    expect(data.rows).toEqual([{ id: 'A', name: 'A', role: 'S', value: 0.5, sample: 2 }]);
  });

  it('gives the rotation hint only while the set is running', () => {
    const hit = (): OppAttackEvent => ({
      kind: 'oppAttack',
      id: `o${n++}`,
      set: 1,
      slot: 3,
      num: '13',
      cat: 'OPP',
      rot: 1,
      code: 'play',
      pass: '+',
      timestamp: 1,
    });
    const state: GameState = {
      ...makeGame(times(5, hit)),
      oppScout: true,
      oppLineups: {
        1: {
          nums: ['10', '16', '5', '13', '11', '2'],
          roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
          libero: { mode: 'none', rec: '', def: '', replaces: [] },
          capture: { kind: 'start' },
        },
      },
    };
    expect(setterView(state, true)).toMatchObject({ live: true, good: { id: '13', total: 5, scope: 'rotation' } });
    expect(setterView(state, false)).toMatchObject({ live: false, good: null });
    const substituted: GameState = {
      ...state,
      events: [...state.events, { kind: 'oppSub', id: 'sub', set: 1, slot: 3, num: '9', role: 'OPP', timestamp: 2 }],
    };
    expect(setterView(substituted, true)).toMatchObject({ good: null, shares: [{ id: '13', count: 5 }] });
  });

  it('counts a pipe as an outside attack', () => {
    const pipe: OppAttackEvent = {
      kind: 'oppAttack',
      id: 'pipe',
      set: 1,
      slot: 4,
      num: '11',
      cat: 'PIPE',
      rot: 1,
      code: 'kill',
      timestamp: 1,
    };
    const rows = quickData(makeGame([pipe]), 1, true).positions;
    expect(rows.find((row) => row.position === 'OH')?.opponent).toBe(1);
    expect(rows.find((row) => row.position === 'MB')?.opponent).toBeNull();
  });

  it('keeps every rally of the set in the long history and ten in the live strip', () => {
    const state = makeGame(Array.from({ length: 30 }, (_, i) => point(`p${i}`, 'own')));
    expect(recentSetHistory(state.events, 1, Infinity)).toHaveLength(30);
    expect(recentSetHistory(state.events, 1)).toHaveLength(10);
  });

  it('agrees with itself on a whole match played through the live flow', () => {
    const state = syntheticMatch({ scouted: true, points: 400 });
    const data = quickData(state, null, false);
    expect(Math.max(state.sets.own, state.sets.opponent)).toBe(3);
    expect(data.hitting.reduce((sum, row) => sum + row.sample, 0)).toBe(data.attack?.att);
    expect(data.setter.shares.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(1);
    expect(data.points.scoreMatches).toBe(true);
    const rallies = state.setHistory.reduce((sum, set) => sum + set.own + set.opponent, 0);
    expect(data.rotations.reduce((sum, row) => sum + row.total, 0)).toBe(rallies);
  });
});

describe('IDS-213 quick screen', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ALL = ['rotations', 'setting', 'theirs', 'positions', 'points', 'players', 'team'];
  const render = (state: GameState, set: number | null = null) => {
    const saved = JSON.stringify(Object.fromEntries(ALL.map((id) => [id, true])));
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'indoorstats_quick_blocks' ? saved : null) });
    return renderToStaticMarkup(
      createElement(QuickAnalysisView, {
        gameState: state,
        setFilter: set,
        onSetFilter: () => {},
        live: true,
        onDetail: () => {},
      }),
    );
  };
  const block = (html: string, id: string) =>
    html.split('data-block="').find((part) => part.startsWith(`${id}"`)) ?? '';

  it('renders every block of a scouted match', () => {
    const html = render(syntheticMatch({ scouted: true, points: 115 }));
    expect(html.match(/data-block=/g)).toHaveLength(12);
    for (const id of ['hitting', 'serving', 'setter', 'theirs', 'rotations', 'team']) {
      expect(block(html, id)).toMatch(/\d+%/);
    }
    expect(block(html, 'setter')).toContain('data-hint="# +"');
  });

  it('shows dashes instead of numbers before the first rally', () => {
    const html = render({ ...makeGame(), oppScout: true });
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
    expect(block(html, 'hitting')).toContain('–');
    expect(block(html, 'theirs')).toContain('–');
  });

  it('colors an error for the team that made it and names an untapped attacker', () => {
    const unknown: OppAttackEvent = {
      kind: 'oppAttack',
      id: 'unknown',
      set: 1,
      slot: null,
      num: '',
      cat: null,
      rot: null,
      code: 'err',
      timestamp: 1,
    };
    const events: MatchEvent[] = [unknown, { ...point('theirs', 'own'), reason: 'opp_attack_error' }];
    const html = render({ ...makeGame(events), oppScout: true }, 1);
    const history = block(html, 'history');
    expect(history).toContain('bg-secondary">E');
    expect(block(html, 'theirs')).toContain('Attacker unknown');
  });
});

describe('IDS-213 pause sheets', () => {
  const render = (kind: 'timeout' | 'setBreak', state: GameState, set: number) =>
    renderToStaticMarkup(
      createElement(PauseSheet, { kind, gameState: state, set, onAnalysis: () => {}, onLive: () => {} }),
    );
  const ids = (html: string) => [...html.matchAll(/data-block="(\w+)"/g)].map(([, id]) => id);

  it('shows fixed blocks and replaces those that need scouting', () => {
    for (const kind of ['timeout', 'setBreak'] as const) {
      for (const scouted of [true, false]) {
        const state = syntheticMatch({ scouted, points: 115 });
        expect(ids(render(kind, state, 2))).toEqual(pauseBlocks(kind, scouted));
      }
      expect(pauseBlocks(kind, false)).not.toContain('setter');
      expect(pauseBlocks(kind, false)).not.toContain('theirs');
    }
  });

  it('shows the running set in a timeout and the finished set plus sets won in the break', () => {
    const state = syntheticMatch({ scouted: true, points: 115 });
    const text = (html: string) => html.replace(/<[^>]+>/g, '|');
    const { own, opponent } = scoreForSet(state.events, 3);
    const timeout = text(render('timeout', state, 3));
    expect(timeout).toContain(`${own} : ${opponent}`);
    const second = state.setHistory[1];
    const setBreak = text(render('setBreak', state, 2));
    expect(setBreak).toContain(`Set 2, ${second.own}:${second.opponent}`);
    expect(setBreak).toContain(`${state.sets.own} : ${state.sets.opponent}`);
  });

  it('gives the hint for the next rotation only while a set is running', () => {
    const state = syntheticMatch({ scouted: true, points: 115 });
    expect(render('timeout', state, 3)).toContain('data-hint="# +"');
    expect(render('setBreak', state, 2)).not.toContain('data-hint="# +"');
  });

  it('covers the analysis only while a pause sheet is open', () => {
    const state = syntheticMatch({ scouted: false, points: 30 });
    const noop = () => {};
    const analysis = (pauseSheet: 'timeout' | null) =>
      renderToStaticMarkup(
        createElement(LiveAnalysis, {
          gameState: state,
          viewedState: state,
          matches: [],
          matchExists: true,
          preparationStep: null,
          reportMatchId: null,
          selectReportMatch: noop,
          analysisMode: 'quick',
          analysisSet: 1,
          setAnalysisSet: noop,
          betweenSets: false,
          lifecycleBlocked: false,
          handleExport: noop,
          deleteMatch: noop,
          newMatch: noop,
          pauseSheet,
          showAnalysis: noop,
          resumeTracking: noop,
        }),
      );
    expect(analysis('timeout')).toContain('data-pause="timeout"');
    expect(analysis('timeout')).not.toContain('data-quick-choose');
    expect(analysis(null)).toContain('data-quick-choose');
    expect(analysis(null)).not.toContain('data-pause');
  });
});
