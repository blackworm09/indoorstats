import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { attackLayout } from '../../src/domain/rally/attackOrder';
import { courtState } from '../../src/domain/lineup/court';
import { freshRally } from '../../src/domain/rally/rallyEngine';
import { OppCourtTiles } from '../../src/features/live/OpponentLiveViews';
import type { OppCourt } from '../../src/domain/lineup/opponentCourt';
import { CourtBar, courtChipClass, courtTileClass, CourtTileText } from '../../src/features/live/LiveCourtParts';
import RallyView from '../../src/features/live/RallyView';
import type { GameState } from '../../src/contracts/match';
import type { RallyStep } from '../../src/contracts/events';
import type { Role, TeamSide } from '../../src/contracts/lineup';
import { makeGame } from '../fixtures/game';

// Expected pictures are written out by hand from IDS-132 (ATTACK-ORDER-R1 V1), not derived from the code.
// Synthetic 5-1: S1, OH2, MB3, OPP4, OH5, MB6 in rotation order, libero 9 replaces the back-row middle.
const ROLES: Role[] = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle'];
const SHORT = ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'] as const;
// P1..P6 as jersey numbers when the setter is at Pn
const AT: Record<number, number[]> = {
  1: [1, 2, 3, 4, 5, 6],
  2: [6, 1, 2, 3, 4, 5],
  3: [5, 6, 1, 2, 3, 4],
  4: [4, 5, 6, 1, 2, 3],
  5: [3, 4, 5, 6, 1, 2],
  6: [2, 3, 4, 5, 6, 1],
};
// front left-middle-right, back left-middle-right
const RECEIVING: Record<number, string[]> = {
  1: ['2', '3', '4', '9', '5', '1'],
  2: ['2', '3', '1', '9', '5', '4'],
  3: ['2', '6', '1', '9', '5', '4'],
  4: ['5', '6', '1', '9', '2', '4'],
  5: ['5', '6', '4', '9', '2', '1'],
  6: ['5', '3', '4', '9', '2', '1'],
};
// The middle at P1 serves herself (setter at P2 and P5): no libero on court, she stands back left
const SERVING: Record<number, string[]> = {
  ...RECEIVING,
  2: ['2', '3', '1', '6', '5', '4'],
  5: ['5', '6', '4', '3', '2', '1'],
};
const ROTATIONS = [1, 2, 3, 4, 5, 6];

function ownGame(rotation: number, serve: TeamSide, libero = true): GameState {
  const g = makeGame();
  g.players = ROLES.map((role, i) => ({ id: `p${i + 1}`, name: '', number: String(i + 1), role }));
  g.players.push({ id: 'p9', name: '', number: '9', role: 'libero' });
  g.lineups![1] = {
    positions: AT[rotation].map((n) => `p${n}`),
    firstServe: serve,
    liberoId: libero ? 'p9' : null,
    liberoReplaces: libero ? ['p3', 'p6'] : [],
  };
  return g;
}

function ownMarkup(g: GameState, step: RallyStep): string {
  const pending = { ...freshRally(g.lineups![1].firstServe!, 1, 'r1'), step };
  const noop = () => {};
  return renderToStaticMarkup(
    createElement(RallyView, {
      gameState: { ...g, pending },
      court: courtState(g, 1),
      setPending: noop,
      commitRally: noop,
      onSub: noop,
      onBack: noop,
      canBack: false,
      onRotate: noop,
      onOpenLineup: noop,
      onFirstServe: noop,
      onOppEvent: noop,
      onOpenOppLineup: noop,
    } as unknown as Parameters<typeof RallyView>[0]),
  );
}
const jerseys = (html: string) => [...html.matchAll(/data-jersey[^>]*>([^<]*)</g)].map((m) => m[1]);
const positionLabels = (html: string) => [...html.matchAll(/>P(?:<!-- -->)?([1-6])</g)].map((m) => Number(m[1]));

function oppMarkup(rotation: number, receiving: boolean, over: Partial<OppCourt> = {}): string {
  const posSlot = AT[rotation].map((n) => n - 1);
  const back = [0, 5, 4].find((idx) => SHORT[posSlot[idx]] === 'MB')!;
  const c: OppCourt = {
    has: true,
    posSlot,
    nums: ['1', '2', '3', '4', '5', '6'],
    roles: [...SHORT],
    rotation,
    serving: 'own',
    libero: { mode: 'one', rec: '9', def: '', replaces: [2, 5] },
    liberoNum: '9',
    liberoPos: back + 1,
    ...over,
  };
  return renderToStaticMarkup(
    createElement(OppCourtTiles, {
      state: makeGame(),
      setNum: 1,
      c,
      receiving,
      selected: null,
      onSelect: () => {},
      onLong: () => {},
    }),
  );
}
const oppNums = (html: string) => [...html.matchAll(/data-opp-num="([^"]*)"/g)].map((m) => m[1]);

describe('IDS-132 attack order: rule', () => {
  it('keeps the rotation order for a row that does not fit, and orders the other row', () => {
    // Front: two setting players (P2 S, P4 OPP); back is regular
    expect(attackLayout(['MB', 'S', 'MB', 'OPP', 'S', 'OH'])).toEqual([
      [4, 3, 2],
      [1, 6, 5],
    ]);
    // Back: libero for an outside while the middle stays on court
    expect(attackLayout(['S', 'OH', 'MB', 'OPP', 'L', 'MB'])).toEqual([
      [2, 3, 4],
      [5, 6, 1],
    ]);
  });

  it('keeps the rotation order when roles are missing', () => {
    expect(attackLayout([null, null, null, null, null, null])).toEqual([
      [4, 3, 2],
      [5, 6, 1],
    ]);
    expect(attackLayout(['S', null, 'MB', 'OPP', 'OH', 'L'])).toEqual([
      [4, 3, 2],
      [6, 5, 1],
    ]);
  });
});

describe('IDS-132 attack order: our court', () => {
  it.each(ROTATIONS)('our attack after reception, setter at P%i', (r) => {
    const html = ownMarkup(ownGame(r, 'opponent'), 'our_attack');
    expect(jerseys(html)).toEqual(RECEIVING[r]);
    expect(positionLabels(html)).toEqual([]);
  });

  it.each(ROTATIONS)('our attack after our serve, setter at P%i', (r) => {
    expect(jerseys(ownMarkup(ownGame(r, 'own'), 'our_attack'))).toEqual(SERVING[r]);
  });

  it('without a libero the back-row middle stands back left', () => {
    expect(jerseys(ownMarkup(ownGame(1, 'opponent', false), 'our_attack'))).toEqual(['2', '3', '4', '6', '5', '1']);
  });

  it.each(['opp_serve', 'our_serve', 'opp_attack'] as RallyStep[])(
    '%s keeps the rotation order and its labels',
    (step) => {
      const html = ownMarkup(ownGame(1, 'opponent'), step);
      expect(jerseys(html)).toEqual(['4', '3', '2', '5', '9', '1']);
      expect(positionLabels(html)).toEqual([4, 3, 2, 5, 6, 1]);
    },
  );

  it('keeps the attack eligibility: libero and back-row setter stay dimmed', () => {
    const html = ownMarkup(ownGame(1, 'opponent'), 'our_attack');
    expect([...html.matchAll(/data-dim="(\d)"/g)].map((m) => m[1])).toEqual(['0', '0', '0', '1', '0', '1']);
  });
});

describe('IDS-132 attack order: their court', () => {
  it.each(ROTATIONS)('their attack, setter at P%i', (r) => {
    const html = oppMarkup(r, false);
    expect(oppNums(html)).toEqual(RECEIVING[r]);
    expect(positionLabels(html)).toEqual([]);
  });

  it('without a libero on court their back-row middle stands back left', () => {
    expect(oppNums(oppMarkup(2, false, { liberoPos: null }))).toEqual(['2', '3', '1', '6', '5', '4']);
  });

  it('every tile keeps its own lineup slot, so taps reach the same player', () => {
    const html = oppMarkup(4, false, { liberoPos: null });
    const pairs = [...html.matchAll(/data-opp-slot="(\d)"[^>]*data-opp-num="(\d)"/g)].map((m) => [
      Number(m[1]) + 1,
      Number(m[2]),
    ]);
    expect(pairs).toHaveLength(6);
    for (const [slot, num] of pairs) expect(slot).toBe(num);
  });

  it('their pass keeps the rotation order and its labels', () => {
    const html = oppMarkup(1, true);
    expect(oppNums(html)).toEqual(['4', '3', '2', '5', '9', '1']);
    expect(positionLabels(html)).toEqual([4, 3, 2, 5, 6, 1]);
  });
});

describe('IDS-132 shared court design', () => {
  // Same markup for both teams once the team accent is neutral
  const neutral = (html: string) => html.replace(/(primary|secondary)/g, 'team');
  const classes = (html: string) => [...neutral(html).matchAll(/class="([^"]*)"/g)].map((m) => m[1]);
  const bar = (team: TeamSide) =>
    renderToStaticMarkup(
      createElement(CourtBar, {
        team,
        rotation: 'R1',
        onRotate: () => {},
        onLineup: () => {},
      }),
    );

  it('rotation bar: same buttons, frames and type sizes, own orange and opponent purple', () => {
    const ownClasses = classes(bar('own'));
    const opponentClasses = classes(bar('opponent'));
    // IDS-138: the same compact controls are anchored to opposite edges.
    expect(ownClasses[0]).toContain('justify-start');
    expect(opponentClasses[0]).toContain('justify-end');
    expect(ownClasses[0].replace('justify-start', 'justify-end')).toBe(opponentClasses[0]);
    expect(ownClasses.slice(1)).toEqual(opponentClasses.slice(1));
    expect(bar('own')).toContain('border-primary/50');
    expect(bar('own')).not.toContain('secondary');
    expect(bar('opponent')).toContain('border-secondary/50');
    expect(bar('opponent')).not.toContain('primary');
    expect(neutral(courtChipClass('own'))).toBe(neutral(courtChipClass('opponent')));
  });

  it('tiles: same size, frame and text in every state', () => {
    for (const bits of Array.from({ length: 32 }, (_, i) => i)) {
      const state = {
        selected: !!(bits & 1),
        libero: !!(bits & 2),
        expected: !!(bits & 4),
        receiving: !!(bits & 8),
        dimmed: !!(bits & 16),
      };
      expect(neutral(courtTileClass({ team: 'own', ...state }))).toBe(
        neutral(courtTileClass({ team: 'opponent', ...state })),
      );
    }
    for (const selected of [false, true]) {
      const text = (team: TeamSide) =>
        renderToStaticMarkup(
          createElement(CourtTileText, { team, pos: 1, main: '7', isNumber: true, playerRole: 'OH', selected }),
        );
      expect(classes(text('own'))).toEqual(classes(text('opponent')));
    }
  });

  it('greyed-out libero keeps a full-strength gray dashed frame for both teams', () => {
    for (const team of ['own', 'opponent'] as const) {
      const cls = courtTileClass({
        team,
        selected: false,
        libero: true,
        expected: false,
        receiving: false,
        dimmed: true,
      }).split(/\s+/);
      expect(cls).toEqual(expect.arrayContaining(['border-dashed', 'border-mute', '[&>*]:opacity-35']));
      expect(cls).not.toContain('opacity-35');
      expect(cls.filter((name) => /primary|secondary/.test(name))).toEqual([]);
    }
  });

  it('both live courts use the shared tiles, back-row outside is labelled like ours', () => {
    const own = ownMarkup(ownGame(1, 'opponent'), 'our_attack');
    const opp = oppMarkup(1, false);
    const tile = (html: string, attr: string) =>
      [...html.matchAll(new RegExp(`<button[^>]*${attr}[^>]*>`, 'g'))].map((m) =>
        neutral(m[0].match(/class="([^"]*)"/)![1])
          .replace(' opacity-35', '')
          .trim(),
      );
    expect(tile(own, 'data-slot=')).toHaveLength(6);
    expect(tile(own, 'data-slot=')).toEqual(tile(opp, 'data-opp-slot='));
    expect(opp).not.toContain('PIPE');
  });
});
