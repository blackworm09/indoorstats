import { describe, expect, it } from 'vitest';
import type { Player, Role, SetLineup } from '../../src/contracts/lineup';
import {
  hasCustomLiberoReplaces,
  reconcileLiberoReplaces,
  toggleLiberoReplaceByRow,
  toggleReplacedSlotByRow,
} from '../../src/domain/lineup/liberoSelection';

const player = (id: string, role: Role): Player => ({ id, name: id, number: '', role });
const players = [
  player('S', 'setter'),
  player('A', 'outside'),
  player('M1', 'middle'),
  player('D', 'opposite'),
  player('B', 'outside'),
  player('M2', 'middle'),
  player('M3', 'middle'),
  player('M4', 'middle'),
  player('C', 'outside'),
  player('L1', 'libero'),
  player('L2', 'libero'),
];
const initial = (overrides: Partial<SetLineup> = {}): SetLineup => ({
  positions: ['S', 'A', 'M1', 'D', 'B', 'M2'],
  liberoId: 'L1',
  liberoReplaces: ['M1', 'M2'],
  firstServe: null,
  ...overrides,
});
const replaceAt = (lineup: SetLineup, slot: number, id: string | null) =>
  lineup.positions.map((oldId, index) => (index === slot ? id : oldId));

describe('IDS-88: libero selection during set lineup editing', () => {
  it('recognises the standard selection regardless of its order', () => {
    expect(hasCustomLiberoReplaces(initial(), players)).toBe(false);
    expect(hasCustomLiberoReplaces(initial({ liberoReplaces: ['M2', 'M1'] }), players)).toBe(false);
  });

  it('preselects both current middles when an active libero has no initial selection', () => {
    const lineup = initial({ liberoReplaces: [] });
    expect(hasCustomLiberoReplaces(lineup, players)).toBe(false);
    expect(reconcileLiberoReplaces(lineup, lineup.positions, players, false).replaces).toEqual(['M1', 'M2']);
  });

  it('selects the replacement middle instead of the removed middle', () => {
    const lineup = initial();
    expect(reconcileLiberoReplaces(lineup, replaceAt(lineup, 5, 'M3'), players, false).replaces).toEqual(['M1', 'M3']);
  });

  it('updates both middles and does not change the libero identities', () => {
    const lineup = initial({ libero2Id: 'L2' });
    const positions = ['S', 'A', 'M3', 'D', 'B', 'M4'];
    expect(reconcileLiberoReplaces(lineup, positions, players, false).replaces).toEqual(['M3', 'M4']);
    expect(lineup.liberoId).toBe('L1');
    expect(lineup.libero2Id).toBe('L2');
    expect(lineup.liberoReplaces).toEqual(['M1', 'M2']);
  });

  it('preserves selected identities through unchanged or rotated lineups', () => {
    const lineup = initial();
    const rotated = [...lineup.positions.slice(1), lineup.positions[0]];
    expect(reconcileLiberoReplaces(lineup, lineup.positions, players, false).replaces).toEqual(['M1', 'M2']);
    expect(reconcileLiberoReplaces(lineup, rotated, players, false).replaces).toEqual(['M1', 'M2']);
  });

  it('does not replace retained selections on rotation when more than two middles are on court', () => {
    const lineup = initial({ positions: ['S', 'A', 'M1', 'M3', 'B', 'M2'] });
    const rotated = [...lineup.positions.slice(3), ...lineup.positions.slice(0, 3)];
    expect(reconcileLiberoReplaces(lineup, rotated, players, false).replaces).toEqual(['M1', 'M2']);
  });

  it('restores the standard selection after clearing and filling a middle slot', () => {
    const lineup = initial();
    const cleared = replaceAt(lineup, 5, null);
    const result = reconcileLiberoReplaces(lineup, cleared, players, false);
    expect(result.replaces).toEqual(['M1']);
    const next = { ...lineup, positions: cleared, liberoReplaces: result.replaces };
    expect(reconcileLiberoReplaces(next, replaceAt(next, 5, 'M3'), players, false).replaces).toEqual(['M1', 'M3']);
  });

  it('preserves a saved deliberate non-default selection without filling the second slot', () => {
    const lineup = initial({ liberoReplaces: ['A'] });
    expect(hasCustomLiberoReplaces(lineup, players)).toBe(true);
    expect(reconcileLiberoReplaces(lineup, replaceAt(lineup, 5, 'M3'), players, true).replaces).toEqual(['A']);
  });

  it('treats a saved partial middle selection as custom', () => {
    const lineup = initial({ liberoReplaces: ['M1'] });
    expect(hasCustomLiberoReplaces(lineup, players)).toBe(true);
    expect(reconcileLiberoReplaces(lineup, replaceAt(lineup, 5, 'M3'), players, true).replaces).toEqual(['M1']);
  });

  it('transfers a deliberately selected middle on direct like-role replacement', () => {
    const lineup = initial({ liberoReplaces: ['A', 'M2'] });
    expect(reconcileLiberoReplaces(lineup, replaceAt(lineup, 5, 'M3'), players, true).replaces).toEqual(['A', 'M3']);
  });

  it('retains the selected middle identity when two existing players swap positions', () => {
    const lineup = initial({ liberoReplaces: ['A', 'M2'] });
    expect(reconcileLiberoReplaces(lineup, ['S', 'A', 'M2', 'D', 'B', 'M1'], players, true).replaces).toEqual([
      'A',
      'M2',
    ]);
  });

  it('transfers a custom middle selection even after clearing its slot first', () => {
    const lineup = initial({ liberoReplaces: ['A', 'M2'] });
    const cleared = replaceAt(lineup, 5, null);
    const result = reconcileLiberoReplaces(lineup, cleared, players, true);
    expect(result.replaces).toEqual(['A']);
    expect(result.pending).toEqual([{ id: 'M2', slot: 5 }]);
    const next = { ...lineup, positions: cleared, liberoReplaces: result.replaces };
    expect(reconcileLiberoReplaces(next, replaceAt(next, 5, 'M3'), players, true, result.pending)).toEqual({
      replaces: ['A', 'M3'],
      pending: [],
    });
  });

  it('does not silently transfer a custom middle selection to a non-middle', () => {
    const lineup = initial({ liberoReplaces: ['A', 'M2'] });
    expect(reconcileLiberoReplaces(lineup, replaceAt(lineup, 5, 'C'), players, true).replaces).toEqual(['A']);
  });

  it('does not fill an explicitly empty in-session custom selection', () => {
    const lineup = initial({ liberoReplaces: [] });
    expect(reconcileLiberoReplaces(lineup, lineup.positions, players, true)).toEqual({ replaces: [], pending: [] });
  });

  it('clears assignments when no libero is active', () => {
    const lineup = initial({ liberoId: null });
    expect(reconcileLiberoReplaces(lineup, lineup.positions, players, false)).toEqual({ replaces: [], pending: [] });
    expect(reconcileLiberoReplaces(lineup, lineup.positions, players, true)).toEqual({ replaces: [], pending: [] });
  });

  it('limits suggestions to two distinct valid middle ids', () => {
    const lineup = initial({ liberoReplaces: ['missing', 'M1', 'M1'] });
    expect(reconcileLiberoReplaces(lineup, ['S', 'A', 'M1', 'M1', 'M3', 'M4'], players, false).replaces).toEqual([
      'M1',
      'M3',
    ]);
  });
});

describe('IDS-130: libero replacement chosen by court row', () => {
  // Slots: 0 = P1, 1 = P2, 2 = P3, 3 = P4, 4 = P5, 5 = P6. Front row = P2–P4.
  it('replaces the selection of the tapped player row and keeps the other row', () => {
    expect(toggleReplacedSlotByRow([2, 5], 1)).toEqual([5, 1]); // OH at P2 takes over from the front-row middle
    expect(toggleReplacedSlotByRow([2, 5], 4)).toEqual([2, 4]); // OH at P5 takes over from the back-row middle
  });

  it('deselects an already selected player and never keeps more than one per row', () => {
    expect(toggleReplacedSlotByRow([2, 5], 2)).toEqual([5]);
    expect(toggleReplacedSlotByRow([5], 0)).toEqual([0]);
    expect(toggleReplacedSlotByRow([], 3)).toEqual([3]);
    expect(toggleReplacedSlotByRow([2, 5], 9)).toEqual([2, 5]);
  });

  it('applies the same rule to player ids in our lineup', () => {
    const positions = ['S', 'A', 'M1', 'D', 'B', 'M2'];
    expect(toggleLiberoReplaceByRow(['M1', 'M2'], positions, 'A')).toEqual(['M2', 'A']);
    expect(toggleLiberoReplaceByRow(['M1', 'M2'], positions, 'B')).toEqual(['M1', 'B']);
    expect(toggleLiberoReplaceByRow(['M1', 'M2'], positions, 'M1')).toEqual(['M2']);
    expect(toggleLiberoReplaceByRow(['M1', 'M2'], positions, 'X')).toEqual(['M1', 'M2']);
  });
});
