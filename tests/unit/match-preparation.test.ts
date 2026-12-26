import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState, OppLineup, SetLineup } from '../../src/types';
import { openLocalData } from '../../src/storage';
import {
  initialPreparationStep,
  reconfirmPreparation,
  confirmOwnPreparation,
  confirmOpponentPreparation,
  requiresOpponentPreparation,
  canEditSetPreparation,
  confirmSetOwnPreparation,
  confirmSetOpponentPreparation,
} from '../../src/matchPreparation';
import { Home } from '../../src/Home';
import { PreparedLineups } from '../../src/PreparedLineups';
import { makeGame, point, attack } from '../fixtures/game';

const ownLineup: SetLineup = { ...makeGame().lineups[1], firstServe: null };
const opponentRoster = makeGame().players.map((p) => ({ ...p, id: `opp-${p.id}` }));
const opponentLineup: OppLineup = {
  nums: ['1', '2', '3', '4', '5', '6'],
  roles: ['S', 'OH', 'OH', 'OH', 'OH', 'OH'],
  libero: { mode: 'none', rec: '', def: '', replaces: [] },
};
const draft = (id: string, scout = false): GameState => ({
  ...makeGame(),
  matchId: id,
  teamId: 'own',
  teamName: 'Own',
  lineups: {},
  templateLineup: null,
  oppScout: scout,
  oppRoster: scout ? opponentRoster : [],
});

describe('IDS-146 A2 prepared-match flow', () => {
  let memory: Map<string, string>;
  let fail: boolean;
  beforeEach(() => {
    memory = new Map();
    fail = false;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (fail) throw new Error('quota');
        memory.set(key, value);
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates a match before any lineup and saves the own lineup under the same ID', () => {
    const local = openLocalData();
    const game = draft('A');
    expect(local.createPreparedMatch(game)).toBe(true);
    expect(openLocalData().active).toEqual(game);
    expect(initialPreparationStep(openLocalData().active!)).toBe('own');
    const next = confirmOwnPreparation(local.active!, 'A', ownLineup, false)!;
    expect(next).not.toBeNull();
    expect(local.saveActive(next)).toBe(true);
    expect(initialPreparationStep(openLocalData().active!)).toBeNull();
    expect(openLocalData().active?.matchId).toBe('A');
    expect(openLocalData().matches).toEqual([]);
    expect(openLocalData().active?.events).toEqual([]);
  });

  it('resumes the opponent editor after a reload between confirmed lineups', () => {
    let local = openLocalData();
    expect(local.createPreparedMatch(draft('A', true))).toBe(true);
    expect(local.saveActive(confirmOwnPreparation(local.active!, 'A', ownLineup, true)!)).toBe(true);
    local = openLocalData();
    expect(initialPreparationStep(local.active!)).toBe('opponent');
    expect(local.active?.oppRoster).toEqual(opponentRoster);
    expect(local.saveActive(confirmOpponentPreparation(local.active!, 'A', opponentLineup)!)).toBe(true);
    expect(initialPreparationStep(openLocalData().active!)).toBeNull();
    expect(local.active?.oppLineups?.[1].capture).toEqual({ kind: 'start' });
    expect(local.active?.lineups[1]).toEqual(ownLineup);
    expect(local.matches).toEqual([]);
  });

  it('rejects invalid/wrong-ID or out-of-order lineup confirmation', () => {
    const game = draft('A', true);
    expect(confirmOwnPreparation(game, 'B', ownLineup, true)).toBeNull();
    expect(confirmOwnPreparation(game, 'A', ownLineup, false)).toBeNull();
    expect(
      confirmOwnPreparation(game, 'A', { ...ownLineup, positions: ['A', 'A', 'C', 'D', 'E', 'F'] }, true),
    ).toBeNull();
    expect(confirmOpponentPreparation(game, 'A', opponentLineup)).toBeNull();
    const confirmed = confirmOwnPreparation(game, 'A', ownLineup, true)!;
    expect(
      confirmOpponentPreparation(confirmed, 'A', { ...opponentLineup, nums: ['1', '1', '3', '4', '5', '6'] }),
    ).toBeNull();
    expect(confirmOpponentPreparation({ ...confirmed, oppScout: false }, 'A', opponentLineup)).toBeNull();
  });

  it('preserves the prior match and archives once at successful roster confirmation', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(draft('A'))).toBe(true);
    const a = { ...draft('A'), lineups: { 1: ownLineup }, events: [point('a', 'own')] };
    expect(local.saveActive(a)).toBe(true);
    const before = new Map(memory);
    fail = true;
    expect(local.createPreparedMatch(draft('B', true))).toBe(false);
    expect(memory).toEqual(before);
    fail = false;
    expect(local.createPreparedMatch(draft('B', true))).toBe(true);
    expect(local.createPreparedMatch(draft('B', true))).toBe(false);
    expect(local.matches.map((m) => m.id)).toEqual(['A']);
    expect(local.matches[0].state).toEqual(a);
    expect(local.saveActive(confirmOwnPreparation(local.active!, 'B', ownLineup, true)!)).toBe(true);
    expect(local.matches.map((m) => m.id)).toEqual(['A']);
  });

  it('retains the prepared snapshot if lineup persistence fails, and retries the same match', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(draft('A', true))).toBe(true);
    const next = confirmOwnPreparation(local.active!, 'A', ownLineup, true)!;
    const before = new Map(memory);
    fail = true;
    expect(local.saveActive(next)).toBe(false);
    expect(memory).toEqual(before);
    expect(initialPreparationStep(openLocalData().active!)).toBe('own');
    fail = false;
    expect(local.saveActive(next)).toBe(true);
    expect(initialPreparationStep(openLocalData().active!)).toBe('opponent');
  });

  it('reconfirms rosters of the same unplayed match without making an archive', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(draft('A', true))).toBe(true);
    expect(local.saveActive(confirmOwnPreparation(local.active!, 'A', ownLineup, true)!)).toBe(true);
    const changed = { ...draft('A', true), opponentName: 'New opponent name' };
    const next = reconfirmPreparation(local.active!, changed)!;
    expect(next.lineups[1]).toEqual(ownLineup);
    expect(local.saveActive(next)).toBe(true);
    expect(local.matches).toEqual([]);
    expect(local.active?.opponentName).toBe(changed.opponentName);
    const newTeam = { ...changed, teamId: 'different' };
    expect(reconfirmPreparation(local.active!, newTeam)?.lineups).toEqual({});
    expect(reconfirmPreparation(local.active!, draft('B'))).toBeNull();
  });

  it('does not re-enter preparation or overwrite historical, pending or first-serve states', () => {
    const confirmed = confirmOwnPreparation(draft('A', true), 'A', ownLineup, true)!;
    const pending = {
      id: 'r',
      set: 1,
      servingTeam: 'own',
      step: 'our_attack',
      actions: [],
      history: [],
    } as NonNullable<GameState['pending']>;
    const states = [
      { ...confirmed, events: [point('p', 'own')] },
      { ...confirmed, pending },
      { ...confirmed, lineups: { 1: { ...ownLineup, firstServe: 'own' as const } } },
      { ...confirmed, setHistory: [{ own: 25, opponent: 20 }], sets: { own: 1, opponent: 0 } },
    ];
    for (const state of states) {
      // The creation-only contract is retained. IDS-136 permits preparation before actual actions in the current set.
      expect(confirmOwnPreparation(state, 'A', ownLineup, true)).toBeNull();
      expect(confirmOpponentPreparation(state, 'A', opponentLineup)).toBeNull();
      expect(reconfirmPreparation(state, draft('A', true))).toBeNull();
    }
    expect(initialPreparationStep(states[0])).toBeNull();
    expect(initialPreparationStep(makeGame())).toBeNull();
  });

  it('requires an unchanged lifecycle snapshot before confirming prepared lineups', () => {
    const local = openLocalData();
    expect(local.createPreparedMatch(draft('A', true))).toBe(true);
    expect(local.isLifecycleCurrent()).toBe(true);
    const other = { id: 'legacy', teamId: null, teamName: 'Other', savedAt: 1, state: makeGame() };
    memory.set('indoorstats_matches', JSON.stringify([other]));
    const before = new Map(memory);
    expect(local.isLifecycleCurrent()).toBe(false);
    expect(memory).toEqual(before);
    expect(openLocalData().isLifecycleCurrent()).toBe(true);
  });

  it('renders the prepared current card and the correct unfinished editor from stored snapshots', () => {
    const state = draft('A', true);
    const noop = () => {};
    const home = renderToStaticMarkup(
      createElement(Home, {
        state,
        matches: [],
        lifecycleBlocked: false,
        onResume: noop,
        onResumeSaved: noop,
        onDelete: noop,
        onNew: noop,
        onOpen: noop,
        onTeam: noop,
        onSettings: noop,
        onHistory: noop,
      }),
    );
    expect(home).toContain('Prepared match');
    expect(home).toContain('data-resume-btn');
    const render = (s: GameState) =>
      renderToStaticMarkup(
        createElement(PreparedLineups, {
          state: s,
          onSaveOwn: () => true,
          onSaveOpponent: () => true,
          onClose: noop,
          onComplete: noop,
        }),
      );
    expect(render(state)).toContain('data-set-preparation');
    expect(render(state)).toContain('data-preparation-team="own"');
    expect(render(state)).toContain('data-preparation-team="opponent"');
    const ownConfirmed = confirmOwnPreparation(state, 'A', ownLineup, true)!;
    expect(render(ownConfirmed)).toContain('Confirmed');
    expect(render(ownConfirmed)).toContain('Not confirmed');
    expect(render(ownConfirmed)).toContain('Opponent starting lineup');
  });

  it('IDS-180: opens the own roster from the set overview, only where a roster action is provided', () => {
    const noop = () => {};
    const render = (onRoster?: () => void) =>
      renderToStaticMarkup(
        createElement(PreparedLineups, {
          state: draft('A', true),
          onSaveOwn: () => true,
          onSaveOpponent: () => true,
          onClose: noop,
          onComplete: noop,
          onRoster,
        }),
      );
    expect(render(noop)).toContain('data-team-roster');
    expect(render()).not.toContain('data-team-roster');
  });
});

describe('IDS-146 RV-B04 subsequent opponent preparation', () => {
  function later(set: number, overrides: Partial<GameState> = {}): GameState {
    const history = Array.from({ length: set - 1 }, (_, i) =>
      i % 2 === 0 ? { own: 25, opponent: 10 } : { own: 10, opponent: 25 },
    );

    return {
      ...makeGame(),
      matchId: 'later-match',
      setHistory: history,
      sets: {
        own: history.filter((s) => s.own > s.opponent).length,
        opponent: history.filter((s) => s.opponent > s.own).length,
      },
      oppScout: true,
      oppRoster: opponentRoster,
      oppLineups: { 1: opponentLineup },
      ...overrides,
    };
  }

  const pending = {
    id: 'r',
    set: 2,
    servingTeam: 'own',
    step: 'our_attack',
    actions: [],
    history: [],
  } as NonNullable<GameState['pending']>;

  it.each([2, 3, 4, 5])('requires a fresh opponent lineup for set %i', (set) => {
    expect(requiresOpponentPreparation(later(set))).toBe(true);
  });

  it('retains the obligation after own lineup confirmation', () => {
    const state = later(2, {
      lineups: { 1: ownLineup, 2: ownLineup },
    });
    expect(requiresOpponentPreparation(state)).toBe(true);
  });

  it('does not activate opponent scouting for an opt-out match', () => {
    expect(requiresOpponentPreparation(later(2, { oppScout: false }))).toBe(false);
  });

  it('does not require another preparation after match completion', () => {
    const state = later(4, {
      sets: { own: 3, opponent: 0 },
      setHistory: Array.from({ length: 3 }, () => ({
        own: 25,
        opponent: 10,
      })),
    });
    expect(requiresOpponentPreparation(state)).toBe(false);
  });

  it('accepts a confirmed opponent lineup in the current set', () => {
    const state = later(2, {
      oppLineups: { 1: opponentLineup, 2: opponentLineup },
    });
    expect(requiresOpponentPreparation(state)).toBe(false);
  });

  it('does not retroactively block an already played legacy set', () => {
    const state = later(2, {
      matchId: undefined,
      events: [point('played', 'own', 2)],
    });
    expect(requiresOpponentPreparation(state)).toBe(false);
  });

  it('does not replace a current pending rally with preparation', () => {
    expect(requiresOpponentPreparation(later(2, { pending }))).toBe(false);
  });

  it('does not replace a current last-rally snapshot', () => {
    const state = later(2, {
      lastRally: { set: 2, rallyId: 'r', pending },
    });
    expect(requiresOpponentPreparation(state)).toBe(false);
  });

  it('does not confuse previous-set events with current-set play', () => {
    const state = later(2, {
      events: [point('previous', 'own', 1)],
      lastRally: {
        set: 1,
        rallyId: 'r',
        pending: { ...pending, set: 1 },
      },
    });
    expect(requiresOpponentPreparation(state)).toBe(true);
  });

  it('leaves the existing first-set preparation contract unchanged', () => {
    const state = draft('A', true);
    expect(requiresOpponentPreparation(state)).toBe(false);
    expect(initialPreparationStep(state)).toBe('own');
  });
});

describe('IDS-136 shared set preparation', () => {
  function stateFor(set: number, scouting = true): GameState {
    const history = Array.from({ length: set - 1 }, (_, i) =>
      i % 2 === 0 ? { own: 25, opponent: 10 } : { own: 10, opponent: 25 },
    );
    return {
      ...draft('test', scouting),
      setHistory: history,
      sets: {
        own: history.filter((s) => s.own > s.opponent).length,
        opponent: history.filter((s) => s.own < s.opponent).length,
      },
      events: history.map((_, i) => point('past-' + i, 'own', i + 1)),
      lineups: Object.fromEntries(
        history.map((_, i) => [i + 1, { ...ownLineup, firstServe: i % 2 ? 'own' : 'opponent' }]),
      ),
      oppLineups: Object.fromEntries(history.map((_, i) => [i + 1, opponentLineup])),
    };
  }
  it.each([1, 2, 3, 4, 5])('accepts both orders and preserves earlier sets in set %i', (set) => {
    const before = stateFor(set);
    const expectedFirstServe = set === 1 || set === 5 ? null : set % 2 ? 'opponent' : 'own';
    const ownFirst = confirmSetOwnPreparation(before, 'test', ownLineup)!;
    expect(initialPreparationStep(ownFirst)).toBe('opponent');
    const oppFirst = confirmSetOpponentPreparation(before, 'test', opponentLineup)!;
    expect(initialPreparationStep(oppFirst)).toBe('own');
    const after = confirmSetOwnPreparation(oppFirst, 'test', ownLineup)!;
    expect(after).toEqual(confirmSetOpponentPreparation(ownFirst, 'test', opponentLineup));
    expect(initialPreparationStep(after)).toBeNull();
    expect(after.lineups[set].firstServe).toBe(expectedFirstServe);
    expect(after.events).toEqual(before.events);
    expect(after.setHistory).toEqual(before.setHistory);
    for (let n = 1; n < set; n++) {
      expect(after.lineups[n]).toEqual(before.lineups[n]);
      expect(after.oppLineups?.[n]).toEqual(before.oppLineups?.[n]);
    }
    expect(after.oppLineups?.[set].capture).toEqual({ kind: 'start' });
  });

  it('can confirm an own-only set and protects a played set from both editors', () => {
    const state = stateFor(2, false);
    const own = confirmSetOwnPreparation(state, 'test', ownLineup)!;
    expect(initialPreparationStep(own)).toBeNull();
    expect(confirmSetOpponentPreparation(own, 'test', opponentLineup)).toBeNull();
    const played = { ...stateFor(2), events: [point('already played', 'own', 2)] };
    expect(canEditSetPreparation(played)).toBe(false);
    expect(confirmSetOwnPreparation(played, 'test', ownLineup)).toBeNull();
    expect(confirmSetOpponentPreparation(played, 'test', opponentLineup)).toBeNull();
  });

  it('allows changing the starting positions after serve preselection, but protects a begun rally', () => {
    const state = stateFor(1);
    const confirmed = confirmSetOwnPreparation(state, 'test', ownLineup)!;
    const pending = { id: 'r', set: 1, servingTeam: 'own', step: 'our_serve', actions: [], history: [] } as NonNullable<
      GameState['pending']
    >;
    const preselected = {
      ...confirmed,
      lineups: { 1: { ...confirmed.lineups[1], firstServe: 'own' as const } },
      pending,
    };
    expect(canEditSetPreparation(preselected)).toBe(true);
    const changed = { ...ownLineup, positions: ['B', 'A', 'C', 'D', 'E', 'F'] };
    const next = confirmSetOwnPreparation(preselected, 'test', changed)!;
    expect(next.lineups[1].positions).toEqual(changed.positions);
    expect(next.lineups[1].firstServe).toBe('own');
    expect(next.pending).toBeNull();
    const started = { ...preselected, pending: { ...pending, actions: [attack('action', 'play', null, 1)] } };
    expect(confirmSetOwnPreparation(started, 'test', changed)).toBeNull();
    expect(confirmSetOpponentPreparation(started, 'test', opponentLineup)).toBeNull();
  });
});
