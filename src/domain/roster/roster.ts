import { GameState } from '../../contracts/match';
import { MatchEvent } from '../../contracts/events';
import { Player, ROLES, SetLineup } from '../../contracts/lineup';

export const MATCH_ROSTER_WARNING_THRESHOLD = 14;

// IDS-81: Count entered players, not empty roster slots.
export function countRosterPlayers(players: readonly Pick<Player, 'name' | 'number'>[]): number {
  return players.filter((p) => p.name.trim() !== '' || p.number.trim() !== '').length;
}

export function activePlayers(state: Pick<GameState, 'players' | 'activeRosterIds'>): Player[] {
  const ids = state.activeRosterIds;
  return ids === undefined ? state.players : state.players.filter((p) => ids.includes(p.id));
}

function jerseyKey(value: string): string | null {
  const number = value.trim();
  return /^\d+$/.test(number) ? number.replace(/^0+(?=\d)/, '') : null;
}

export function compareJerseys(a: string, b: string): number {
  const first = jerseyKey(a);
  const second = jerseyKey(b);
  if (first === null) return second === null ? 0 : 1;
  if (second === null) return -1;
  return first.length - second.length || first.localeCompare(second);
}

// IDS-146 ROSTER-LIMIT-R1: the count is advisory for either side; jersey validation remains mandatory.
export function validateRoster(players: Player[]) {
  const numbers = new Map<string, string[]>();
  const missing = new Set<string>();
  const duplicate = new Set<string>();
  for (const p of players) {
    const canonical = jerseyKey(p.number);
    if (canonical === null) {
      missing.add(p.id);
      continue;
    }
    numbers.set(canonical, [...(numbers.get(canonical) ?? []), p.id]);
  }
  for (const ids of numbers.values()) {
    if (ids.length > 1) ids.forEach((id) => duplicate.add(id));
  }
  return { missing, duplicate, valid: !missing.size && !duplicate.size };
}

export function validRosterIdentities(players: Player[]): boolean {
  return (
    new Set(players.map((p) => p.id)).size === players.length &&
    players.every((p) => p.id.trim() && ROLES.includes(p.role))
  );
}

export function lineupIds(lineup: SetLineup): (string | null | undefined)[] {
  return [...lineup.positions, lineup.liberoId, lineup.libero2Id, ...lineup.liberoReplaces];
}

export function usableLineup(lineup: SetLineup, roster: Player[]): SetLineup {
  const positions = lineup.positions.map((id) => (roster.some((p) => p.id === id && p.role !== 'libero') ? id : null));
  const lib = (id: string | null | undefined) =>
    roster.some((p) => p.id === id && p.role === 'libero') ? (id ?? null) : null;
  const liberoId = lib(lineup.liberoId);
  const libero2Id = liberoId ? lib(lineup.libero2Id) : null;
  return {
    ...lineup,
    positions,
    liberoId,
    libero2Id,
    liberoReplaces: liberoId ? lineup.liberoReplaces.filter((id) => positions.includes(id)) : [],
  };
}

export function validLineup(lineup: SetLineup, roster: Player[]): boolean {
  const checked = usableLineup(lineup, roster);
  return (
    checked.positions.length === 6 &&
    checked.positions.every(Boolean) &&
    new Set(checked.positions).size === 6 &&
    checked.liberoId === lineup.liberoId &&
    checked.libero2Id === (lineup.libero2Id ?? null) &&
    (!checked.liberoId ||
      (checked.liberoId !== checked.libero2Id &&
        checked.liberoReplaces.length > 0 &&
        checked.liberoReplaces.length <= 2 &&
        checked.liberoReplaces.length === lineup.liberoReplaces.length))
  );
}

// IDS-82 AK82-05: identity attributes used by historical playback or rally undo stay fixed.
export function hasPlayerReference(state: GameState, id: string): boolean {
  const uses = (e: MatchEvent) =>
    e.kind === 'stat' || e.kind === 'point'
      ? e.playerId === id
      : e.kind === 'libero'
        ? [e.liberoId, e.libero2Id, ...e.replaces].includes(id)
        : e.kind === 'sub' && (e.inId === id || e.outId === id);
  return (
    Object.values(state.lineups).some((l) => lineupIds(l).includes(id)) ||
    state.events.some(uses) ||
    !!state.pending?.actions.some(uses) ||
    !!state.lastRally?.pending.actions.some(uses)
  );
}
