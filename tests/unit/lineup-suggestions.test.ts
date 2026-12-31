import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OppLineupSheet } from '../../src/features/lineup/OppViews';
import { suggestStartingRoles } from '../../src/domain/lineup/lineupSuggestions';
import { emptyOppLineup } from '../../src/domain/lineup/opponentCourt';
import {
  placeOpponentStarter,
  prepareOpponentStarterSelection,
  validOpponentLineup,
} from '../../src/domain/roster/opponentRoster';
import type { OppRole, OpponentRosterPlayer } from '../../src/contracts/lineup';

type Anchor = OppRole | undefined;
const options = (positions: Anchor[], slot: number) => suggestStartingRoles(positions, slot).sort();
const roster: OpponentRosterPlayer[] = [
  { id: 'outside', number: '1', name: '', role: 'outside' },
  { id: 'middle', number: '2', name: '', role: 'middle' },
  { id: 'setter', number: '3', name: '', role: 'setter' },
  { id: 'opposite', number: '4', name: '', role: 'opposite' },
];

describe('IDS-146 A3.2 starting lineup suggestions', () => {
  it.each([0, 1, 2, 3, 4, 5])('follows all positions from an OH anchor at P%i (zero-based)', (first) => {
    const positions = Array<Anchor>(6).fill(undefined);
    expect(options(positions, first)).toEqual(['S']);
    positions[first] = 'OH';
    const sequence = [['MB'], ['OPP', 'S'], ['OH'], ['MB'], ['OPP', 'S']];
    expect(sequence.map((_, i) => options(positions, (first + i + 1) % 6))).toEqual(sequence);
  });

  it.each([
    ['OPP', 'S'],
    ['S', 'OPP'],
  ] as const)('resolves %s to the opposing %s after the ambiguous slot is filled', (picked, counterpart) => {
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
    const props = {
      setNum: 1,
      initial: { ...emptyOppLineup(), roles, nums: ['1', '2', '', '', '', ''] },
      onSave: () => {},
      onClose: () => {},
    };
    const html = renderToStaticMarkup(createElement(OppLineupSheet, { ...props, roster }));
    const suggested = [
      ...html.matchAll(/data-lineup-player-card="opponent" data-lineup-suggested="1"[^]*?<\/button>/g),
    ];
    expect(suggested).toHaveLength(2);
    expect(suggested.map((match) => /#(\d+)/.exec(match[0])?.[1])).toEqual(['3', '4']);
    const manual = renderToStaticMarkup(createElement(OppLineupSheet, props));
    expect(manual).toContain('data-keypad');
    expect(manual).not.toContain('data-lineup-suggested');
  });
});

const b05Roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'outside', 'libero'] as const;

const b05Roster: OpponentRosterPlayer[] = b05Roles.map((role, i) => ({
  id: `opp-b05-${i + 1}`,
  number: String(i + 1),
  name: `Player ${i + 1}`,
  role,
}));

const b05Partial = {
  ...emptyOppLineup(),
  nums: ['1', '2', '3', '4', '', '6'],
};

const b05Full = {
  ...b05Partial,
  nums: ['1', '2', '3', '4', '5', '6'],
};

function b05Card(html: string, number: number) {
  return [...html.matchAll(/data-lineup-player-card="opponent"[^]*?<\/button>/g)]
    .map((match) => match[0])
    .find((card) => card.includes(`title="Player ${number}"`));
}

describe('IDS-146 RV-B05 occupied opponent starters', () => {
  it('B05_RED occupied suggested card remains available', () => {
    const html = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        setNum: 2,
        initial: b05Partial,
        roster: b05Roster,
        onSave: () => {},
        onClose: () => {},
      }),
    );

    const occupied = b05Card(html, 2);

    expect(occupied, 'B05_OCCUPIED_CARD_MISSING').toBeDefined();
    expect(occupied).toContain('data-lineup-suggested="1"');
    expect(occupied).toContain('opacity-35');
    expect(occupied).toContain('P2');
    expect(occupied).not.toContain('disabled=""');
    expect(b05Card(html, 5)).toBeDefined();
  });
});

describe('IDS-146 RV-B05 safe opponent position changes', () => {
  const libero = {
    mode: 'one' as const,
    rec: '8',
    def: '',
    replaces: [2, 5],
  };

  it('keeps already assigned players excluded in current-court mode', () => {
    const html = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        setNum: 2,
        initial: b05Partial,
        roster: b05Roster,
        current: true,
        onSave: () => {},
        onClose: () => {},
      }),
    );

    expect(b05Card(html, 2)).toBeUndefined();
    expect(b05Card(html, 5)).toBeDefined();
  });

  it('keeps the player of the edited slot selected and undimmed', () => {
    const html = renderToStaticMarkup(
      createElement(OppLineupSheet, {
        setNum: 2,
        initial: b05Full,
        roster: b05Roster,
        editor: {
          lineup: b05Full,
          slot: 1,
          number: '',
          liberoNumber: '',
          pending: null,
          phase: null,
          reapplyReplacements: false,
        },
        onSave: () => {},
        onClose: () => {},
      }),
    );

    const selected = b05Card(html, 2);
    expect(selected).toBeDefined();
    // aria-pressed precedes the card data attribute in the markup.
    expect(html).toMatch(/aria-pressed="true" data-lineup-player-card="opponent"/);
    expect(selected).not.toContain('opacity-35');
  });

  it('moves an assigned player into an empty slot and frees the old slot', () => {
    const before = { ...b05Partial, libero };
    const snapshot = JSON.stringify(before);

    const next = placeOpponentStarter(before, 4, '3', 'MB')!;

    expect(next.nums).toEqual(['1', '2', '', '4', '3', '6']);
    expect(next.roles[4]).toBe('MB');
    expect(next.libero.replaces).toEqual([4, 5]);
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it('swaps two assigned players with their roles and libero references', () => {
    const before = { ...b05Full, libero };
    const snapshot = JSON.stringify(before);

    const next = placeOpponentStarter(before, 1, '3', 'MB')!;

    expect(next.nums).toEqual(['1', '3', '2', '4', '5', '6']);
    expect(next.roles).toEqual(['S', 'MB', 'OH', 'OPP', 'OH', 'MB']);
    expect(next.libero).toEqual({ ...libero, replaces: [1, 5] });
    expect(validOpponentLineup(next, b05Roster)).toBe(true);
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it('retains the existing behavior for an unassigned reserve', () => {
    const before = { ...b05Full, libero };
    const next = placeOpponentStarter(before, 4, '7', 'OH')!;

    expect(next.nums).toEqual(['1', '2', '3', '4', '7', '6']);
    expect(next.libero).toEqual(libero);
    expect(validOpponentLineup(next, b05Roster)).toBe(true);
  });

  it('rejects invalid slots and ambiguous duplicate identities', () => {
    expect(placeOpponentStarter(b05Full, 6, '7', 'OH')).toBeNull();
    expect(placeOpponentStarter(b05Full, -1, '7', 'OH')).toBeNull();
    expect(placeOpponentStarter(b05Full, 4, '?', 'OH')).toBeNull();

    const duplicate = {
      ...b05Full,
      nums: ['1', '2', '3', '4', '2', '6'],
    };

    expect(placeOpponentStarter(duplicate, 0, '2', 'OH')).toBeNull();
  });
});

describe('opponent lineup selection progression', () => {
  it('keeps remaining slots in rotation order and restores defaults only after the lineup is complete', () => {
    const lineup = {
      ...emptyOppLineup(),
      nums: ['', '2', '3', '4', '', '6'],
      roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'] as OppRole[],
      libero: { mode: 'one' as const, rec: '8', def: '', replaces: [] },
    };
    const first = prepareOpponentStarterSelection(lineup, 4, '5', 'OH', true, true);
    expect(first?.nextSlot).toBe(0);
    expect(first?.restoredReplacements).toBe(false);
    expect(first?.lineup.libero.replaces).toEqual([]);
    expect(lineup.nums[4]).toBe('');
    const last = prepareOpponentStarterSelection(first!.lineup, 0, '1', 'S', true, true);
    expect(last).toMatchObject({
      nextSlot: null,
      restoredReplacements: true,
      lineup: { nums: ['1', '2', '3', '4', '5', '6'], libero: { replaces: [2, 5] } },
    });
    const manual = prepareOpponentStarterSelection(lineup, 0, '?', 'S', false, false);
    expect(manual).toMatchObject({
      nextSlot: 4,
      restoredReplacements: false,
      lineup: { nums: ['?', '2', '3', '4', '', '6'] },
    });
    expect(prepareOpponentStarterSelection(lineup, null, '1', 'S', true, false)).toBeNull();
    expect(prepareOpponentStarterSelection(lineup, 0, '?', 'S', true, false)).toBeNull();
  });
});
