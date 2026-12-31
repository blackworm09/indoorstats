import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SetBreak } from '../../src/features/setBreak/SetBreak';
import { isSame, ownSix, place, withRoster } from '../../src/features/setBreak/six';
import type { GameState, Player, SetLineup } from '../../src/types';
import { syntheticMatch } from '../fixtures/syntheticMatch';

// IDS-195: a position corrected in the roster while the lineup is open.
const player = (id: string, role: Player['role']): Player => ({ id, name: id, number: id, role });
const before = [
  player('1', 'setter'),
  player('2', 'outside'),
  player('3', 'middle'),
  player('4', 'opposite'),
  player('5', 'outside'),
  player('6', 'opposite'),
  player('8', 'libero'),
];
// #6 was entered as opposite, she plays middle.
const after = before.map((p) => (p.id === '6' ? { ...p, role: 'middle' as const } : p));
const lineup: SetLineup = {
  positions: ['1', '2', '3', '4', '5', '6'],
  liberoId: '8',
  libero2Id: null,
  liberoReplaces: ['3'],
  firstServe: 'own',
};

describe('IDS-195 roster correction while the lineup is open', () => {
  it('keeps an untouched lineup equal to the stored one with the new role', () => {
    const opened = ownSix(lineup, before);
    const stored = ownSix(lineup, after);
    expect(isSame(opened, stored)).toBe(false); // the cause: the open lineup kept the old role
    const current = withRoster(opened, stored, after);
    expect(current.roles[5]).toBe('MB');
    expect(isSame(current, stored)).toBe(true);
  });

  it('gives an edited lineup the new role and keeps what was entered', () => {
    const edited = place(ownSix(lineup, before), 0, { id: '2', role: 'outside' }); // #1 and #2 trade places
    const current = withRoster(edited, ownSix(lineup, after), after);
    expect(current.ids).toEqual(edited.ids);
    expect(current.roles[5]).toBe('MB');
  });
});

describe('IDS-195 set break without opponent scouting', () => {
  const afterSet = (): GameState => {
    for (let points = 38; points < 70; points++) {
      const state = syntheticMatch({ scouted: false, points });
      if (state.setHistory.length === 1) return state;
    }
    throw new Error('No finished set');
  };
  const render = (state: GameState) =>
    renderToStaticMarkup(
      createElement(SetBreak, {
        state,
        initial: { side: 'opponent' },
        onSaveOwn: () => true,
        onSaveOpponent: () => true,
        onSaveOpponentStart: () => true,
        onSaveOpponentRoster: () => true,
        onRoster: () => {},
        onStart: () => {},
        onReopen: () => {},
        report: { onExport: () => {}, onReset: () => {}, resetDisabled: false },
      }),
    );

  it('keeps a complete lineup that was not kept yet on the same screen', () => {
    const html = render(afterSet());
    expect(html).toContain('Not confirmed');
    expect(html).toContain('data-lineup-confirm');
    expect(html).not.toContain('data-start-set');
  });

  it('names an incomplete lineup as the reason Start set is missing', () => {
    const state = afterSet();
    const gap = { ...state.lineups[1], positions: [null, ...state.lineups[1].positions.slice(1)] };
    const html = render({ ...state, lineups: { ...state.lineups, 1: gap } });
    expect(html).toContain('data-lineup-missing');
    expect(html).toContain('data-next-lineup');
    expect(html).not.toContain('data-sheet-unconfirmed');
    expect(html).not.toContain('data-lineup-confirm');
    expect(html).not.toContain('data-start-set');
  });

  it('offers Start set once our lineup is confirmed', () => {
    const state = afterSet();
    const html = render({ ...state, lineups: { ...state.lineups, 2: { ...state.lineups[1], firstServe: 'own' } } });
    expect(html).toContain('data-start-set');
    expect(html).not.toContain('data-lineup-confirm');
    expect(html).not.toContain('data-sheet-unconfirmed');
  });
});
