import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasStoredMatch, storedMatchStatus } from '../../src/domain/match/matchStatus';
import { openLocalData } from '../../src/infrastructure/persistence/storage';
import { confirmOwnPreparation } from '../../src/domain/match/setup';
import type { SavedMatch, GameState } from '../../src/contracts/match';
import { makeGame, point } from '../fixtures/game';

const MATCH = 'indoorstats_match';
const LEGACY = 'indoorstats_matches';
const TEAMS = 'indoorstats_teams';
const prepared = (id: string): GameState => ({
  ...makeGame(),
  matchId: id,
  teamId: 'own',
  teamName: 'Synthetic team',
  opponentName: `Opponent ${id}`,
  lineups: {},
  templateLineup: null,
  oppRoster: [],
  oppScout: false,
});
const archive = (id: string, state: GameState): SavedMatch => ({
  id,
  teamId: 'own',
  teamName: 'Synthetic team',
  savedAt: 1,
  state,
});

describe('IDS-146 A1.1 match lifecycle (synthetic storage)', () => {
  let memory: Map<string, string>;
  let failKey: string | null;
  beforeEach(() => {
    memory = new Map();
    failKey = null;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === failKey) throw new DOMException('Synthetic quota', 'QuotaExceededError');
        memory.set(key, value);
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('stores a confirmed match before the first lineup or event, including after reload', () => {
    const local = openLocalData();
    const game = prepared('A');
    expect(local.createPreparedMatch(game)).toBe(true);
    expect(openLocalData().active).toEqual(game);
    expect(hasStoredMatch(local.active)).toBe(true);
    expect(storedMatchStatus(local.active!)).toBe('prepared');
    expect(local.matches).toEqual([]);
    const before = new Map(memory);
    expect(local.createPreparedMatch(game)).toBe(false);
    expect(memory).toEqual(before);
  });

  it('separates match existence and actual play', () => {
    const empty = { ...prepared('A'), matchId: undefined, opponentName: '' };
    expect(hasStoredMatch(empty)).toBe(false);
    expect(hasStoredMatch(makeGame())).toBe(true);
    expect(storedMatchStatus(makeGame())).toBe('prepared');
    expect(storedMatchStatus(makeGame([point('p1', 'own')]))).toBe('in-progress');
    expect(storedMatchStatus({ ...makeGame(), sets: { own: 3, opponent: 1 } })).toBe('completed');
  });

  it('requires valid confirmed rosters, including an opponent roster when scouting', () => {
    const local = openLocalData();
    const game = prepared('A');
    expect(local.createPreparedMatch({ ...game, teamId: undefined })).toBe(false);
    expect(local.createPreparedMatch({ ...game, matchDate: '2026-02-31' })).toBe(false);
    expect(local.createPreparedMatch({ ...game, players: game.players.slice(0, 5) })).toBe(false);
    expect(
      local.createPreparedMatch({ ...game, players: [...game.players, { ...game.players[0], number: '7' }] }),
    ).toBe(false);
    expect(local.createPreparedMatch({ ...game, oppScout: true })).toBe(false);
    expect(local.createPreparedMatch({ ...game, events: [point('p', 'own')] })).toBe(false);
    expect(local.createPreparedMatch({ ...game, lineups: makeGame().lineups })).toBe(false);
    expect(memory.size).toBe(0);
    const oppRoster = Array.from({ length: 18 }, (_, i) => ({
      id: `opp-${i}`,
      name: '',
      number: String(i + 1),
      role: 'outside' as const,
    }));
    expect(local.createPreparedMatch({ ...game, oppScout: true, oppRoster })).toBe(true);
    expect(openLocalData().active?.oppRoster).toEqual(oppRoster);
  });

  it.each([14, 15, 18])('preserves %i own players across lineup confirmation, archive, Resume and reload', (count) => {
    const game = prepared('own-roster');
    game.players.push(
      ...Array.from({ length: count - 6 }, (_, index) => ({
        id: `synthetic-${index}`,
        number: String(index + 7),
        name: '',
        role: 'outside' as const,
      })),
    );
    game.activeRosterIds = game.players.map((p) => p.id);
    const local = openLocalData();
    for (const invalid of ['', '01']) {
      const players = game.players.map((p, index) => (index === count - 1 ? { ...p, number: invalid } : p));
      expect(local.createPreparedMatch({ ...game, players })).toBe(false);
    }
    expect(memory.size).toBe(0);
    expect(local.createPreparedMatch(game)).toBe(true);
    const lineup = { ...makeGame().lineups[1], firstServe: null };
    const confirmed = confirmOwnPreparation(local.active!, game.matchId!, lineup, false)!;
    expect(local.saveActive(confirmed)).toBe(true);
    expect(local.createPreparedMatch(prepared('other'))).toBe(true);
    expect(openLocalData().resumeArchivedMatch(game.matchId!)).toEqual({ ok: true, cleanupPending: false });
    expect(openLocalData().active).toEqual(confirmed);
    expect(confirmed.activeRosterIds).toHaveLength(count);
    expect(confirmed.lineups[1].positions).toHaveLength(6);
  });

  it('keeps the previous complete snapshot on failure and switches A-B-A without duplicates', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const pending = {
      id: 'r',
      set: 1,
      servingTeam: 'own',
      step: 'our_attack',
      actions: [],
      history: [],
    } as NonNullable<GameState['pending']>;
    const played: GameState = {
      ...prepared('A'),
      lineups: makeGame().lineups,
      events: [point('p1', 'own')],
      pending,
      lastRally: { set: 1, rallyId: 'r-prev', pending },
    };
    expect(local.saveActive(played)).toBe(true);
    const before = new Map(memory);
    failKey = MATCH;
    expect(local.createPreparedMatch(prepared('B'))).toBe(false);
    expect(memory).toEqual(before);
    failKey = null;
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    expect(local.matches.map((item) => item.id)).toEqual(['A']);
    expect(local.matches[0].state).toEqual(played);
    const reload = openLocalData();
    expect(reload.resumeArchivedMatch('A')).toEqual({ ok: true, cleanupPending: false });
    expect(reload.active).toEqual(played);
    expect(reload.matches.map((item) => item.id)).toEqual(['B']);
    expect(reload.resumeArchivedMatch('B').ok).toBe(true);
    expect(openLocalData().active).toEqual(prepared('B'));
    expect(openLocalData().matches.map((item) => item.id)).toEqual(['A']);
    expect(openLocalData().matches[0].state).toEqual(played);
  });

  it('rejects a failed modern archive switch, then allows a retry', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    const before = new Map(memory);
    failKey = MATCH;
    expect(local.resumeArchivedMatch('A').ok).toBe(false);
    expect(memory).toEqual(before);
    expect(local.active?.matchId).toBe('B');
    failKey = null;
    expect(local.resumeArchivedMatch('A').ok).toBe(true);
    expect(openLocalData().active?.matchId).toBe('A');
  });

  it('does not resume completed matches or change the current match when the switch fails', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    expect(local.saveActive({ ...prepared('A'), sets: { own: 3, opponent: 0 } })).toBe(true);
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    const before = new Map(memory);
    expect(local.resumeArchivedMatch('A').ok).toBe(false);
    expect(local.resumeArchivedMatch('missing').ok).toBe(false);
    expect(memory).toEqual(before);
  });

  it('rejects stale match and legacy snapshots without modifying newer bytes', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const stale = openLocalData();
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    const before = new Map(memory);
    expect(stale.createPreparedMatch(prepared('C'))).toBe(false);
    expect(stale.deleteActiveMatch('A')).toBe(false);
    expect(memory).toEqual(before);
    const legacyStale = openLocalData();
    memory.set(LEGACY, JSON.stringify([archive('old', makeGame())]));
    const updated = new Map(memory);
    expect(legacyStale.resumeArchivedMatch('A').ok).toBe(false);
    expect(legacyStale.deleteSavedMatch('A')).toBe(false);
    expect(memory).toEqual(updated);
  });

  it('deletes only the selected active or archive record and does not resurrect it on autosave', () => {
    const local = openLocalData();
    const ownTeam = { id: 'own', name: 'Synthetic team', players: makeGame().players, subLimit: 8 };
    // Open a fresh snapshot after seeding the team.
    expect(local.saveTeams([ownTeam])).toBe(true);
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    expect(local.createPreparedMatch(prepared('C'))).toBe(true);
    const teamBytes = memory.get(TEAMS);
    const before = new Map(memory);
    failKey = MATCH;
    expect(local.deleteActiveMatch('C')).toBe(false);
    expect(local.deleteSavedMatch('B')).toBe(false);
    expect(memory).toEqual(before);
    failKey = null;
    expect(local.deleteActiveMatch('A')).toBe(false);
    expect(local.deleteActiveMatch('C')).toBe(true);
    expect(local.active).toBeNull();
    expect(local.saveActive(prepared('C'))).toBe(false);
    expect(openLocalData().active).toBeNull();
    expect(openLocalData().matches.map((item) => item.id)).toEqual(['B', 'A']);
    expect(local.deleteSavedMatch('B')).toBe(true);
    expect(local.deleteSavedMatch('B')).toBe(false);
    expect(local.resumeArchivedMatch('A').ok).toBe(true);
    expect(openLocalData().active?.matchId).toBe('A');
    expect(openLocalData().matches).toEqual([]);
    expect(memory.get(TEAMS)).toBe(teamBytes);
  });

  it('does not block old autosave after deleting only a modern archive', () => {
    const old = makeGame();
    memory.set(MATCH, JSON.stringify({ ...old, archivedMatches: [archive('old-archive', makeGame())] }));
    const local = openLocalData();
    expect(local.deleteSavedMatch('old-archive')).toBe(true);
    const changed = { ...old, events: [point('p1', 'own')] };
    expect(local.saveActive(changed)).toBe(true);
    expect(openLocalData().active).toEqual(changed);
    expect(openLocalData().matches).toEqual([]);
  });

  it('keeps a legacy active team pool when deleting its match', () => {
    const old = { ...makeGame(), teamId: 'legacy-team' };
    memory.set(MATCH, JSON.stringify(old));
    memory.set(LEGACY, JSON.stringify([archive('old-archive', makeGame())]));
    const legacyBytes = memory.get(LEGACY);
    const local = openLocalData();
    expect(local.deleteActiveMatch(null)).toBe(true);
    const reloaded = openLocalData();
    expect(reloaded.active).toBeNull();
    expect(reloaded.roster).toEqual(old.players);
    expect(reloaded.legacyTeamId).toBe('legacy-team');
    expect(reloaded.matches.map((item) => item.id)).toEqual(['old-archive']);
    expect(memory.get(LEGACY)).toBe(legacyBytes);
  });

  it('archives an untagged old match with a stable assigned identity, not a blank placeholder', () => {
    const old = makeGame([point('old-point', 'opponent')]);
    memory.set(MATCH, JSON.stringify(old));
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const saved = local.matches[0];
    expect(saved.id).toBeTruthy();
    expect(saved.state).toEqual({ ...old, matchId: saved.id });
    expect(local.resumeArchivedMatch(saved.id).ok).toBe(true);
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    expect(local.matches.some((item) => item.id === saved.id)).toBe(true);
    memory.clear();
    memory.set(MATCH, JSON.stringify({ ...prepared('placeholder'), matchId: undefined, opponentName: '' }));
    const empty = openLocalData();
    expect(empty.createPreparedMatch(prepared('new'))).toBe(true);
    expect(empty.matches).toEqual([]);
  });

  it('does not overwrite ambiguous archive identities or reuse a legacy match ID', () => {
    const old = archive('legacy', makeGame());
    memory.set(LEGACY, JSON.stringify([old]));
    const local = openLocalData();
    const before = new Map(memory);
    expect(local.createPreparedMatch(prepared('legacy'))).toBe(false);
    expect(memory).toEqual(before);
    memory.set(MATCH, JSON.stringify({ ...prepared('A'), archivedMatches: [old] }));
    const conflict = openLocalData();
    const both = new Map(memory);
    expect(conflict.createPreparedMatch(prepared('B'))).toBe(false);
    expect(conflict.deleteSavedMatch('legacy')).toBe(false);
    expect(memory).toEqual(both);
  });

  it('preserves a stored snapshot against mutation of returned or supplied objects', () => {
    const local = openLocalData();
    const game = prepared('A');
    expect(local.createPreparedMatch(game)).toBe(true);
    game.players[0].name = 'Modified outside storage';
    local.active!.players[0].name = 'Modified getter';
    expect(local.active?.players[0].name).toBe('A');
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    local.matches[0].state.players[0].name = 'Modified archive getter';
    expect(openLocalData().matches[0].state.players[0].name).toBe('A');
    expect(local.matches[0].state.players[0].name).toBe('A');
  });

  it('adopts exactly one unfinished legacy match and preserves every other record', () => {
    const old = archive('legacy', makeGame([point('old-point', 'own')]));
    const other = archive('other', makeGame());
    memory.set(LEGACY, JSON.stringify([old, other]));
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    expect(local.resumeArchivedMatch('legacy')).toEqual({ ok: true, cleanupPending: false });
    expect(local.active).toEqual({ ...old.state, matchId: old.id, teamId: old.teamId, teamName: old.teamName });
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([other]);
    expect(openLocalData().matches.map((item) => item.id)).toEqual(['A', 'other']);
    expect(local.resumeArchivedMatch('A').ok).toBe(true);
    expect(local.resumeArchivedMatch('legacy').ok).toBe(true);
    expect(openLocalData().matches.map((item) => item.id)).toEqual(['A', 'other']);
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([other]);
  });

  it('never removes legacy bytes when the canonical adoption write fails', () => {
    memory.set(LEGACY, JSON.stringify([archive('legacy', makeGame())]));
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const before = new Map(memory);
    failKey = MATCH;
    expect(local.resumeArchivedMatch('legacy')).toEqual({ ok: false });
    expect(memory).toEqual(before);
    expect(openLocalData().active?.matchId).toBe('A');
    failKey = null;
    expect(local.resumeArchivedMatch('legacy').ok).toBe(true);
  });

  it('keeps canonical ownership through failed cleanup, autosave, reload and switching', () => {
    const old = archive('legacy', makeGame([point('p1', 'own')]));
    memory.set(LEGACY, JSON.stringify([old]));
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    failKey = LEGACY;
    expect(local.resumeArchivedMatch('legacy')).toEqual({ ok: true, cleanupPending: true });
    const changed = { ...local.active!, events: [...old.state.events, point('p2', 'opponent')] };
    expect(local.saveActive(changed)).toBe(true);
    const reload = openLocalData();
    expect(reload.active).toEqual(changed);
    expect(reload.matches.map((item) => item.id)).toEqual(['A']);
    expect(reload.legacyCleanupPending).toEqual(['legacy']);
    expect(reload.lifecycleConflict).toBe(false);
    expect(reload.deleteSavedMatch('legacy')).toBe(false);
    expect(reload.resumeArchivedMatch('A').ok).toBe(true);
    expect(reload.matches.map((item) => item.id)).toEqual(['legacy']);
    expect(reload.resumeArchivedMatch('legacy')).toEqual({ ok: true, cleanupPending: true });
    expect(reload.active).toEqual(changed);
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([old]);
    failKey = null;
    expect(reload.retryLegacyCleanup('legacy')).toBe(true);
    expect(reload.retryLegacyCleanup('legacy')).toBe(true);
    expect(openLocalData().legacyCleanupPending).toEqual([]);
    expect(openLocalData().active).toEqual(changed);
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([]);
  });

  it('does not delete an adopted active match if legacy cleanup fails, then removes both copies on retry', () => {
    const old = archive('legacy', makeGame());
    memory.set(LEGACY, JSON.stringify([old]));
    const local = openLocalData();
    failKey = LEGACY;
    expect(local.resumeArchivedMatch('legacy')).toEqual({ ok: true, cleanupPending: true });
    const before = new Map(memory);
    expect(local.deleteActiveMatch('legacy')).toBe(false);
    expect(memory).toEqual(before);
    failKey = null;
    expect(local.deleteActiveMatch('legacy')).toBe(true);
    const reload = openLocalData();
    expect(reload.active).toBeNull();
    expect(reload.matches).toEqual([]);
    expect(reload.legacyCleanupPending).toEqual([]);
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([]);
    expect(memory.get(MATCH)).not.toContain('"legacyAdoptions":[{');
  });

  it('keeps an adopted archived match if deletion fails after removing the legacy copy', () => {
    memory.set(LEGACY, JSON.stringify([archive('legacy', makeGame())]));
    const local = openLocalData();
    failKey = LEGACY;
    expect(local.resumeArchivedMatch('legacy').ok).toBe(true);
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const saved = local.matches[0];
    failKey = MATCH;
    expect(local.deleteSavedMatch('legacy')).toBe(false);
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([]);
    const reload = openLocalData();
    expect(reload.active?.matchId).toBe('A');
    expect(reload.matches).toEqual([saved]);
    failKey = null;
    expect(reload.deleteSavedMatch('legacy')).toBe(true);
    expect(openLocalData().matches).toEqual([]);
    expect(openLocalData().active?.matchId).toBe('A');
    expect(openLocalData().lifecycleConflict).toBe(false);
  });

  it('rejects stale and changed source copies without hiding or deleting them after reload', () => {
    const old = archive('legacy', makeGame());
    memory.set(LEGACY, JSON.stringify([old]));
    const local = openLocalData();
    failKey = LEGACY;
    expect(local.resumeArchivedMatch('legacy').ok).toBe(true);
    failKey = null;
    const changed = { ...old, state: { ...old.state, events: [point('external', 'opponent')] } };
    memory.set(LEGACY, JSON.stringify([changed]));
    const before = new Map(memory);
    expect(local.retryLegacyCleanup('legacy')).toBe(false);
    expect(local.deleteActiveMatch('legacy')).toBe(false);
    const reload = openLocalData();
    expect(reload.lifecycleConflict).toBe(true);
    expect(reload.active?.matchId).toBe('legacy');
    expect(reload.matches).toEqual([changed]);
    expect(reload.retryLegacyCleanup('legacy')).toBe(false);
    expect(reload.createPreparedMatch(prepared('A'))).toBe(false);
    expect(reload.deleteSavedMatch('legacy')).toBe(false);
    expect(memory).toEqual(before);
  });

  it('does not adopt completed legacy games and allows deletion of just a non-adopted legacy entry', () => {
    const finished = archive('finished', { ...makeGame(), sets: { own: 3, opponent: 1 } });
    const other = archive('other', makeGame());
    memory.set(LEGACY, JSON.stringify([finished, other]));
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const before = new Map(memory);
    expect(local.resumeArchivedMatch('finished')).toEqual({ ok: false });
    expect(memory).toEqual(before);
    expect(local.deleteSavedMatch('finished')).toBe(true);
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([other]);
    expect(memory.get(MATCH)).toBe(before.get(MATCH));
  });

  it('fails closed on duplicate legacy identities even if an adoption marker matches', () => {
    const old = archive('legacy', makeGame());
    memory.set(LEGACY, JSON.stringify([old]));
    const local = openLocalData();
    failKey = LEGACY;
    expect(local.resumeArchivedMatch('legacy').ok).toBe(true);
    failKey = null;
    memory.set(LEGACY, JSON.stringify([old, old]));
    const before = new Map(memory);
    const reload = openLocalData();
    expect(reload.lifecycleConflict).toBe(true);
    expect(reload.matches).toEqual([old, old]);
    expect(reload.retryLegacyCleanup('legacy')).toBe(false);
    expect(reload.deleteActiveMatch('legacy')).toBe(false);
    expect(memory).toEqual(before);
  });

  it('does not hide a legacy record when its adoption marker lacks a canonical owner', () => {
    const old = archive('legacy', makeGame());
    memory.set(LEGACY, JSON.stringify([old]));
    memory.set(MATCH, JSON.stringify({ ...prepared('A'), lifecycle: { empty: false, legacyAdoptions: [old] } }));
    const before = new Map(memory);
    const local = openLocalData();
    expect(local.lifecycleConflict).toBe(true);
    expect(local.matches).toEqual([old]);
    expect(local.retryLegacyCleanup('legacy')).toBe(false);
    expect(local.resumeArchivedMatch('legacy')).toEqual({ ok: false });
    expect(memory).toEqual(before);
  });

  it('rechecks legacy source bytes before cleanup when they change during the adoption write', () => {
    const old = archive('legacy', makeGame());
    const changed = { ...old, state: { ...old.state, events: [point('newer', 'own')] } };
    memory.set(LEGACY, JSON.stringify([old]));
    const local = openLocalData();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
        if (key === MATCH) memory.set(LEGACY, JSON.stringify([changed]));
      },
    });
    expect(local.resumeArchivedMatch('legacy')).toEqual({ ok: true, cleanupPending: true });
    expect(JSON.parse(memory.get(LEGACY)!)).toEqual([changed]);
    const reload = openLocalData();
    expect(reload.active?.events).toEqual(old.state.events);
    expect(reload.lifecycleConflict).toBe(true);
    expect(reload.matches).toEqual([changed]);
  });
});
