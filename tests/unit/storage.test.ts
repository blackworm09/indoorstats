import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  loadTeams,
  saveTeams,
  loadMatches,
  saveMatches,
  loadCurrentTeamId,
  saveCurrentTeamId,
  openLocalData,
} from '../../src/infrastructure/persistence/storage';

import type { Team } from '../../src/contracts/lineup';
import type { SavedMatch } from '../../src/contracts/match';
import { makeGame } from '../fixtures/game';
import { newMatchOpponentDraft, selectedOpponentRoster } from '../../src/features/roster/OpponentRosterEditor';
import { createTestTeams } from '../../src/infrastructure/persistence/testTeams';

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
    const teams: Team[] = [
      {
        id: 'team-a',
        name: 'Synthetic team',
        players: [],
        subLimit: 6,
      },
    ];

    expect(saveTeams(teams)).toBe(true);
    expect(loadTeams()).toEqual(teams);
  });

  it('initializes only missing test teams and preserves existing teams and match history', () => {
    const active = makeGame();
    const saved: Team = {
      id: 'existing',
      name: 'Existing default',
      isDefault: true,
      subLimit: 9,
      players: active.players,
    };
    const edited = { ...createTestTeams()[1], name: 'Edited template' };
    expect(saveTeams([saved, edited])).toBe(true);
    memory.set('indoorstats_match', JSON.stringify(active));
    memory.set('indoorstats_matches', JSON.stringify([{ id: 'archive', state: active }]));
    const before = new Map(memory);
    const local = openLocalData();
    expect(memory).toEqual(before);
    expect(local.initializeTestTeams()).toBe('ready');
    const reloaded = openLocalData();
    expect(reloaded.teams?.slice(0, 2)).toEqual([saved, edited]);
    expect(reloaded.teams?.filter((team) => team.isDefault)).toEqual([saved]);
    expect(reloaded.teams).toHaveLength(4);
    expect(memory.get('indoorstats_match')).toBe(before.get('indoorstats_match'));
    expect(memory.get('indoorstats_matches')).toBe(before.get('indoorstats_matches'));
    const snapshot = new Map(memory);
    expect(reloaded.initializeTestTeams()).toBe('ready');
    expect(reloaded.initializeTestTeams()).toBe('ready');
    expect(memory).toEqual(snapshot);
  });

  it('leaves storage intact on quota failure and rejects stale or invalid snapshots', () => {
    const local = openLocalData();
    const templates = createTestTeams();
    const quota = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new DOMException('quota', 'QuotaExceededError');
      })
      .mockImplementation((key: string, value: string) => memory.set(key, value));
    vi.stubGlobal('localStorage', { getItem: (key: string) => memory.get(key) ?? null, setItem: quota });
    expect(local.initializeTestTeams()).toBe('failed');
    expect(memory.has('indoorstats_teams')).toBe(false);
    expect(local.teams).toBeNull();
    expect(local.initializeTestTeams()).toBe('ready');
    expect(local.teams).toEqual(templates);
    expect(quota).toHaveBeenCalledTimes(2);
    const stale = openLocalData();
    const newer = [{ ...templates[0], name: 'Changed elsewhere' }, ...templates.slice(1)];
    expect(saveTeams(newer)).toBe(true);
    expect(stale.initializeTestTeams()).toBe('failed');
    expect(loadTeams()).toEqual(newer);
    memory.set('indoorstats_teams', '{invalid');
    expect(openLocalData().initializeTestTeams()).toBe('failed');
    expect(memory.get('indoorstats_teams')).toBe('{invalid');
  });

  it('keeps a legacy-only roster available until a normal team save creates a safe append point', () => {
    const game = makeGame();
    memory.set('indoorstats_roster', JSON.stringify(game.players));
    memory.set('indoorstats_team', JSON.stringify('legacy-team'));
    memory.set('indoorstats_match', JSON.stringify(game));
    const original = new Map(memory);
    const local = openLocalData();
    expect(local.initializeTestTeams()).toBe('legacy');
    expect(local.roster).toEqual(game.players);
    expect(local.legacyTeamId).toBe('legacy-team');
    expect(memory).toEqual(original);
    const legacy: Team = { id: 'legacy-team', name: 'Legacy', players: game.players, subLimit: 8 };
    expect(local.saveTeams([legacy])).toBe(true);
    expect(local.initializeTestTeams()).toBe('ready');
    expect(local.teams?.[0]).toEqual(legacy);
    expect(local.teams?.some((team) => team.isDefault)).toBe(false);
    expect(local.teams).toHaveLength(4);
    for (const [key, bytes] of original) expect(memory.get(key)).toBe(bytes);
  });

  it('does not set a default in an archive-only profile, and rejects newly appeared legacy data', () => {
    const stale = openLocalData();
    memory.set('indoorstats_matches', JSON.stringify([{ id: 'archive', state: makeGame() }]));
    expect(stale.initializeTestTeams()).toBe('failed');
    expect(memory.has('indoorstats_teams')).toBe(false);
    expect(openLocalData().initializeTestTeams()).toBe('ready');
    expect(loadTeams()).toHaveLength(3);
    expect(loadTeams().some((team) => team.isDefault)).toBe(false);
  });

  it('saves and loads a synthetic match', () => {
    const matches: SavedMatch[] = [
      {
        id: 'match-a',
        teamId: 'team-a',
        teamName: 'Synthetic team',
        savedAt: 1000,
        state: makeGame(),
      },
    ];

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
        throw new DOMException('Synthetic quota limit', 'QuotaExceededError');
      },
    });

    expect(saveTeams([])).toBe(false);
    expect(saveMatches([])).toBe(false);
    expect(saveCurrentTeamId('team-a')).toBe(false);
  });

  // IDS-82 AK82-03/06: replacement is atomic and legacy archive bytes are preserved.
  it('keeps the previous match on quota failure and archives it once on retry', () => {
    const old = {
      ...makeGame(),
      opponentName: 'First opponent',
      pending: {
        id: 'r',
        set: 1,
        servingTeam: 'own',
        step: 'our_attack',
        actions: [],
        history: [],
      },
    } as ReturnType<typeof makeGame>;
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
    expect(openLocalData().matches.map((m) => m.id)).toEqual(['old']);
    quota = false;
    expect(local.saveActive(next, archive)).toBe(true);
    const reloaded = openLocalData();
    expect(reloaded.active).toEqual(next);
    expect(reloaded.matches.map((m) => m.id)).toEqual(['first', 'old']);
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
    const newTeam: Team = {
      id: 'sixteen',
      name: 'Team A',
      isDefault: true,
      subLimit: 9,
      players: Array.from({ length: 16 }, (_, i) => ({ id: String(i), name: '', number: '5', role: 'outside' })),
    };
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
    const history = JSON.stringify([
      { id: 'archive', teamId: 'selected', teamName: 'Before', savedAt: 1, state: active },
    ]);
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

  it('saves the entire new team for reload and leaves snapshots and the default team intact', () => {
    const active = makeGame();
    const own: Team = { id: 'own', name: 'Same name', players: active.players, subLimit: 9, isDefault: true };
    const opponent: Team = {
      id: 'opponent',
      name: own.name,
      subLimit: 8,
      players: Array.from({ length: 18 }, (_, i) => ({
        id: `stem-${i}`,
        number: String(i + 1),
        name: '',
        role: 'outside',
      })),
    };
    memory.set('indoorstats_match', JSON.stringify(active));
    memory.set('indoorstats_matches', JSON.stringify([{ id: 'historical', state: active }]));
    const matchBytes = memory.get('indoorstats_match');
    const archiveBytes = memory.get('indoorstats_matches');
    const setup = openLocalData();
    expect(setup.teams).toBeNull();
    expect(setup.addSetupTeam(opponent, [own])).toBe(true);
    expect(setup.addSetupTeam(opponent, [own])).toBe(false);
    const reloaded = openLocalData();
    expect(reloaded.teams).toEqual([own, opponent]);
    const draft = newMatchOpponentDraft(reloaded.teams![1].players);
    const selected = draft.roster.slice(0, 6).map((p) => p.id);
    const snapshot = selectedOpponentRoster({ ...draft, selected });
    expect(snapshot.map((p) => p.number)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(snapshot.some((p) => opponent.players.map((old) => old.id).includes(p.id))).toBe(false);
    snapshot[0].number = '99';
    expect(openLocalData().teams).toEqual([own, opponent]);
    expect(memory.get('indoorstats_match')).toBe(matchBytes);
    expect(memory.get('indoorstats_matches')).toBe(archiveBytes);
  });

  it.each(['indoorstats_roster', 'indoorstats_match', 'indoorstats_team', 'indoorstats_matches'])(
    'rejects a stale fallback before saving the first team when %s changes',
    (key) => {
      const game = makeGame();
      const own: Team = { id: 'legacy', name: 'Legacy', players: game.players, subLimit: 8 };
      const opponent: Team = { ...own, id: 'opponent', name: 'New opponent' };
      memory.set('indoorstats_match', JSON.stringify(game));
      memory.set('indoorstats_team', JSON.stringify(own.id));
      if (key === 'indoorstats_roster') memory.set(key, JSON.stringify(game.players));
      const stale = openLocalData();
      const players = game.players.map((p, i) => (i === 0 ? { ...p, name: 'Updated elsewhere' } : p));
      const changes: Record<string, string> = {
        indoorstats_roster: JSON.stringify(players),
        indoorstats_match: JSON.stringify({ ...game, players }),
        indoorstats_team: JSON.stringify('new-legacy-id'),
        indoorstats_matches: JSON.stringify([{ id: 'new-archive', state: game }]),
      };
      memory.set(key, changes[key]);
      const before = new Map(memory);
      expect(stale.addSetupTeam(opponent, [own])).toBe(false);
      expect(memory).toEqual(before);
      const fresh = openLocalData();
      expect(fresh.teams).toBeNull();
      const freshOwn = {
        ...own,
        id: fresh.legacyTeamId ?? own.id,
        players: fresh.roster ?? fresh.active?.players ?? [],
      };
      expect(fresh.addSetupTeam(opponent, [freshOwn])).toBe(true);
      expect(openLocalData().teams).toEqual([freshOwn, opponent]);
      for (const [source, bytes] of before) expect(memory.get(source)).toBe(bytes);
    },
  );

  it.each(['indoorstats_roster', 'indoorstats_match', 'indoorstats_team', 'indoorstats_matches'])(
    'rejects promotion of an invalid fallback source %s',
    (key) => {
      const own: Team = { id: 'legacy', name: 'Legacy', players: makeGame().players, subLimit: 8 };
      memory.set(key, '{invalid');
      const before = new Map(memory);
      expect(openLocalData().addSetupTeam({ ...own, id: 'opponent' }, [own])).toBe(false);
      expect(memory).toEqual(before);
    },
  );

  it('protects stored teams against quota failures, stale sessions and invalid new rosters', () => {
    const own: Team = { id: 'own', name: 'Synthetic team', players: [], subLimit: 8, isDefault: true };
    const next = { ...own, id: 'new', isDefault: false, players: makeGame().players };
    expect(saveTeams([own])).toBe(true);
    const stale = openLocalData();
    const writer = openLocalData();
    let quota = true;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (quota) throw new DOMException('Synthetic quota limit', 'QuotaExceededError');
        memory.set(key, value);
      },
    });
    expect(writer.addSetupTeam(next, [])).toBe(false);
    expect(loadTeams()).toEqual([own]);
    quota = false;
    expect(
      writer.addSetupTeam(
        { ...next, players: [...next.players, { ...next.players[0], id: 'extra', number: '01' }] },
        [],
      ),
    ).toBe(false);
    expect(writer.addSetupTeam(next, [])).toBe(true);
    expect(stale.addSetupTeam({ ...next, id: 'stale' }, [])).toBe(false);
    expect(loadTeams()).toEqual([own, next]);
    memory.set('indoorstats_teams', '{invalid');
    expect(openLocalData().addSetupTeam(next, [own])).toBe(false);
    expect(memory.get('indoorstats_teams')).toBe('{invalid');
  });
});
