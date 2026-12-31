import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveMatchEditor } from '../../src/features/roster/LiveMatchEditor';
import { renderRallyTrail } from '../../src/features/live/RallyView';
import { t } from '../../src/shared/i18n/i18n';
import {
  commitRosterDraft,
  createRosterDraft,
  isRosterDraftFullySaved,
  planRosterSave,
} from '../../src/application/roster/rosterAutosave';
import { activePlayers } from '../../src/domain/roster/roster';
import { calculateStats } from '../../src/domain/analysis/matchStats';
import { openLocalData } from '../../src/infrastructure/persistence/storage';
import type { RosterDraft } from '../../src/contracts/resume';
import type { GameState } from '../../src/contracts/match';
import type { PendingRally, StatEvent } from '../../src/contracts/events';
import type { Player } from '../../src/contracts/lineup';
import { attack, makeGame } from '../fixtures/game';

const player = (id: string, number: string): Player => ({ id, number, name: id, role: 'outside' });
const bench = [player('G', '7'), player('H', '8')];
const edit = (draft: RosterDraft, id: string, changes: Partial<Player>): RosterDraft => ({
  ...draft,
  players: draft.players.map((p) => (p.id === id ? { ...p, ...changes } : p)),
});
const select = (draft: RosterDraft, ...ids: string[]): RosterDraft => ({
  ...draft,
  selected: [...draft.selected, ...ids],
});
const remove = (draft: RosterDraft, id: string): RosterDraft => ({
  ...draft,
  selected: draft.selected.filter((x) => x !== id),
});
const empty = new Set<string>();

afterEach(() => {
  vi.unstubAllGlobals();
});

function memoryStorage(initial: GameState) {
  const records = new Map<string, string>([['indoorstats_match', JSON.stringify(initial)]]);
  let quota = false;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (quota) throw new DOMException('Synthetic quota limit', 'QuotaExceededError');
      records.set(key, value);
    },
  });
  return {
    records,
    setQuota: (value: boolean) => {
      quota = value;
    },
  };
}

describe('IDS-125 · live roster autosave transaction', () => {
  it('does not write an unchanged or invalid draft, and retains legacy dates', () => {
    const base = { ...makeGame(), matchDate: '2026-01-01T10:00:00Z' };
    const draft = createRosterDraft(base, bench);
    const save = vi.fn(() => true);
    expect(commitRosterDraft(base, draft, empty, save)).toEqual({ kind: 'unchanged' });
    expect(commitRosterDraft(base, { ...draft, opponent: ' ' }, empty, save).kind).toBe('invalid');
    expect(commitRosterDraft(base, { ...draft, date: '' }, empty, save).kind).toBe('invalid');
    expect(commitRosterDraft(base, { ...draft, selected: [...draft.selected, 'missing'] }, empty, save).kind).toBe(
      'invalid',
    );
    expect(save).not.toHaveBeenCalled();
    const plan = planRosterSave(base, { ...draft, opponent: ' Next opponent ' });
    expect(plan.kind).toBe('ready');
    if (plan.kind === 'ready')
      expect(plan.next).toMatchObject({ opponentName: 'Next opponent', matchDate: base.matchDate });
  });

  it('commits two successive checkbox changes to the latest state and reloads both', () => {
    const base = makeGame([attack('a', 'kill', 'own')]);
    memoryStorage(base);
    const local = openLocalData();
    let confirmed = base;
    const save = vi.fn((expected: GameState, next: GameState) => {
      if (expected !== confirmed || !local.saveActive(next)) return false;
      confirmed = next;
      return true;
    });
    const first = commitRosterDraft(confirmed, select(createRosterDraft(confirmed, bench), 'G'), empty, save);
    expect(first.kind).toBe('saved');
    const second = commitRosterDraft(confirmed, select(createRosterDraft(confirmed, bench), 'H'), empty, save);
    expect(second.kind).toBe('saved');
    expect(save).toHaveBeenCalledTimes(2);
    const loaded = openLocalData().active!;
    expect(activePlayers(loaded).map((p) => p.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(loaded.events).toEqual(base.events);
    expect(loaded.lineups).toEqual(base.lineups);
  });

  it('keeps new blank rows and duplicate-number swaps local until the whole draft is valid', () => {
    const base = { ...makeGame(), players: [...makeGame().players, ...bench] };
    const draft = createRosterDraft(base, [player('N', '')]);
    const save = vi.fn(() => true);
    expect(commitRosterDraft(base, select(draft, 'N'), empty, save).kind).toBe('invalid');
    const intermediate = edit(draft, 'G', { number: '08' });
    expect(commitRosterDraft(base, intermediate, empty, save).kind).toBe('invalid');
    expect(save).not.toHaveBeenCalled();
    const result = commitRosterDraft(base, edit(intermediate, 'H', { number: '7' }), empty, save);
    expect(result.kind).toBe('saved');
    if (result.kind === 'saved') expect(result.state.players.slice(-2).map((p) => p.number)).toEqual(['08', '7']);
    expect(base.players.slice(-2).map((p) => p.number)).toEqual(['7', '8']);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('autosaves 14, 15 and 18 players, including historical bench reactivation', () => {
    const benchPool = Array.from({ length: 12 }, (_, i) => player(`P${i}`, String(i + 7)));
    const base = makeGame([{ ...attack('historical', 'kill'), playerId: benchPool[8].id }]);
    base.activeRosterIds = base.players.map((p) => p.id);
    base.players.push(benchPool[8]);
    memoryStorage(base);
    const local = openLocalData();
    let confirmed = base;
    const save = vi.fn((expected: GameState, next: GameState) => {
      if (expected !== confirmed || !local.saveActive(next)) return false;
      confirmed = next;
      return true;
    });
    let count = 6;
    for (const nextCount of [14, 15, 18]) {
      const draft = select(
        createRosterDraft(confirmed, benchPool),
        ...benchPool.slice(count - 6, nextCount - 6).map((p) => p.id),
      );
      expect(commitRosterDraft(confirmed, draft, empty, save).kind).toBe('saved');
      const loaded = openLocalData().active!;
      expect(activePlayers(loaded)).toHaveLength(nextCount);
      expect(loaded.events).toEqual(base.events);
      expect(loaded.lineups).toEqual(base.lineups);
      count = nextCount;
    }
    expect(confirmed.players.filter((p) => p.id === benchPool[8].id)).toEqual([benchPool[8]]);
    expect(save).toHaveBeenCalledTimes(3);
  });

  it('protects current court and history, but allows confirmed historical bench deselection', () => {
    const game = makeGame([{ ...attack('g', 'kill'), playerId: 'G' }]);
    const base = { ...game, players: [...game.players, ...bench] };
    const draft = createRosterDraft(base, []);
    const save = vi.fn(() => true);
    expect(commitRosterDraft(base, remove(draft, 'A'), new Set(['A']), save).kind).toBe('invalid');
    expect(commitRosterDraft(base, remove(draft, 'G'), empty, save).kind).toBe('invalid');
    const pending: GameState = {
      ...base,
      pending: { id: 'r', set: 1, step: 'our_attack', servingTeam: 'own', actions: [], history: [] },
    };
    expect(commitRosterDraft(pending, remove(createRosterDraft(pending, []), 'H'), empty, save).kind).toBe('invalid');
    expect(save).not.toHaveBeenCalled();
    const result = commitRosterDraft(base, remove(draft, 'G'), new Set(['G']), save);
    expect(result.kind).toBe('saved');
    if (result.kind === 'saved') {
      expect(activePlayers(result.state).map((p) => p.id)).not.toContain('G');
      expect(result.state.players.find((p) => p.id === 'G')).toEqual(bench[0]);
      expect(result.state.events).toBe(base.events);
      expect(result.state.lineups).toBe(base.lineups);
    }
  });

  it('keeps the previous saved state on quota failure, and retries the same draft safely', () => {
    const base = makeGame();
    const memory = memoryStorage(base);
    const local = openLocalData();
    const draft = select(createRosterDraft(base, bench), 'G');
    const save = (_expected: GameState, next: GameState) => local.saveActive(next);
    memory.setQuota(true);
    expect(commitRosterDraft(base, draft, empty, save)).toEqual({ kind: 'failed' });
    expect(openLocalData().active).toEqual(base);
    memory.setQuota(false);
    expect(commitRosterDraft(base, draft, empty, save).kind).toBe('saved');
    expect(activePlayers(openLocalData().active!).map((p) => p.id)).toContain('G');
  });

  it('does not overwrite a newer tab, even on retry; discarding only the unsaved draft keeps committed changes', () => {
    const base = makeGame();
    const memory = memoryStorage(base);
    const local = openLocalData();
    const save = (_expected: GameState, next: GameState) => local.saveActive(next);
    const result = commitRosterDraft(base, select(createRosterDraft(base, bench), 'G'), empty, save);
    expect(result.kind).toBe('saved');
    if (result.kind !== 'saved') throw new Error('Expected successful first transaction');
    const confirmed = result.state;
    const unsaved = select(createRosterDraft(confirmed, bench), 'H');
    const other = openLocalData();
    expect(other.saveActive({ ...confirmed, opponentName: 'Other tab' })).toBe(true);
    const externalBytes = memory.records.get('indoorstats_match');
    expect(commitRosterDraft(confirmed, unsaved, empty, save).kind).toBe('failed');
    expect(commitRosterDraft(confirmed, unsaved, empty, save).kind).toBe('failed');
    expect(memory.records.get('indoorstats_match')).toBe(externalBytes);
    expect(activePlayers(openLocalData().active!).map((p) => p.id)).toContain('G');
    expect(activePlayers(openLocalData().active!).map((p) => p.id)).not.toContain('H');
  });
});

describe('IDS-180 · match details without the Team button', () => {
  it('keeps opponent name and match date editable in the roster opened from the team view', () => {
    const state = makeGame();
    const html = renderToStaticMarkup(
      createElement(LiveMatchEditor, {
        state,
        teamPlayers: bench,
        compact: true,
        keepOpenUntilSaved: true,
        onSave: () => false,
        onClose: () => {},
        isStorageCurrent: () => true,
        getSavedState: () => state,
      }),
    );
    expect(html).toContain('data-setup-opp');
    expect(html).toContain(t('Subs per set'));
  });
});

describe('IDS-125 · live roster presentation', () => {
  const render = (state: GameState, saved: GameState) =>
    renderToStaticMarkup(
      createElement(LiveMatchEditor, {
        state,
        teamPlayers: bench,
        onSave: () => false,
        onClose: () => {},
        isStorageCurrent: () => true,
        getSavedState: () => saved,
      }),
    );

  it('shows a close action and a confirmed save status without a general save/cancel pair', () => {
    const state = makeGame([attack('a', 'kill')]);
    const html = render(state, state);
    expect(html).toContain(`aria-label="${t('Close roster')}"`);
    expect(html).toContain(t('Roster saved'));
    expect(html).not.toContain(`>${t('Save')}</button>`);
    expect(html).not.toContain(`>${t('Cancel')}</button>`);
    expect(html.match(/role="img"/g)).toHaveLength(1);
  });

  it('does not claim unsaved events as statistics or as a confirmed roster save', () => {
    const saved = makeGame();
    const state = { ...saved, events: [attack('unsaved', 'kill')] };
    const html = render(state, saved);
    expect(html).toContain(t('Roster not saved'));
    expect(html).not.toContain('role="img"');
  });
});

describe('IDS-125 A12–A14 · correction of referenced jersey numbers', () => {
  it('saves a referenced number correction, reuses the old number and keeps statistics assigned by ID after reload', () => {
    const base = makeGame([attack('a', 'kill', 'own')]);
    memoryStorage(base);
    const local = openLocalData();
    const save = (_expected: GameState, next: GameState) => local.saveActive(next);
    const first = commitRosterDraft(base, edit(createRosterDraft(base, bench), 'A', { number: '12' }), empty, save);
    expect(first.kind).toBe('saved');
    if (first.kind !== 'saved') throw new Error('Expected number correction');
    const second = commitRosterDraft(
      first.state,
      select(edit(createRosterDraft(first.state, bench), 'G', { number: '1' }), 'G'),
      empty,
      save,
    );
    expect(second.kind).toBe('saved');
    if (second.kind !== 'saved') throw new Error('Expected old number reuse');
    expect(second.state.events).toBe(base.events);
    expect(second.state.lineups).toBe(base.lineups);
    const loaded = openLocalData().active!;
    expect(loaded.players.find((p) => p.id === 'A')?.number).toBe('12');
    expect(loaded.players.find((p) => p.id === 'G')?.number).toBe('1');
    const withNewEvent = {
      ...loaded,
      events: [...loaded.events, { ...attack('g', 'err', 'opponent'), playerId: 'G' }],
    };
    const stats = calculateStats(withNewEvent, null);
    expect(stats.players.find((row) => row.player.id === 'A')?.attack).toMatchObject({ total: 1, plus: 1 });
    expect(stats.players.find((row) => row.player.id === 'G')?.attack).toMatchObject({ total: 1, minus: 1 });
    expect(base.players[0].number).toBe('1');
  });

  it('allows corrected names and atomic number swaps after playing, but no duplicate numbers or a libero on court', () => {
    const base = makeGame([attack('a', 'kill')]);
    const draft = createRosterDraft(base, []);
    const save = vi.fn(() => true);
    expect(commitRosterDraft(base, edit(draft, 'A', { number: '02' }), empty, save).kind).toBe('invalid');
    expect(commitRosterDraft(base, edit(draft, 'A', { role: 'libero' }), empty, save).kind).toBe('invalid');
    expect(save).not.toHaveBeenCalled();
    expect(commitRosterDraft(base, edit(draft, 'A', { name: 'Different', role: 'outside' }), empty, save).kind).toBe(
      'saved',
    );
    const result = commitRosterDraft(base, edit(edit(draft, 'A', { number: '2' }), 'B', { number: '1' }), empty, save);
    expect(result.kind).toBe('saved');
    if (result.kind === 'saved') {
      expect(result.state.players.slice(0, 2).map((p) => [p.id, p.number])).toEqual([
        ['A', '2'],
        ['B', '1'],
      ]);
      expect(result.state.events).toBe(base.events);
      expect(result.state.lineups).toBe(base.lineups);
    }
  });

  it('keeps reference-only players without a statistics icon and allows every field to be edited', () => {
    const state = makeGame([attack('a', 'kill')]);
    const html = renderToStaticMarkup(
      createElement(LiveMatchEditor, {
        state,
        teamPlayers: bench,
        onSave: () => false,
        onClose: () => {},
        isStorageCurrent: () => true,
        getSavedState: () => state,
      }),
    );
    const a = html.split('data-roster-row="A"')[1].split('data-roster-row="B"')[0];
    const b = html.split('data-roster-row="B"')[1].split('data-roster-row="C"')[0];
    expect(a).toContain('role="img"');
    expect(b).not.toContain('role="img"');
    expect(a.match(/<input[^>]*inputMode="numeric"[^>]*>/i)?.[0]).toBeDefined();
    expect(a.match(/<input[^>]*inputMode="numeric"[^>]*>/i)?.[0]).not.toMatch(/readonly/i);
    expect(a.match(/<input[^>]*data-roster-name[^>]*>/i)?.[0]).not.toMatch(/readonly/i);
    expect(a).not.toContain('<details');
    expect(b).not.toContain('<details');
  });
});

describe('IDS-125 RV-B01 · rally breadcrumbs follow player identity', () => {
  const stat = (
    id: string,
    playerId: string,
    skill: StatEvent['skill'],
    code: NonNullable<StatEvent['code']>,
  ): StatEvent => ({
    kind: 'stat',
    id,
    playerId,
    skill,
    code,
    set: 1,
    rallyId: 'r',
    grade: 'zero',
    point: null,
    timestamp: 1000,
  });
  const pending: PendingRally = {
    id: 'r',
    set: 1,
    servingTeam: 'opponent',
    step: 'opp_attack',
    actions: [stat('pass', 'A', 'pass', '+'), stat('set', 'A', 'set', 'play'), stat('attack', 'B', 'attack', 'play')],
    trail: ['#1 A pass +', '#2 B attack in play', 'We dig #1', 'Our freeball'],
    history: [
      { step: 'opp_serve', actionCount: 0, trailCount: 0 },
      { step: 'our_attack', actionCount: 1, trailCount: 1 },
      { step: 'opp_attack', actionCount: 3, trailCount: 2 },
      { step: 'our_attack', actionCount: 3, trailCount: 3 },
    ],
  };

  it('resolves pending and Back snapshots after number correction, reuse and reload without changing their events or text', () => {
    const base = { ...makeGame(), pending, lastRally: { set: 1, rallyId: 'r', pending } };
    memoryStorage(base);
    const local = openLocalData();
    const draft = edit(edit(createRosterDraft(base, []), 'A', { number: '12' }), 'B', { number: '1' });
    const result = commitRosterDraft(base, draft, empty, (_expected, next) => local.saveActive(next));
    expect(result.kind).toBe('saved');
    const loaded = openLocalData().active!;
    const expected = [
      t('{who} pass {c}', { who: '#12 A', c: '+' }),
      t('{who} attack {c}', { who: '#1 B', c: t('in play') }),
      'We dig #1',
      'Our freeball',
    ];
    expect(renderRallyTrail(loaded.pending!, loaded.players)).toEqual(expected);
    expect(renderRallyTrail(loaded.lastRally!.pending, loaded.players)).toEqual(expected);
    expect(loaded.pending).toEqual(pending);
    expect(loaded.lastRally!.pending).toEqual(pending);
  });

  it('resolves direct serve crumbs but preserves opponent reception attribution', () => {
    const players = makeGame().players.map((p) => (p.id === 'A' ? { ...p, number: '12' } : p));
    const serve = stat('serve', 'A', 'serve', '!');
    const rally: PendingRally = {
      id: 'r',
      set: 1,
      servingTeam: 'own',
      step: 'opp_attack',
      actions: [serve],
      trail: ['#1 A serve !'],
      history: [{ step: 'our_serve', actionCount: 0, trailCount: 0 }],
    };
    expect(renderRallyTrail(rally, players)).toEqual([t('{who} serve {c}', { who: '#12 A', c: '!' })]);
    const opponent = { ...rally, actions: [{ ...serve, oppPass: '!' as const }], trail: ['Their pass !'] };
    expect(renderRallyTrail(opponent, players)).toEqual(opponent.trail);
  });

  it('preserves ambiguous legacy crumbs, missing identities and inconsistent action intervals', () => {
    const players = makeGame().players.map((p) => (p.id === 'A' ? { ...p, number: '12' } : p));
    const legacy = { ...pending, history: pending.history.map(({ trailCount, ...h }) => h) };
    expect(renderRallyTrail(legacy, players)).toEqual(pending.trail);
    const missing = players.filter((p) => p.id !== 'A');
    expect(renderRallyTrail(pending, missing)[0]).toBe(pending.trail![0]);
    const invalid = { ...pending, history: pending.history.map((h, i) => (i === 1 ? { ...h, actionCount: 0 } : h)) };
    expect(renderRallyTrail(invalid, players)[0]).toBe(pending.trail![0]);
  });
});

describe('IDS-125 RV-B02 · no-op recovery checks the confirmed storage snapshot', () => {
  it('allows recovery to the saved draft after quota failure without a new write, even if writes still fail', () => {
    const base = makeGame();
    const memory = memoryStorage(base);
    const local = openLocalData();
    const original = createRosterDraft(base, bench);
    const persist = vi.fn((_expected: GameState, next: GameState) => local.saveActive(next));
    memory.setQuota(true);
    expect(commitRosterDraft(base, select(original, 'G'), empty, persist, local.isActiveCurrent).kind).toBe('failed');
    expect(local.isActiveCurrent()).toBe(true);
    expect(commitRosterDraft(base, original, empty, persist, local.isActiveCurrent)).toEqual({ kind: 'unchanged' });
    expect(persist).toHaveBeenCalledTimes(1);
    expect(openLocalData().active).toEqual(base);
  });

  it('does not confirm an unchanged draft after an external write and does not display a saved status', () => {
    const base = makeGame();
    const memory = memoryStorage(base);
    const local = openLocalData();
    const original = createRosterDraft(base, bench);
    const persist = vi.fn((_expected: GameState, next: GameState) => local.saveActive(next));
    expect(openLocalData().saveActive({ ...base, opponentName: 'Other tab' })).toBe(true);
    const externalBytes = memory.records.get('indoorstats_match');
    expect(commitRosterDraft(base, select(original, 'G'), empty, persist, local.isActiveCurrent).kind).toBe('failed');
    expect(commitRosterDraft(base, original, empty, persist, local.isActiveCurrent).kind).toBe('failed');
    expect(persist).toHaveBeenCalledTimes(1);
    expect(memory.records.get('indoorstats_match')).toBe(externalBytes);
    const html = renderToStaticMarkup(
      createElement(LiveMatchEditor, {
        state: base,
        teamPlayers: bench,
        onSave: persist,
        onClose: () => {},
        getSavedState: () => base,
        isStorageCurrent: local.isActiveCurrent,
      }),
    );
    expect(html).toContain(t('Roster not saved'));
  });
});

describe('IDS-146 B06.1 saved roster resume', () => {
  it('recognizes a clean roster including its existing bench', () => {
    const base = makeGame();
    const draft = createRosterDraft(base, bench);

    expect(isRosterDraftFullySaved(base, draft, bench)).toBe(true);
  });

  it('recognizes a successfully committed roster edit', () => {
    const base = makeGame();
    const changed = {
      ...createRosterDraft(base, bench),
      subLimit: base.subLimit + 1,
    };

    const plan = planRosterSave(base, changed);
    expect(plan.kind).toBe('ready');

    if (plan.kind !== 'ready') throw new Error('Invalid fixture');

    const normalized = createRosterDraft(plan.next, bench);

    expect(isRosterDraftFullySaved(plan.next, normalized, bench)).toBe(true);
    expect(isRosterDraftFullySaved(base, changed, bench)).toBe(false);
  });

  it('retains incomplete and invalid raw input', () => {
    const base = makeGame();
    const draft = createRosterDraft(base, bench);

    expect(
      isRosterDraftFullySaved(
        base,
        {
          ...draft,
          opponent: '',
        },
        bench,
      ),
    ).toBe(false);

    expect(
      isRosterDraftFullySaved(
        base,
        {
          ...draft,
          date: '',
        },
        bench,
      ),
    ).toBe(false);
  });

  it('retains unsaved edits of unselected bench players', () => {
    const base = makeGame();
    const draft = edit(createRosterDraft(base, bench), 'G', { name: 'Unsaved bench name' });

    expect(planRosterSave(base, draft).kind).toBe('unchanged');
    expect(isRosterDraftFullySaved(base, draft, bench)).toBe(false);
  });

  it('retains a new unselected player absent from confirmed storage', () => {
    const base = makeGame();
    const draft = createRosterDraft(base, bench);

    const extra = {
      ...draft,
      players: [...draft.players, player('New', '99')],
    };

    expect(planRosterSave(base, extra).kind).toBe('unchanged');
    expect(isRosterDraftFullySaved(base, extra, bench)).toBe(false);
  });

  it('does not discard a raw opponent value normalized by the save plan', () => {
    const base = makeGame();
    const draft = {
      ...createRosterDraft(base, bench),
      opponent: ' ' + base.opponentName + ' ',
    };

    expect(planRosterSave(base, draft).kind).toBe('unchanged');
    expect(isRosterDraftFullySaved(base, draft, bench)).toBe(false);
  });

  it('accepts different display ordering without losing identities', () => {
    const base = makeGame();
    const draft = createRosterDraft(base, bench);

    const reordered = {
      ...draft,
      players: [...draft.players].reverse(),
      selected: [...draft.selected].reverse(),
    };

    expect(isRosterDraftFullySaved(base, reordered, bench)).toBe(true);
  });

  it('rejects duplicate or unknown draft identities', () => {
    const base = makeGame();
    const draft = createRosterDraft(base, bench);

    expect(
      isRosterDraftFullySaved(
        base,
        {
          ...draft,
          selected: [...draft.selected, draft.selected[0]],
        },
        bench,
      ),
    ).toBe(false);

    expect(
      isRosterDraftFullySaved(
        base,
        {
          ...draft,
          selected: [...draft.selected, 'missing'],
        },
        bench,
      ),
    ).toBe(false);
  });
});
