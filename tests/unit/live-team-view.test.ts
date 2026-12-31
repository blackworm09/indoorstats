import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { appendWithLiberoRest, courtState } from '../../src/domain/lineup/court';
import { LiveTeamSheet } from '../../src/features/live/LiveTeamSheet';
import { LiberoPicker, type LiberoSetup } from '../../src/features/lineup/LiberoPicker';
import { ownBench, ownSubOptions, opponentBench, opponentTiles } from '../../src/features/live/liveTeamView';
import { oppCourt, type OppCourt } from '../../src/domain/lineup/opponentCourt';
import type { GameState } from '../../src/contracts/match';
import type { OpponentRosterPlayer } from '../../src/contracts/lineup';
import type { SubEvent } from '../../src/contracts/events';
import { applyOpponentEvent, changeLibero, undo } from '../../src/domain/match/matchEngine';
import { correctOpponentRoster } from '../../src/domain/roster/opponentRoster';
import { hasPlayerReference } from '../../src/domain/roster/roster';
import { correctRoster } from '../../src/domain/roster/matchRoster';
import { subTone, SubLimitNotice } from '../../src/features/live/SubCount';
import { legalSubsIn, returnFor, subsUsed } from '../../src/domain/lineup/substitutions';
import { MatchHeader } from '../../src/features/live/MatchHeader';
import { attack, makeGame, point } from '../fixtures/game';

// Synthetic match: six starters A–F, bench G, libero L replacing E (P5).
function game(events: GameState['events'] = []): GameState {
  const g = makeGame(events);
  g.players.push(
    { id: 'G', name: 'G', number: '7', role: 'outside' },
    { id: 'L', name: 'L', number: '9', role: 'libero' },
  );
  g.lineups![1] = { ...g.lineups![1], liberoId: 'L', liberoReplaces: ['E'] };
  return g;
}

const sub = (id: string, inId: string, outId: string): SubEvent => ({
  kind: 'sub',
  id,
  set: 1,
  inId,
  outId,
  counts: true,
  timestamp: 1000,
});

const oc = (over: Partial<OppCourt> = {}): OppCourt => ({
  has: true,
  posSlot: [0, 1, 2, 3, 4, 5],
  nums: ['1', '2', '3', '4', '5', '6'],
  roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
  libero: { mode: 'one', rec: '10', def: '', replaces: [5] },
  liberoNum: '10',
  liberoPos: 6,
  serving: 'own',
  rotation: 1,
  ...over,
});

const oppRoster: OpponentRosterPlayer[] = ['1', '2', '3', '4', '5', '6', '10', '12'].map((n) => ({
  id: `o${n}`,
  number: n,
  name: '',
  role: 'outside',
}));

describe('IDS-87 live team view', () => {
  it('own bench: libero on court counts as on court, the replaced player is on the bench', () => {
    const g = game();
    const court = courtState(g, 1);
    expect(court.display).toContain('L');
    expect(
      ownBench(g.players, court)
        .map((p) => p.id)
        .sort(),
    ).toEqual(['E', 'G']);
  });

  it('own bench follows real subs from the event log', () => {
    const g = game([point('p1', 'opponent'), sub('s1', 'G', 'B')]);
    const court = courtState(g, 1);
    expect(court.positions).toContain('G');
    expect(court.positions).not.toContain('B');
    expect(ownBench(g.players, court).map((p) => p.id)).toContain('B');
    expect(ownBench(g.players, court).map((p) => p.id)).not.toContain('G');
  });

  it('opponent tiles apply the active libero at its court position', () => {
    const tiles = opponentTiles(oc());
    expect(tiles).toHaveLength(6);
    expect(tiles.find((x) => x.pos === 6)).toEqual({ pos: 6, target: 'libero', num: '10', role: 'L' });
    expect(tiles.find((x) => x.pos === 1)).toEqual({ pos: 1, target: 0, num: '1', role: 'S' });
  });

  it('opponent tiles follow the slot mapping after rotation', () => {
    const tiles = opponentTiles(oc({ posSlot: [1, 2, 3, 4, 5, 0], liberoPos: null, liberoNum: '' }));
    expect(tiles.find((x) => x.pos === 1)).toMatchObject({ target: 1, num: '2', role: 'OH' });
    expect(tiles.find((x) => x.pos === 6)).toMatchObject({ target: 0, num: '1', role: 'S' });
  });

  it('opponent bench: numbers on court and the libero on court are excluded', () => {
    const bench = opponentBench(oppRoster, oc()).map((p) => p.number);
    expect(bench.sort()).toEqual(['12', '6']);
  });

  const render = (props: Partial<Parameters<typeof LiveTeamSheet>[0]>) => {
    const g = game();
    return renderToStaticMarkup(
      createElement(LiveTeamSheet, {
        team: 'own',
        onClose: () => {},
        onRoster: () => {},
        court: courtState(g, 1),
        players: g.players,
        roster: g.players,
        used: 0,
        limit: 6,
        rallyRunning: false,
        legalFor: () => ['G'],
        onSub: () => {},
        onLibero: () => {},
        returnFor: () => null,
        usedLiberos: new Set<string>(),
        suggestLibero: true,
        onFix: () => {},
        oppUsedLiberos: new Set<string>(),
        suggestOppLibero: true,
        legalOpp: () => ({ players: [], returning: null }),
        light: { rotation: null, onRotation: () => {}, doubleSwitch: null },
        onOppFix: () => {},
        oppOn: false,
        oc: oc(),
        onOppPick: () => {},
        onOppNumber: () => {},
        onOppLibero: () => {},
        onOppLiberoNumber: () => {},
        ...props,
      }),
    );
  };

  it('renders the own court and bench', () => {
    const html = render({});
    expect(html.match(/data-team-slot="/g)).toHaveLength(6);
    expect(html).toContain('data-team-bench');
  });

  it('opponent tab without opponent scouting shows a hint and no court', () => {
    const html = render({ team: 'opponent', oppOn: false });
    expect(html).toContain('data-team-opp-off');
    expect(html).not.toContain('data-team-opp-slot');
  });

  it('opponent tab with scouting shows six positions and the bench', () => {
    const html = render({ team: 'opponent', oppOn: true, oppRoster });
    expect(html.match(/data-team-opp-slot="/g)).toHaveLength(6);
    expect(html).toContain('data-team-bench');
  });

  it('shows one team only, with its roster button, libero section and no Home button', () => {
    for (const team of ['own', 'opponent'] as const) {
      const html = render({ team, oppOn: true, oppRoster });
      expect(html).toContain('data-team-roster');
      expect(html).toContain('data-team-libero');
      expect(html).not.toContain('data-team-tab');
      expect(html).not.toContain('Home');
    }
  });

  it('sorts both benches by jersey number as numbers', () => {
    const g = game();
    g.players.push(
      { id: 'H', name: 'H', number: '12', role: 'outside' },
      { id: 'I', name: 'I', number: '8', role: 'outside' },
    );
    expect(ownBench(g.players, courtState(g, 1)).map((p) => p.number)).toEqual(['5', '7', '8', '12']);
    expect(opponentBench([...oppRoster].reverse(), oc()).map((p) => p.number)).toEqual(['6', '12']);
  });
});

describe('sub count', () => {
  it('is yellow from two left and red when none is left', () => {
    expect([0, 5, 6, 7, 8, 9].map((used) => subTone(used, 8))).toEqual([
      'normal',
      'normal',
      'low',
      'low',
      'full',
      'full',
    ]);
    expect([7, 8, 9, 10].map((used) => subTone(used, 10))).toEqual(['normal', 'low', 'low', 'full']);
  });

  // IDS-180 SUB-LIMIT-R1: the limit warns, it never stops recording what happened on court.
  it('warns at and above the limit, not before', () => {
    const notice = (used: number, limit = 8) => renderToStaticMarkup(createElement(SubLimitNotice, { used, limit }));
    expect(notice(7)).toBe('');
    expect(notice(8)).toContain('Sub limit reached.');
    expect(notice(9)).toContain('9 of 8');
    expect(notice(7, 6)).toContain('7 of 6');
  });

  it('still offers legal subs above the limit, and only legal ones', () => {
    const g = { ...game([sub('s1', 'G', 'A'), point('p1', 'own'), sub('s2', 'A', 'G')]), subLimit: 1 };
    const court = courtState(g, 1);
    const options = (outId: string) =>
      ownSubOptions({
        court,
        roster: g.players,
        outId,
        legalFor: (id) => legalSubsIn(g, 1, id, court.positions),
        returnFor: (id) => returnFor(g, 1, id),
      }).eligible;
    expect(subsUsed(g.events, 1)).toBe(2);
    expect(options('A')).toEqual([]); // out and back once: finished for this set
    expect(options('B')).toEqual([]); // G has already played
    g.players.push({ id: 'H', name: 'H', number: '12', role: 'outside' });
    expect(options('B')).toEqual(['H']);
  });
});

// Refs: IDS-87. An injured libero: nominate another player in the match roster, then choose her in the team view.
describe('new libero during a set', () => {
  const nominate = (g: GameState, id: string) =>
    correctRoster(
      g,
      g.players.map((p) => (p.id === id ? { ...p, role: 'libero' as const } : p)),
    );
  const setLibero = (g: GameState, liberoId: string, libero2Id: string | null) =>
    changeLibero(
      g,
      1,
      g.players,
      courtState(g, 1),
      { liberoId, libero2Id, replaces: ['E'] },
      { id: 'l1', timestamp: 1 },
    );

  it('takes a starter who was subbed out, and she cannot come back as a regular player', () => {
    const g = game([point('p1', 'opponent'), sub('s1', 'G', 'A')]);
    const next = nominate(g, 'A')!;
    expect(next).not.toBeNull();
    const played = setLibero(next, 'A', null)!;
    const court = courtState(played, 1);
    expect(court.liberoIds).toEqual(['A']);
    expect(court.display).toContain('A');
    expect(legalSubsIn(next, 1, 'G', court.positions)).toEqual([]);
    expect(legalSubsIn(g, 1, 'G', courtState(g, 1).positions)).toEqual(['A']);
  });

  it('replaces either of two liberos', () => {
    const g = game([point('p1', 'opponent')]);
    g.players.push({ id: 'M', name: 'M', number: '11', role: 'libero' });
    g.lineups![1] = { ...g.lineups![1], libero2Id: 'M' };
    const next = nominate(g, 'G')!;
    expect(courtState(setLibero(next, 'G', 'M')!, 1).liberoIds).toEqual(['G', 'M']);
    expect(courtState(setLibero(next, 'L', 'G')!, 1).liberoIds).toEqual(['L', 'G']);
  });

  it('still refuses players on court and the one the libero stands in for', () => {
    const g = game([point('p1', 'opponent'), sub('s1', 'G', 'A')]);
    expect(nominate(g, 'G')).toBeNull();
    expect(nominate(g, 'E')).toBeNull();
  });
});

describe('IDS-180 header', () => {
  it('has no separate Team button, both teams open beside the score', () => {
    const noop = () => {};
    const html = renderToStaticMarkup(
      createElement(MatchHeader, {
        view: 'track',
        gameState: game(),
        headerScore: { own: 0, opponent: 0 },
        analysisMode: 'quick',
        analysisSet: null,
        matchExists: true,
        matchOver: false,
        needsOpponentLineup: false,
        pauseHome: noop,
        resumeTracking: noop,
        showAnalysis: noop,
        handleUndo: noop,
        redoLast: noop,
        canRedo: false,
        timeoutsUsed: () => 0,
        callTimeout: noop,
        openTeam: noop,
      }),
    );
    expect(html).not.toContain('data-nav="team"');
    expect(html).toContain('data-open-team="own"');
    expect(html).toContain('data-open-team="opponent"');
  });
});

describe('libero change during a set', () => {
  const change = (g: GameState, next: { liberoId: string | null; libero2Id: string | null; replaces: string[] }) =>
    changeLibero(g, 1, g.players, courtState(g, 1), next, { id: 'l1', timestamp: 2000 });

  it('applies from now on, keeps subs at zero and can be undone', () => {
    // Opponent serves first: no rotation after their point, libero L covers E at P5.
    const g = game([point('p1', 'opponent')]);
    const next = change(g, { liberoId: 'L', libero2Id: null, replaces: ['F'] })!;
    // She already stood in for E in the last rally, so she sits out one before standing in for F (FIVB 19.3.2.1).
    expect(courtState(next, 1)).toMatchObject({
      display: ['A', 'B', 'C', 'D', 'E', 'F'],
      liberoRests: true,
      covered: 'F',
    });
    expect(courtState({ ...next, events: [...next.events, point('p2', 'opponent')] }, 1).display).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
      'L',
    ]);
    expect(courtState(next, 1, 1).display).toEqual(['A', 'B', 'C', 'D', 'L', 'F']); // the past is unchanged
    expect(subsUsed(next.events, 1)).toBe(0);
    expect(next.lineups).toEqual(g.lineups);
    expect((undo(next) as GameState).events).toEqual(g.events);
  });

  it('can turn the libero off, and two liberos follow the serve', () => {
    const g = game([point('p1', 'opponent')]);
    g.players.push({ id: 'M', name: 'M', number: '10', role: 'libero' });
    const off = change(g, { liberoId: null, libero2Id: null, replaces: [] })!;
    expect(courtState(off, 1).display).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    const two = change(g, { liberoId: 'L', libero2Id: 'M', replaces: ['E'] })!;
    expect(courtState(two, 1).display[4]).toBe('L');
    // Side-out rotates E from P5 to P4 (front row): no libero until she is back.
    const serving = { ...two, events: [...two.events, point('p2', 'own')] };
    expect(courtState(serving, 1).liberoId).toBe('M');
    expect(hasPlayerReference(two, 'M')).toBe(true);
  });

  it('rejects impossible setups and changes during a rally', () => {
    const g = game([point('p1', 'opponent')]);
    expect(change(g, { liberoId: 'G', libero2Id: null, replaces: ['E'] })).toBeNull();
    expect(change(g, { liberoId: 'L', libero2Id: 'L', replaces: ['E'] })).toBeNull();
    expect(change(g, { liberoId: 'L', libero2Id: null, replaces: [] })).toBeNull();
    expect(change(g, { liberoId: 'L', libero2Id: null, replaces: ['G'] })).toBeNull();
    g.pending = {
      id: 'r',
      set: 1,
      servingTeam: 'opponent',
      step: 'our_attack',
      actions: [attack('a', 'play')],
      history: [],
    };
    expect(change(g, { liberoId: 'L', libero2Id: null, replaces: ['F'] })).toBeNull();
  });
});

describe('sub for the player under the libero', () => {
  const sub11 = (g: GameState) => appendWithLiberoRest(g, sub('s1', 'G', 'E'));
  const after = (g: GameState, ...events: GameState['events']) =>
    courtState({ ...g, events: [...g.events, ...events] }, 1);

  it('puts the new player on court for one rally, then the libero stands in for her', () => {
    const g = sub11(game([point('p1', 'opponent')]));
    expect(courtState(g, 1)).toMatchObject({
      display: ['A', 'B', 'C', 'D', 'G', 'F'],
      liberoRests: true,
      covered: 'G',
    });
    expect(subsUsed(g.events, 1)).toBe(1);
    expect(after(g, point('p2', 'opponent')).display).toEqual(['A', 'B', 'C', 'D', 'L', 'F']);
  });

  it('keeps resting after another sub in the same interruption, but not for an undone libero change', () => {
    const g = sub11(game([point('p1', 'opponent')]));
    g.players.push({ id: 'H', name: 'H', number: '12', role: 'outside' });
    expect(courtState(appendWithLiberoRest(g, sub('s2', 'H', 'A')), 1).liberoRests).toBe(true);
    const start = game([point('p1', 'opponent')]);
    const to = (state: GameState, id: string, replaces: string[]) =>
      changeLibero(
        state,
        1,
        state.players,
        courtState(state, 1),
        { liberoId: 'L', libero2Id: null, replaces },
        { id, timestamp: 2000 },
      )!;
    expect(courtState(to(to(start, 'a', ['F']), 'b', ['E']), 1)).toMatchObject({
      liberoRests: false,
      display: ['A', 'B', 'C', 'D', 'L', 'F'],
    });
  });

  it('does not rest when she was not on court in the last rally', () => {
    // Before the first point nobody has been replaced in a rally yet.
    expect(courtState(sub11(game()), 1)).toMatchObject({ liberoRests: false, display: ['A', 'B', 'C', 'D', 'L', 'F'] });
  });

  it('follows the same rule for the opponent', () => {
    const roster: OpponentRosterPlayer[] = [
      ...['1', '2', '3', '4', '5', '6', '12'].map((n) => ({
        id: `o${n}`,
        number: n,
        name: '',
        role: 'outside' as const,
      })),
      { id: 'o10', number: '10', name: '', role: 'libero' },
    ];
    const g: GameState = {
      ...game([point('p1', 'own')]),
      oppScout: true,
      oppRoster: roster,
      oppLineups: {
        1: {
          nums: ['1', '2', '3', '4', '5', '6'],
          roles: ['OH', 'OH', 'OH', 'OH', 'OH', 'OH'],
          capture: { kind: 'start' },
          libero: { mode: 'one', rec: '10', def: '', replaces: [5] },
        },
      },
    };
    expect(oppCourt(g, 1)).toMatchObject({ liberoPos: 6, covered: 5 });
    const next = applyOpponentEvent(g, {
      kind: 'oppSub',
      id: 'x',
      set: 1,
      slot: 5,
      num: '12',
      role: 'OH',
      timestamp: 2000,
    });
    expect(oppCourt(next, 1)).toMatchObject({ liberoPos: null, liberoRests: true });
    expect(oppCourt({ ...next, events: [...next.events, point('p2', 'own')] }, 1)).toMatchObject({
      liberoPos: 6,
      liberoRests: false,
    });
  });
});

describe('opponent roster correction during a match', () => {
  const hit = (num: string, slot: number) => ({
    kind: 'oppAttack' as const,
    id: `h${num}`,
    set: 1,
    slot,
    num,
    cat: 'OH' as const,
    rot: 1,
    code: 'kill' as const,
    timestamp: 1000,
  });
  const g = (): GameState => ({
    ...game([hit('1', 0), hit('2', 1)]),
    oppScout: true,
    oppRoster,
    oppLineups: {
      1: {
        nums: ['1', '2', '3', '4', '5', '6'],
        roles: ['OH', 'OH', 'OH', 'OH', 'OH', 'OH'],
        capture: { kind: 'start' },
        libero: { mode: 'none', rec: '', def: '', replaces: [] },
      },
    },
  });
  const correct = (state: GameState, next: OpponentRosterPlayer[]) =>
    correctOpponentRoster(state, next, oppCourt(state, 1));
  const edit = (id: string, values: Partial<OpponentRosterPlayer>) =>
    oppRoster.map((p) => (p.id === id ? { ...p, ...values } : p));

  it('adds a forgotten player and fixes a name', () => {
    const next = correct(g(), [
      ...edit('o1', { name: ' Synthetic ' }),
      { id: 'new', number: '14', name: '', role: 'middle' },
    ]);
    expect(next?.oppRoster).toHaveLength(9);
    expect(next?.oppRoster?.[0].name).toBe('Synthetic');
  });

  it('carries a new number and role over to lineup and recorded actions', () => {
    const next = correct(g(), edit('o1', { number: '31', role: 'middle' }))!;
    expect(oppCourt(next, 1)).toMatchObject({
      nums: ['31', '2', '3', '4', '5', '6'],
      roles: ['MB', 'OH', 'OH', 'OH', 'OH', 'OH'],
    });
    expect(next.events.map((e) => e.kind === 'oppAttack' && e.num)).toEqual(['31', '2']);
  });

  it('keeps every action with its player when two trade numbers', () => {
    const next = correct(
      g(),
      oppRoster.map((p) => (p.id === 'o1' ? { ...p, number: '2' } : p.id === 'o2' ? { ...p, number: '1' } : p)),
    )!;
    expect(next.events.map((e) => e.kind === 'oppAttack' && [e.id, e.num])).toEqual([
      ['h1', '2'],
      ['h2', '1'],
    ]);
    expect(oppCourt(next, 1).nums.slice(0, 2)).toEqual(['2', '1']);
  });

  it('deletes bench players, but nobody on court, and rejects duplicate numbers', () => {
    expect(
      correct(
        g(),
        oppRoster.filter((p) => p.id !== 'o12'),
      )?.oppRoster,
    ).toHaveLength(7);
    expect(
      correct(
        g(),
        oppRoster.filter((p) => p.id !== 'o2'),
      ),
    ).toBeNull();
    expect(correct(g(), edit('o2', { role: 'libero' }))).toBeNull();
    expect(correct(g(), edit('o2', { number: '12' }))).toBeNull();
  });
});

describe('libero preselection without a libero in the lineup', () => {
  const html = (numbers: string[], current: LiberoSetup = { mode: 'none', rec: '', def: '' }) =>
    renderToStaticMarkup(
      createElement(LiberoPicker, {
        team: 'own',
        current,
        choices: numbers.map((number) => ({ key: number, number, name: '' })),
        suggest: true,
        targets: [],
        replaces: ['x'],
        toggleTarget: (r: string[]) => r,
        onApply: () => {},
      }),
    );
  const pressed = (markup: string) =>
    [...markup.matchAll(/<button[^>]*aria-pressed="true"[^>]*>/g)].map(
      (m) => m[0].match(/data-lib[^=]*="([^"]*)"/)?.[1],
    );

  it('follows the number of liberos in the match roster, but puts nobody on court', () => {
    expect(pressed(html(['7', '12']))).toEqual(['two']);
    expect(pressed(html(['7', '12', '14']))).toEqual(['two']);
    expect(pressed(html(['7']))).toEqual(['one']);
    expect(html([])).toContain('No libero in roster.');
  });

  it('preselects nothing after the libero was removed in this set', () => {
    const removed = renderToStaticMarkup(
      createElement(LiberoPicker, {
        team: 'own',
        suggest: false,
        current: { mode: 'none', rec: '', def: '' },
        choices: ['7', '12'].map((number) => ({ key: number, number, name: '' })),
        targets: [],
        replaces: ['x'],
        toggleTarget: (r: string[]) => r,
        onApply: () => {},
      }),
    );
    expect(pressed(removed)).toEqual([]);
  });

  it('shows what is really played once a libero is set', () => {
    expect(pressed(html(['7', '12'], { mode: 'one', rec: '7', def: '' }))).toEqual(['one', '7']);
  });
});
