import type { GameState } from '../../contracts/match';
import type { Player } from '../../contracts/lineup';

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

function hasStoredScore(value: Record<string, unknown>) {
  return (
    (value.events === undefined || events(value.events)) &&
    (value.setHistory === undefined || Array.isArray(value.setHistory)) &&
    (value.sets === undefined ||
      (isRecord(value.sets) && typeof value.sets.own === 'number' && typeof value.sets.opponent === 'number'))
  );
}

function hasStoredLineups(value: Record<string, unknown>) {
  return (
    (value.lineups == null || (isRecord(value.lineups) && Object.values(value.lineups).every(hasLineupShape))) &&
    (value.templateLineup == null || hasLineupShape(value.templateLineup))
  );
}

function hasStoredRally(value: Record<string, unknown>) {
  return (
    (value.pending == null || pending(value.pending)) &&
    (value.lastRally == null || (isRecord(value.lastRally) && pending(value.lastRally.pending)))
  );
}

const optionalText = (value: unknown) => value === undefined || typeof value === 'string';

function hasMatchIdentity(value: Record<string, unknown>) {
  return (
    optionalText(value.opponentName) &&
    optionalText(value.matchDate) &&
    (value.matchId === undefined || (typeof value.matchId === 'string' && !!value.matchId.trim()))
  );
}

export function hasMatchShape(value: unknown): value is GameState {
  return (
    isRecord(value) &&
    hasPlayerArrayShape(value.players) &&
    hasStoredScore(value) &&
    (value.endedEarly === undefined || value.endedEarly === true) &&
    hasStoredLineups(value) &&
    hasStoredRally(value) &&
    (value.oppRoster === undefined || hasPlayerArrayShape(value.oppRoster)) &&
    (value.oppStartRotations === undefined || isRecord(value.oppStartRotations)) &&
    hasMatchIdentity(value) &&
    (value.activeRosterIds === undefined ||
      (Array.isArray(value.activeRosterIds) && value.activeRosterIds.every((id) => typeof id === 'string')))
  );
}
