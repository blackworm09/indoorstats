import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  loadTeams,
  saveTeams,
  loadMatches,
  saveMatches,
  loadCurrentTeamId,
  saveCurrentTeamId,
  openLocalData,
} from '../../src/storage';

import type { Team, SavedMatch } from '../../src/storage';
import { makeGame } from '../fixtures/game';

// IDS-41 T06: isolated storage contracts.
describe('local data storage', () => {
  let memory: Map<string, string>;

  beforeEach(() => {
    memory = new Map();

    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves and loads a synthetic team', () => {
    const teams: Team[] = [{
      id: 'team-a',
      name: 'Synthetic team',
      players: [],
      subLimit: 6,
    }];

    expect(saveTeams(teams)).toBe(true);
    expect(loadTeams()).toEqual(teams);
  });

  it('saves and loads a synthetic match', () => {
    const matches: SavedMatch[] = [{
      id: 'match-a',
      teamId: 'team-a',
      teamName: 'Synthetic team',
      savedAt: 1000,
      state: makeGame(),
    }];

    expect(saveMatches(matches)).toBe(true);
    expect(loadMatches()).toEqual(matches);
  });

  it('saves and loads the selected team id', () => {
    expect(saveCurrentTeamId('team-a')).toBe(true);
    expect(loadCurrentTeamId()).toBe('team-a');
  });

  it('uses controlled fallbacks when keys are absent', () => {
    expect(loadTeams()).toEqual([]);
    expect(loadMatches()).toEqual([]);
    expect(loadCurrentTeamId()).toBeNull();
  });

  it('uses controlled fallbacks for invalid JSON', () => {
    memory.set('indoorstats_teams', '{invalid');
    memory.set('indoorstats_matches', '{invalid');
    memory.set('indoorstats_team', '{invalid');

    expect(loadTeams()).toEqual([]);
    expect(loadMatches()).toEqual([]);
    expect(loadCurrentTeamId()).toBeNull();
  });

  it('reports failure when storage capacity is exceeded', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException(
          'Synthetic quota limit',
          'QuotaExceededError',
        );
      },
    });

    expect(saveTeams([])).toBe(false);
    expect(saveMatches([])).toBe(false);
    expect(saveCurrentTeamId('team-a')).toBe(false);
  });

  // IDS-82 AK82-03/06: replacement is atomic and legacy archive bytes are preserved.
  it('keeps the previous match on quota failure and archives it once on retry', () => {
    const old = { ...makeGame(), opponentName: 'First opponent', pending: {
      id: 'r', set: 1, servingTeam: 'own', step: 'our_attack', actions: [], history: [],
    } } as ReturnType<typeof makeGame>;
    const legacy = JSON.stringify([{ id: 'old', teamId: null, teamName: 'Other team', savedAt: 1, state: makeGame() }]);
    memory.set('indoorstats_match', JSON.stringify(old));
    memory.set('indoorstats_matches', legacy);
    const local = openLocalData();
    const next = { ...makeGame(), opponentName: 'Second opponent', activeRosterIds: ['A', 'B', 'C', 'D', 'E', 'F'] };
    const archive = { id: 'first', teamId: null, teamName: 'First team', savedAt: 2, state: old };
    let quota = true;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (quota) throw new DOMException('Synthetic quota limit', 'QuotaExceededError');
        memory.set(key, value);
      },
    });
    expect(local.saveActive(next, archive)).toBe(false);
    expect(openLocalData().active).toEqual(old);
    expect(openLocalData().matches.map(m => m.id)).toEqual(['old']);
    quota = false;
    expect(local.saveActive(next, archive)).toBe(true);
    const reloaded = openLocalData();
    expect(reloaded.active).toEqual(next);
    expect(reloaded.matches.map(m => m.id)).toEqual(['first', 'old']);
    expect(reloaded.matches[0].state).toEqual(old);
    expect(memory.get('indoorstats_matches')).toBe(legacy);
  });

  it('does not replace corrupt records or overwrite another tab’s saved state', () => {
    memory.set('indoorstats_match', '{"players":{}}');
    memory.set('indoorstats_teams', 'null');
    const corrupt = openLocalData();
    expect(corrupt.invalid).toBe(true);
    expect(corrupt.saveActive(makeGame())).toBe(false);
    expect(corrupt.saveTeams([])).toBe(false);
    expect(memory.get('indoorstats_match')).toBe('{"players":{}}');
    expect(memory.get('indoorstats_teams')).toBe('null');
    memory.set('indoorstats_match', JSON.stringify(makeGame()));
    const first = openLocalData();
    const second = openLocalData();
    expect(first.saveActive({ ...makeGame(), opponentName: 'Saved elsewhere' })).toBe(true);
    expect(second.saveActive(makeGame())).toBe(false);
    expect(openLocalData().active?.opponentName).toBe('Saved elsewhere');
  });

  it('keeps legacy roster and match data separate from team maintenance', () => {
    const old = makeGame();
    memory.set('indoorstats_roster', JSON.stringify(old.players));
    memory.set('indoorstats_match', JSON.stringify(old));
    const local = openLocalData();
    expect(local.roster).toEqual(old.players);
    const newTeam: Team = { id: 'sixteen', name: 'Team A', isDefault: true, subLimit: 9,
      players: Array.from({ length: 16 }, (_, i) => ({ id: String(i), name: '', number: '5', role: 'outside' })) };
    expect(local.saveTeams([newTeam])).toBe(true);
    const loaded = openLocalData();
    expect(loaded.teams).toEqual([newTeam]);
    expect(loaded.active).toEqual(old);
    expect(loaded.active?.activeRosterIds).toBeUndefined();
    expect(memory.get('indoorstats_roster')).toBe(JSON.stringify(old.players));
  });

  it('renames only the chosen team and leaves active and archived snapshots intact', () => {
    const active = { ...makeGame(), teamId: 'selected', teamName: 'Before' };
    const selected: Team = { id: 'selected', name: 'Before', players: active.players, subLimit: 9, isDefault: true };
    const other = { ...selected, id: 'other', isDefault: false };
    expect(saveTeams([selected, other])).toBe(true);
    memory.set('indoorstats_match', JSON.stringify(active));
    const history = JSON.stringify([{ id: 'archive', teamId: 'selected', teamName: 'Before', savedAt: 1, state: active }]);
    memory.set('indoorstats_matches', history);

    expect(openLocalData().renameTeam({ ...selected, players: [] }, '  New name  ')).toBe(true);
    expect(openLocalData().teams).toEqual([{ ...selected, name: 'New name' }, other]);
    expect(memory.get('indoorstats_match')).toBe(JSON.stringify(active));
    expect(memory.get('indoorstats_matches')).toBe(history);
  });

  it('persists the fallback under the same ID and rejects blank names and stale writes', () => {
    const fallback: Team = { id: 'fallback', name: 'My team', players: [], subLimit: 8 };
    expect(openLocalData().renameTeam(fallback, '   ')).toBe(false);
    expect(memory.has('indoorstats_teams')).toBe(false);
    const stale = openLocalData();
    expect(openLocalData().renameTeam(fallback, 'First season')).toBe(true);
    expect(stale.renameTeam(fallback, 'Stale name')).toBe(false);
    expect(openLocalData().teams).toEqual([{ ...fallback, name: 'First season' }]);
  });
});
