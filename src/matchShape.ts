import type { GameState, Player } from './types';

// Accept the legacy shapes supported by local storage.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function hasPlayerArrayShape(value: unknown): value is Player[] {
  return (
    Array.isArray(value) &&
    value.every(
      (p) =>
        isRecord(p) &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        typeof p.number === 'string' &&
        typeof p.role === 'string',
    )
  );
}

function events(value: unknown) {
  return Array.isArray(value) && value.every((e) => isRecord(e) && typeof e.kind === 'string');
}

export function hasLineupShape(value: unknown) {
  return isRecord(value) && Array.isArray(value.positions) && Array.isArray(value.liberoReplaces);
}

function pending(value: unknown) {
  return isRecord(value) && events(value.actions) && Array.isArray(value.history);
}

export function hasMatchShape(value: unknown): value is GameState {
  return (
    isRecord(value) &&
    hasPlayerArrayShape(value.players) &&
    (value.events === undefined || events(value.events)) &&
    (value.setHistory === undefined || Array.isArray(value.setHistory)) &&
    (value.sets === undefined ||
      (isRecord(value.sets) && typeof value.sets.own === 'number' && typeof value.sets.opponent === 'number')) &&
    (value.lineups == null || (isRecord(value.lineups) && Object.values(value.lineups).every(hasLineupShape))) &&
    (value.templateLineup == null || hasLineupShape(value.templateLineup)) &&
    (value.pending == null || pending(value.pending)) &&
    (value.lastRally == null || (isRecord(value.lastRally) && pending(value.lastRally.pending))) &&
    (value.oppRoster === undefined || hasPlayerArrayShape(value.oppRoster)) &&
    (value.oppStartRotations === undefined || isRecord(value.oppStartRotations)) &&
    (value.opponentName === undefined || typeof value.opponentName === 'string') &&
    (value.matchDate === undefined || typeof value.matchDate === 'string') &&
    (value.matchId === undefined || (typeof value.matchId === 'string' && !!value.matchId.trim())) &&
    (value.activeRosterIds === undefined ||
      (Array.isArray(value.activeRosterIds) && value.activeRosterIds.every((id) => typeof id === 'string')))
  );
}
