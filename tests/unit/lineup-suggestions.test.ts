import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OppLineupSheet } from '../../src/OppViews';
import { suggestStartingRoles } from '../../src/lineupSuggestions';
import { emptyOppLineup } from '../../src/opp';
import type { OppRole, OpponentRosterPlayer } from '../../src/types';

type Anchor = OppRole | undefined;
const options = (positions: Anchor[], slot: number) => suggestStartingRoles(positions, slot).sort();
const roster: OpponentRosterPlayer[] = [
  { id: 'outside', number: '1', name: '', role: 'outside' },
  { id: 'middle', number: '2', name: '', role: 'middle' },
  { id: 'setter', number: '3', name: '', role: 'setter' },
  { id: 'opposite', number: '4', name: '', role: 'opposite' },
];

describe('IDS-146 A3.2 starting lineup suggestions', () => {
  it.each([0, 1, 2, 3, 4, 5])('follows all positions from an OH anchor at P%i (zero-based)', first => {
    const positions = Array<Anchor>(6).fill(undefined);
    expect(options(positions, first)).toEqual(['S']);
    positions[first] = 'OH';
    const sequence = [['MB'], ['OPP', 'S'], ['OH'], ['MB'], ['OPP', 'S']];
    expect(sequence.map((_, i) => options(positions, (first + i + 1) % 6))).toEqual(sequence);
  });

  it.each([['OPP', 'S'], ['S', 'OPP']] as const)('resolves %s to the opposing %s after the ambiguous slot is filled', (picked, counterpart) => {
    const positions: Anchor[] = ['OH', 'MB', undefined, 'OH', 'MB', undefined];
    expect(options(positions, 2)).toEqual(['OPP', 'S']);
    positions[2] = picked;
    expect(options(positions, 5)).toEqual([counterpart]);
    expect(options(positions, 2)).toEqual(['OPP', 'S']);
  });

  it.each([
    ['MB', ['OPP', 'S'], ['OH']],
    ['S', ['OH'], ['MB']],
    ['OPP', ['OH'], ['MB']],
  ] as const)('continues from %s as the first role', (first, next, third) => {
    const positions: Anchor[] = [undefined, undefined, first, undefined, undefined, undefined];
    expect(options(positions, 3)).toEqual(next);
    expect(options(positions, 4)).toEqual(third);
  });

  it('omits the edited slot, rejects conflicting other roles and recalculates after a rotation or clear', () => {
    const positions: Anchor[] = ['S', 'S', 'MB', 'OPP', 'OH', 'MB'];
    expect(options(positions, 3)).toEqual([]);
    expect(options(positions, 1)).toEqual(['OH']);
    expect(positions[1]).toBe('S');
    positions[1] = 'OH';
    const rotated = positions.slice(2).concat(positions.slice(0, 2));
    expect(options(rotated, 5)).toEqual(['OH']);
    expect(options(Array<Anchor>(6).fill(undefined), 5)).toEqual(['S']);
  });

  it('renders both options for a known opponent and leaves unknown opponents on the keypad', () => {
    const roles: OppRole[] = ['OH', 'MB', 'S', 'OH', 'MB', 'OPP'];
    const props = { setNum: 1, initial: { ...emptyOppLineup(), roles, nums: ['1', '2', '', '', '', ''] },
      onSave: () => {}, onClose: () => {} };
    const html = renderToStaticMarkup(createElement(OppLineupSheet, { ...props, roster }));
    const suggested = [...html.matchAll(/data-lineup-player-card="opponent" data-lineup-suggested="1"[^]*?<\/button>/g)];
    expect(suggested).toHaveLength(2);
    expect(suggested.map(match => /#(\d+)/.exec(match[0])?.[1])).toEqual(['3', '4']);
    const manual = renderToStaticMarkup(createElement(OppLineupSheet, props));
    expect(manual).toContain('data-keypad');
    expect(manual).not.toContain('data-lineup-suggested');
  });
});
