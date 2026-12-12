// Stage 5: teams and finished matches, saved on this device (localStorage)
import { GameState, Player, SetLineup } from './types';

export interface Team { id: string; name: string; players: Player[]; subLimit: number; lastLineup?: SetLineup | null; isDefault?: boolean }
export interface SavedMatch { id: string; teamId: string | null; teamName: string; savedAt: number; state: GameState }

const TEAMS_KEY = 'indoorstats_teams';
const MATCHES_KEY = 'indoorstats_matches';
const CURRENT_TEAM_KEY = 'indoorstats_team';
const MATCH_KEY = 'indoorstats_match';
const ROSTER_KEY = 'indoorstats_roster';

const read = <T,>(key: string, fallback: T): T => {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; }
};
// Returns false when the browser storage is full
const write = (key: string, value: unknown): boolean => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};

export const newId = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const loadTeams = (): Team[] => read<Team[]>(TEAMS_KEY, []);
export const saveTeams = (teams: Team[]) => write(TEAMS_KEY, teams);
export const loadCurrentTeamId = (): string | null => read<string | null>(CURRENT_TEAM_KEY, null);
export const saveCurrentTeamId = (id: string) => write(CURRENT_TEAM_KEY, id);

export const loadMatches = (): SavedMatch[] => read<SavedMatch[]>(MATCHES_KEY, []);
export const saveMatches = (m: SavedMatch[]) => write(MATCHES_KEY, m);

// A match is worth keeping once something was recorded
export const hasData = (s: GameState) => s.events.some(e => e.kind === 'stat' || e.kind === 'point');

type Stored<T> = { value: T | null; raw: string | null; invalid: boolean };
type MatchRecord = GameState & { archivedMatches?: SavedMatch[] };

function readChecked<T>(key: string, validates: (value: unknown) => value is T): Stored<T> {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { value: null, raw, invalid: false };
    const value: unknown = JSON.parse(raw);
    return validates(value) ? { value, raw, invalid: false } : { value: null, raw, invalid: true };
  } catch {
    return { value: null, raw: null, invalid: true };
  }
}

function commit<T>(key: string, previous: Stored<T>, value: T): boolean {
  try {
    if (previous.invalid || localStorage.getItem(key) !== previous.raw) return false;
    const raw = JSON.stringify(value);
    localStorage.setItem(key, raw);
    Object.assign(previous, { value, raw });
    return true;
  } catch {
    return false;
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function players(value: unknown): value is Player[] {
  return Array.isArray(value) && value.every(p => record(p) && typeof p.id === 'string'
    && typeof p.name === 'string' && typeof p.number === 'string' && typeof p.role === 'string');
}

function events(value: unknown) {
  return Array.isArray(value) && value.every(e => record(e) && typeof e.kind === 'string');
}

function lineup(value: unknown) {
  return record(value) && Array.isArray(value.positions) && Array.isArray(value.liberoReplaces);
}

function pending(value: unknown) {
  return record(value) && events(value.actions) && Array.isArray(value.history);
}

function match(value: unknown): value is GameState {
  return record(value) && players(value.players) && (value.events === undefined || events(value.events))
    && (value.setHistory === undefined || Array.isArray(value.setHistory))
    && (value.sets === undefined || (record(value.sets) && typeof value.sets.own === 'number' && typeof value.sets.opponent === 'number'))
    && (value.lineups == null || (record(value.lineups) && Object.values(value.lineups).every(lineup)))
    && (value.templateLineup == null || lineup(value.templateLineup))
    && (value.pending == null || pending(value.pending))
    && (value.lastRally == null || (record(value.lastRally) && pending(value.lastRally.pending)))
    && (value.oppRoster === undefined || players(value.oppRoster))
    && (value.opponentName === undefined || typeof value.opponentName === 'string')
    && (value.matchDate === undefined || typeof value.matchDate === 'string')
    && (value.activeRosterIds === undefined || (Array.isArray(value.activeRosterIds)
      && value.activeRosterIds.every(id => typeof id === 'string')));
}

function archives(value: unknown): value is SavedMatch[] {
  return Array.isArray(value) && value.every(m => record(m) && typeof m.id === 'string' && match(m.state));
}

export function openLocalData() {
  const teams = readChecked(TEAMS_KEY, (v): v is Team[] => Array.isArray(v)
    && v.every(t => record(t) && typeof t.id === 'string' && typeof t.name === 'string' && players(t.players)
      && (t.lastLineup == null || lineup(t.lastLineup))));
  const active = readChecked(MATCH_KEY, (v): v is MatchRecord => match(v)
    && (!('archivedMatches' in v) || archives(v.archivedMatches)));
  const legacyArchives = readChecked(MATCHES_KEY, archives);
  const roster = teams.value?.length ? null : readChecked(ROSTER_KEY, players);
  const { archivedMatches = [], ...state } = active.value ?? {};
  return {
    teams: teams.value,
    active: active.value ? state as GameState : null,
    roster: roster?.value ?? null,
    legacyTeamId: loadCurrentTeamId(),
    matches: [...archivedMatches, ...(legacyArchives.value ?? [])],
    invalid: teams.invalid || active.invalid || legacyArchives.invalid || !!roster?.invalid,
    // IDS-125 RV-B02: a no-op may clear a failed draft only if the confirmed bytes still exist.
    isActiveCurrent: () => {
      try { return !active.invalid && active.raw !== null && localStorage.getItem(MATCH_KEY) === active.raw; }
      catch { return false; }
    },
    saveTeams: (next: Team[]) => !roster?.invalid && commit(TEAMS_KEY, teams, next),
    // IDS-133: rename one team using the stored records, including unmodified legacy fields.
    renameTeam: (team: Team, name: string) => {
      const trimmed = name.trim();
      if (!trimmed || roster?.invalid) return false;
      const existing = teams.value ?? [];
      if (!existing.length) return commit(TEAMS_KEY, teams, [{ ...team, name: trimmed }]);
      if (!existing.some(record => record.id === team.id)) return false;
      return commit(TEAMS_KEY, teams, existing.map(record => record.id === team.id ? { ...record, name: trimmed } : record));
    },
    // IDS-82 AK82-03/06: commit the replacement and archive together. Legacy archive bytes stay in their original key.
    saveActive: (next: GameState, archive?: SavedMatch) => {
      if (archive && (legacyArchives.invalid || roster?.invalid)) return false;
      const previous = active.value?.archivedMatches ?? [];
      return commit(MATCH_KEY, active, { ...next, archivedMatches: archive ? [archive, ...previous] : previous });
    },
    deleteArchive: (id: string) => {
      if (active.value?.archivedMatches?.some(m => m.id === id)) {
        return commit(MATCH_KEY, active, {
          ...active.value,
          archivedMatches: active.value.archivedMatches.filter(m => m.id !== id),
        });
      }
      return !active.invalid && commit(MATCHES_KEY, legacyArchives, (legacyArchives.value ?? []).filter(m => m.id !== id));
    },
  };
}
