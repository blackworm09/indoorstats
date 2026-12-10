import type { Player, SetLineup } from './types';

type SelectionLineup = Pick<SetLineup, 'positions' | 'liberoId' | 'liberoReplaces'>;

// Only used while editing the lineup; never persisted or passed to courtState.
export type PendingLiberoReplacement = { id: string; slot: number };
type Selection = { replaces: string[]; pending: PendingLiberoReplacement[] };

const isMiddle = (players: Player[], id: string) =>
  players.some(player => player.id === id && player.role === 'middle');

const validTargets = (lineup: SelectionLineup, players: Player[]) =>
  [...new Set(lineup.liberoReplaces.filter(id =>
    lineup.positions.includes(id) && players.some(player => player.id === id && player.role !== 'libero'),
  ))].slice(0, 2);

function defaultTargets(positions: SetLineup['positions'], players: Player[]): string[] {
  return [...new Set(positions.filter((id): id is string => !!id && isMiddle(players, id)))];
}

// IDS-88 / DM-BR04: preserve a saved non-default selection. Older saves do
// not record the user's intent, so a valid partial selection is treated as custom.
export function hasCustomLiberoReplaces(lineup: SelectionLineup, players: Player[]): boolean {
  if (!lineup.liberoId) return false;
  const selected = validTargets(lineup, players);
  const defaults = defaultTargets(lineup.positions, players).slice(0, 2);
  return selected.length > 0 &&
    (selected.length !== defaults.length || selected.some(id => !defaults.includes(id)));
}

export function reconcileLiberoReplaces(
  lineup: SelectionLineup,
  positions: SetLineup['positions'],
  players: Player[],
  custom: boolean,
  pending: PendingLiberoReplacement[] = [],
): Selection {
  if (!lineup.liberoId) return { replaces: [], pending: [] };

  if (!custom) {
    const defaults = defaultTargets(positions, players);
    // Keep the order of retained selections, including across rotation.
    return {
      replaces: [...new Set([...lineup.liberoReplaces.filter(id => defaults.includes(id)), ...defaults])].slice(0, 2),
      pending: [],
    };
  }

  const replaces: string[] = [];
  const nextPending: PendingLiberoReplacement[] = [];
  const seen = new Set<string>();
  const targets = [
    ...validTargets(lineup, players).map(id => ({ id, slot: lineup.positions.indexOf(id) })),
    ...pending,
  ];
  for (const { id, slot } of targets) {
    if (seen.has(id) || replaces.length + nextPending.length >= 2) continue;
    seen.add(id);
    if (positions.includes(id) && players.some(player => player.id === id && player.role !== 'libero')) {
      if (!replaces.includes(id)) replaces.push(id);
      continue;
    }
    if (slot < 0 || slot >= positions.length) continue;
    const replacement = positions[slot];
    if (!replacement) {
      // A clear-then-pick must not discard the intention to replace this middle.
      nextPending.push({ id, slot });
    } else if (!lineup.positions.includes(replacement) && isMiddle(players, id) && isMiddle(players, replacement)) {
      if (!replaces.includes(replacement)) replaces.push(replacement);
    }
  }
  return { replaces, pending: nextPending };
}
