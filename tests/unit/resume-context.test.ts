import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bindRestoredLive,
  readRestoredLive,
  consumeRestoredEditor,
  analysisResumeLocation,
  isSetupDraft,
  resumeLocation,
} from '../../src/application/resume/resumeContext';
import type { LiveResumeLocation, OpponentSetupResume, OwnLineupDraft, SetupDraft } from '../../src/contracts/resume';
import { openLocalData } from '../../src/infrastructure/persistence/storage';
import { emptyOppLineup } from '../../src/domain/lineup/opponentCourt';
import { defaultLineup } from '../../src/domain/lineup/court';
import { makeGame, point } from '../fixtures/game';

const MATCH = 'indoorstats_match';
const LEGACY = 'indoorstats_matches';
const prepared = (id: string) => ({
  ...makeGame(),
  matchId: id,
  teamId: 'own',
  teamName: 'Synthetic team',
  opponentName: 'Synthetic opponent',
  lineups: {},
  templateLineup: null,
});
const draft = (id = 'draft'): SetupDraft => ({
  id,
  step: 2,
  pick: 'own',
  scouting: false,
  date: '2026-03-04',
  manualOpponent: 'Partly entered',
  opponentChoice: '',
  newOpponentName: '',
  acceptedNewName: '',
  teamRoster: [],
  pool: makeGame().players.map((p, index) => ({ ...p, number: index === 1 ? '' : p.number })),
  selected: ['A', 'B'],
  nameDraft: '',
  opponent: { roster: [], lineup: null },
  opponentDirty: false,
});
const own: OwnLineupDraft = {
  lineup: { ...makeGame().lineups[1], positions: ['A', 'B', null, null, null, null], firstServe: null },
  editor: {
    libMode: 2,
    pendingPhase: 'def',
    pendingLibero: null,
    customLiberoReplaces: true,
    pendingLiberoReplaces: [{ id: 'B', slot: 1 }],
    slot: 5,
  },
};

function syntheticStorage() {
  const values = new Map<string, string>();
  let failure: string | null = null;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === failure) throw new DOMException('Synthetic quota', 'QuotaExceededError');
      values.set(key, value);
    },
  });
  return {
    values,
    fail: (key: string | null) => {
      failure = key;
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('IDS-146 A3.3 · safe pause and resume', () => {
  it('stores and deletes an incomplete creation separately without making it an active or archived match', () => {
    syntheticStorage();
    const local = openLocalData();
    expect(local.saveCreationDraft(draft())).toBe(true);
    const reload = openLocalData();
    expect(reload.active).toBeNull();
    expect(reload.matches).toEqual([]);
    expect(reload.creationDraft).toEqual(draft());
    expect(reload.saveCreationDraft(draft('different'))).toBe(false);
    expect(reload.deleteCreationDraft('different')).toBe(false);
    expect(reload.deleteCreationDraft('draft')).toBe(true);
    expect(openLocalData().creationDraft).toBeNull();
  });

  it('only consumes the matching creation draft after successfully creating its canonical match', () => {
    const memory = syntheticStorage();
    const local = openLocalData();
    expect(local.createPreparedMatch(prepared('active'))).toBe(true);
    expect(local.saveCreationDraft(draft())).toBe(true);
    expect(local.active).toEqual(prepared('active'));
    expect(local.matches).toEqual([]);
    memory.fail(MATCH);
    expect(local.createPreparedMatch(prepared('draft'))).toBe(false);
    expect(openLocalData().creationDraft).toEqual(draft());
    expect(openLocalData().active).toEqual(prepared('active'));
    memory.fail(null);
    expect(local.createPreparedMatch(prepared('draft'))).toBe(true);
    expect(openLocalData().creationDraft).toBeNull();
    expect(openLocalData().matches.map((match) => match.id)).toEqual(['active']);
  });

  it('keeps lineup, selection and invalid roster input apart from canonical data through archive switches', () => {
    syntheticStorage();
    const local = openLocalData();
    const a = prepared('A');
    expect(local.createPreparedMatch(a)).toBe(true);
    expect(local.pauseActive(a, { page: 'starting', draft: { side: 'own', own } })).toBe(true);
    const paused = openLocalData().active!;
    expect(paused.lineups).toEqual({});
    expect(resumeLocation(paused)).toEqual({ page: 'starting', draft: { side: 'own', own } });
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    const b = { ...local.active!, events: [point('recorded', 'own')] };
    const pending = {
      id: 'r',
      set: 1,
      step: 'our_attack' as const,
      servingTeam: 'own' as const,
      actions: [],
      history: [],
    };
    const invalidRoster = { players: draft().pool, selected: ['A', 'B'], opponent: '', date: '', subLimit: 8 };
    expect(
      local.pauseActive(
        { ...b, pending },
        {
          page: 'live',
          selection: { own: { key: 'r', id: 'C' }, opponent: null },
          editor: { kind: 'roster', draft: invalidRoster },
        },
      ),
    ).toBe(true);
    expect(local.resumeArchivedMatch('A').ok).toBe(true);
    expect(openLocalData().active).toEqual(paused);
    expect(local.resumeArchivedMatch('B').ok).toBe(true);
    const resumed = openLocalData().active!;
    expect(resumed.pending).toEqual(pending);
    expect(resumed.players).toEqual(b.players);
    expect(resumed.events).toEqual(b.events);
    expect(resumeLocation(resumed)).toMatchObject({ page: 'live', editor: { kind: 'roster', draft: invalidRoster } });
  });

  it('preserves analysis mode, filter and pause, and ignores metadata from a different match or set', () => {
    syntheticStorage();
    const local = openLocalData();
    const a = prepared('A');
    expect(local.createPreparedMatch(a)).toBe(true);
    const afterSet = { ...a, sets: { own: 1, opponent: 0 }, setHistory: [{ own: 25, opponent: 10 }] };
    const context = { page: 'analysis' as const, mode: 'quick' as const, filter: 1, betweenSets: true };
    expect(local.pauseActive(afterSet, context)).toBe(true);
    const current = openLocalData().active!;
    expect(resumeLocation(current)).toEqual(context);
    expect(resumeLocation({ ...current, matchId: 'another' })).toBeUndefined();
    expect(resumeLocation({ ...current, setHistory: [] })).toBeUndefined();
    expect(isSetupDraft({ ...draft(), step: 9 })).toBe(false);
  });

  it('restores a manual opponent number as an editor draft without recording an event', () => {
    syntheticStorage();
    const local = openLocalData();
    const game = { ...prepared('live'), lineups: makeGame().lineups, events: [point('confirmed', 'own')] };
    expect(local.createPreparedMatch(prepared('live'))).toBe(true);
    const selection = {
      own: { key: 'rally-step', id: 'A' },
      opponent: null,
      editor: { kind: 'opponent-sub' as const, slot: 2, number: '0', role: 'MB' as const },
    };
    expect(local.pauseActive(game, { page: 'live', selection })).toBe(true);
    const resumed = openLocalData().active!;
    expect(resumed.events).toEqual(game.events);
    expect(resumeLocation(resumed)).toEqual({ page: 'live', selection });
    expect(
      resumeLocation({
        ...resumed,
        resume: {
          ...resumed.resume!,
          location: {
            page: 'live',
            selection: { ...selection, editor: { ...selection.editor, slot: 6 } },
          },
        },
      }),
    ).toBeUndefined();
  });

  it('keeps a paused lineup when reviewing the match in the archive', () => {
    syntheticStorage();
    const local = openLocalData();
    const a = prepared('A');
    const lineup = { page: 'starting' as const, draft: { side: 'own' as const, own } };
    const review = { page: 'analysis' as const, mode: 'detail' as const, filter: 1, betweenSets: false };
    expect(local.createPreparedMatch(a)).toBe(true);
    expect(local.pauseActive(a, lineup)).toBe(true);
    expect(local.createPreparedMatch(prepared('B'))).toBe(true);
    expect(local.pauseSavedAnalysis('A', review)).toBe(true);
    const archived = openLocalData().matches.find((match) => match.id === 'A')!.state;
    expect(analysisResumeLocation(archived)).toEqual(review);
    expect(resumeLocation(archived)).toEqual(lineup);
    expect(local.resumeArchivedMatch('A').ok).toBe(true);
    expect(resumeLocation(openLocalData().active!)).toEqual(lineup);
  });

  it('keeps the live opponent roster step and the complete hidden lineup editor after reload (IDS-146 B01)', () => {
    syntheticStorage();
    const local = openLocalData();
    const game = prepared('A');
    expect(local.createPreparedMatch(game)).toBe(true);
    const lineup = {
      ...emptyOppLineup(),
      nums: ['', '2', '', '', '', ''],
      libero: { mode: 'two' as const, rec: '', def: '14', replaces: [1, 4] },
    };
    const editor: OpponentSetupResume = {
      kind: 'opponent-setup',
      step: 'roster',
      roster: { roster: [], lineup },
      lineup: {
        lineup,
        slot: 2,
        number: '07',
        liberoNumber: '1',
        pending: '12',
        phase: 'rec',
        reapplyReplacements: true,
      },
    };
    expect(local.pauseActive(game, { page: 'live', editor })).toBe(true);
    const resumed = openLocalData().active!;
    expect(resumeLocation(resumed)).toEqual({ page: 'live', editor });
    expect(resumed.oppLineups).toEqual(game.oppLineups);
    expect(resumed.events).toEqual(game.events);
  });

  it('fails closed on quota and external changes, preserving the last successful pause', () => {
    const memory = syntheticStorage();
    const local = openLocalData();
    const a = prepared('A');
    expect(local.createPreparedMatch(a)).toBe(true);
    const context = { page: 'starting' as const, draft: { side: 'own' as const, own } };
    expect(local.pauseActive(a, context)).toBe(true);
    const before = new Map(memory.values);
    memory.fail(MATCH);
    expect(local.pauseActive(a, { page: 'live' })).toBe(false);
    expect(memory.values).toEqual(before);
    memory.fail(null);
    memory.values.set(LEGACY, '[]');
    expect(local.pauseActive(a, { page: 'live' })).toBe(false);
    expect(memory.values.get(MATCH)).toBe(before.get(MATCH));
  });

  it('keeps existing legacy editing available after saving an early creation', () => {
    const { values } = syntheticStorage();
    const legacy = makeGame([point('old', 'own')]);
    values.set(MATCH, JSON.stringify(legacy));
    const local = openLocalData();
    expect(local.saveCreationDraft(draft())).toBe(true);
    const adjusted = { ...legacy, opponentName: 'Corrected legacy name' };
    expect(local.saveActive(adjusted)).toBe(true);
    expect(openLocalData().active).toEqual(adjusted);
    expect(openLocalData().creationDraft).toEqual(draft());
  });
});

describe('IDS-146 RV-B01 restored live editor ownership', () => {
  const selection = { own: { key: 'step', id: 'A' }, opponent: null };

  it('only exposes a restored editor to its owning match and set', () => {
    const state = prepared('A');
    const location: LiveResumeLocation = {
      page: 'live',
      editor: { kind: 'own', draft: own },
      selection,
    };
    const snapshot = bindRestoredLive(state, location);
    expect(readRestoredLive(state, snapshot)).toEqual(location);
    expect(readRestoredLive(prepared('B'), snapshot)).toBeUndefined();
    expect(
      readRestoredLive(
        {
          ...state,
          setHistory: [{ own: 25, opponent: 10 }],
        },
        snapshot,
      ),
    ).toBeUndefined();
  });

  it('consumes only the confirmed editor while retaining the rally selection', () => {
    const state = prepared('A');
    const snapshot = bindRestoredLive(state, {
      page: 'live',
      editor: { kind: 'own', draft: own },
      selection,
    });
    expect(consumeRestoredEditor(state, snapshot, 'roster')).toBe(snapshot);
    const consumed = consumeRestoredEditor(state, snapshot, 'own');
    expect(readRestoredLive(state, consumed)?.editor).toBeUndefined();
    expect(readRestoredLive(state, consumed)?.selection).toEqual(selection);
  });

  it('consumes the restored opponent setup only for its matching editor kind', () => {
    const state = prepared('A');
    const snapshot = bindRestoredLive(state, {
      page: 'live',
      editor: { kind: 'opponent-setup', roster: { roster: [], lineup: null } },
    });
    expect(consumeRestoredEditor(state, snapshot, 'own')).toBe(snapshot);
    expect(
      readRestoredLive(state, consumeRestoredEditor(state, snapshot, 'opponent', 'opponent-setup'))?.editor,
    ).toBeUndefined();
  });

  it('retains the saved draft on write failure and uses the confirmed lineup for the next set', () => {
    const memory = syntheticStorage();
    const local = openLocalData();
    const state = {
      ...prepared('A'),
      lineups: makeGame().lineups,
      sets: { own: 1, opponent: 0 },
      setHistory: [{ own: 25, opponent: 10 }],
    };
    expect(local.createPreparedMatch(prepared('A'))).toBe(true);
    const location: LiveResumeLocation = {
      page: 'live',
      editor: { kind: 'own', draft: own },
    };
    expect(local.pauseActive(state, location)).toBe(true);
    const paused = local.active!;
    const restored = bindRestoredLive(paused, location);
    const accepted = {
      ...makeGame().lineups[1],
      positions: ['B', 'A', 'C', 'D', 'E', 'F'],
      firstServe: 'own' as const,
    };
    const confirmed = {
      ...paused,
      lineups: { ...paused.lineups, 2: accepted },
      templateLineup: accepted,
    };
    memory.fail(MATCH);
    expect(local.saveActive(confirmed)).toBe(false);
    expect(resumeLocation(openLocalData().active!)).toEqual(location);
    expect(readRestoredLive(paused, restored)).toEqual(location);

    memory.fail(null);
    expect(local.saveActive(confirmed)).toBe(true);
    const consumed = consumeRestoredEditor(confirmed, restored, 'own');
    expect(resumeLocation(openLocalData().active!)).toBeUndefined();
    expect(readRestoredLive(confirmed, consumed)?.editor).toBeUndefined();

    const third = {
      ...confirmed,
      setHistory: [...confirmed.setHistory, { own: 25, opponent: 15 }],
    };
    expect(readRestoredLive(third, restored)).toBeUndefined();
    expect(defaultLineup(third, 3).positions).toEqual(accepted.positions);
    expect(defaultLineup(third, 3).firstServe).toBe('opponent');
    expect(
      defaultLineup(
        {
          ...third,
          lineups: { ...third.lineups, 4: accepted },
        },
        5,
      ).firstServe,
    ).toBeNull();
  });
});

describe('IDS-146 B06 Live-first resume and analysis preservation', () => {
  const review = {
    page: 'analysis' as const,
    mode: 'quick' as const,
    filter: 1,
    betweenSets: false,
  };

  function running() {
    return {
      ...prepared('B06'),
      events: [point('recorded-b06', 'own')],
      lineups: makeGame().lineups,
    };
  }

  it('keeps saved analysis when pausing Live again without a new action', () => {
    syntheticStorage();
    const local = openLocalData();
    const state = running();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);
    expect(local.pauseActive(state, review)).toBe(true);

    const paused = local.active!;
    expect(local.pauseActive(paused, { page: 'live' })).toBe(true);

    const resumed = openLocalData().active!;
    expect(resumeLocation(resumed)).toEqual({ page: 'live' });
    expect(analysisResumeLocation(resumed)).toEqual(review);
    expect(resumed.events).toEqual(state.events);
    expect(resumed.lineups).toEqual(state.lineups);
  });

  it('recovers nested analysis context without discarding the editor', () => {
    syntheticStorage();
    const local = openLocalData();
    const state = running();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);

    const location = {
      page: 'live' as const,
      editor: { kind: 'own' as const, draft: own },
      analysis: review,
    };

    expect(local.pauseActive(state, location)).toBe(true);

    const paused = local.active!;
    expect(analysisResumeLocation(paused)).toEqual(review);
    expect(resumeLocation(paused)).toEqual(location);

    const nextLocation = {
      page: 'live' as const,
      editor: location.editor,
    };

    expect(local.pauseActive(paused, nextLocation)).toBe(true);

    const resumed = openLocalData().active!;
    expect(resumeLocation(resumed)).toEqual(nextLocation);
    expect(analysisResumeLocation(resumed)).toEqual(review);
    expect(resumed.lineups).toEqual(state.lineups);
  });

  it('prefers the latest explicitly saved analysis context', () => {
    syntheticStorage();
    const local = openLocalData();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);
    expect(local.pauseActive(running(), review)).toBe(true);

    const latest = {
      ...review,
      mode: 'detail' as const,
      filter: null,
    };

    expect(
      local.pauseActive(local.active!, {
        page: 'live',
        editor: { kind: 'own', draft: own },
        analysis: latest,
      }),
    ).toBe(true);

    expect(analysisResumeLocation(local.active!)).toEqual(latest);
  });

  it('does not reintroduce a superseded review after a confirmed action', () => {
    syntheticStorage();
    const local = openLocalData();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);
    expect(local.pauseActive(running(), review)).toBe(true);

    const previous = local.active!;
    const changed = {
      ...previous,
      events: [...previous.events, point('new-b06', 'opponent')],
    };

    expect(local.saveActive(changed)).toBe(true);
    expect(analysisResumeLocation(local.active!)).toBeUndefined();

    expect(local.pauseActive(changed, { page: 'live' })).toBe(true);
    expect(analysisResumeLocation(local.active!)).toBeUndefined();
    expect(local.active!.events).toEqual(changed.events);
  });

  it('does not carry a previous-set review into the next set', () => {
    syntheticStorage();
    const local = openLocalData();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);
    expect(local.pauseActive(running(), review)).toBe(true);

    const next = {
      ...local.active!,
      sets: { own: 1, opponent: 0 },
      setHistory: [{ own: 25, opponent: 10 }],
    };

    expect(local.pauseActive(next, { page: 'live' })).toBe(true);
    expect(analysisResumeLocation(local.active!)).toBeUndefined();
    expect(local.active!.resume?.set).toBe(2);
  });

  it('never restores a nested analysis from another match or set', () => {
    syntheticStorage();
    const local = openLocalData();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);
    expect(
      local.pauseActive(running(), {
        page: 'live',
        analysis: review,
      }),
    ).toBe(true);

    const paused = local.active!;

    expect(analysisResumeLocation(paused)).toEqual(review);

    expect(
      analysisResumeLocation({
        ...paused,
        matchId: 'other-match',
      }),
    ).toBeUndefined();

    expect(
      analysisResumeLocation({
        ...paused,
        setHistory: [{ own: 25, opponent: 10 }],
      }),
    ).toBeUndefined();
  });

  it('preserves the last saved analysis and editor on a failed pause', () => {
    const memory = syntheticStorage();
    const local = openLocalData();

    expect(local.createPreparedMatch(prepared('B06'))).toBe(true);

    expect(
      local.pauseActive(running(), {
        page: 'live',
        editor: { kind: 'own', draft: own },
        analysis: review,
      }),
    ).toBe(true);

    const before = new Map(memory.values);
    memory.fail(MATCH);

    expect(
      local.pauseActive(local.active!, {
        page: 'live',
      }),
    ).toBe(false);

    expect(memory.values).toEqual(before);
    expect(analysisResumeLocation(local.active!)).toEqual(review);
  });
});
