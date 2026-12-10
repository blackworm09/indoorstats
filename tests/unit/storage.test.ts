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
});
