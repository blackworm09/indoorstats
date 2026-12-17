import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { courtState } from '../../src/court';
import { LiveTeamSheet } from '../../src/LiveTeamSheet';
import { ownBench, opponentBench, opponentTiles } from '../../src/liveTeamView';
import type { OppCourt } from '../../src/opp';
import type { GameState, OpponentRosterPlayer, SubEvent } from '../../src/types';
import { makeGame, point } from '../fixtures/game';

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

const sub = (id: string, inId: string, outId: string): SubEvent =>
  ({ kind: 'sub', id, set: 1, inId, outId, counts: true, timestamp: 1000 });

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

const oppRoster: OpponentRosterPlayer[] = ['1', '2', '3', '4', '5', '6', '10', '12']
  .map(n => ({ id: `o${n}`, number: n, name: '', role: 'outside' }));

describe('IDS-87 live team view', () => {
  it('own bench: libero on court counts as on court, the replaced player is on the bench', () => {
    const g = game();
    const court = courtState(g, 1);
    expect(court.display).toContain('L');
    expect(ownBench(g.players, court).map(p => p.id).sort()).toEqual(['E', 'G']);
  });

  it('own bench follows real subs from the event log', () => {
    const g = game([point('p1', 'opponent'), sub('s1', 'G', 'B')]);
    const court = courtState(g, 1);
    expect(court.positions).toContain('G');
    expect(court.positions).not.toContain('B');
    expect(ownBench(g.players, court).map(p => p.id)).toContain('B');
    expect(ownBench(g.players, court).map(p => p.id)).not.toContain('G');
  });

  it('opponent tiles apply the active libero at its court position', () => {
    const tiles = opponentTiles(oc());
    expect(tiles).toHaveLength(6);
    expect(tiles.find(x => x.pos === 6)).toEqual({ pos: 6, target: 'libero', num: '10', role: 'L' });
    expect(tiles.find(x => x.pos === 1)).toEqual({ pos: 1, target: 0, num: '1', role: 'S' });
  });

  it('opponent tiles follow the slot mapping after rotation', () => {
    const tiles = opponentTiles(oc({ posSlot: [1, 2, 3, 4, 5, 0], liberoPos: null, liberoNum: '' }));
    expect(tiles.find(x => x.pos === 1)).toMatchObject({ target: 1, num: '2', role: 'OH' });
    expect(tiles.find(x => x.pos === 6)).toMatchObject({ target: 0, num: '1', role: 'S' });
  });

  it('opponent bench: numbers on court and the libero on court are excluded', () => {
    const bench = opponentBench(oppRoster, oc()).map(p => p.number);
    expect(bench.sort()).toEqual(['12', '6']);
  });

  const render = (props: Partial<Parameters<typeof LiveTeamSheet>[0]>) => {
    const g = game();
    return renderToStaticMarkup(createElement(LiveTeamSheet, {
      team: 'own', onTeam: () => {}, onClose: () => {},
      court: courtState(g, 1), players: g.players, roster: g.players, used: 0, limit: 6, rallyRunning: false,
      onOwnPlayer: () => {}, oppOn: false, oc: oc(), onOppTarget: () => {},
      ...props,
    }));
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
});
