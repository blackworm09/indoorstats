import { afterEach, describe, expect, it, vi } from 'vitest';
import { analysisResumeLocation, isSetupDraft, resumeLocation, type OpponentSetupResume, type OwnLineupDraft, type SetupDraft } from '../../src/resumeContext';
import { openLocalData } from '../../src/storage';
import { emptyOppLineup } from '../../src/opp';
import { makeGame, point } from '../fixtures/game';

const MATCH = 'indoorstats_match';
const LEGACY = 'indoorstats_matches';
const prepared = (id: string) => ({ ...makeGame(), matchId: id, teamId: 'own', teamName: 'Synthetic team',
  opponentName: 'Synthetic opponent', lineups: {}, templateLineup: null });
const draft = (id = 'draft'): SetupDraft => ({
  id, step: 2, pick: 'own', scouting: false, date: '2026-03-04', manualOpponent: 'Partly entered',
  opponentChoice: '', newOpponentName: '', acceptedNewName: '', teamRoster: [],
  pool: makeGame().players.map((p, index) => ({ ...p, number: index === 1 ? '' : p.number })),
  selected: ['A', 'B'], nameDraft: '', opponent: { roster: [], lineup: null }, opponentDirty: false,
});
const own: OwnLineupDraft = {
  lineup: { ...makeGame().lineups[1], positions: ['A', 'B', null, null, null, null], firstServe: null },
  editor: { libMode: 2, pendingPhase: 'def', pendingLibero: null, customLiberoReplaces: true,
    pendingLiberoReplaces: [{ id: 'B', slot: 1 }], slot: 5 },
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
  return { values, fail: (key: string | null) => { failure = key; } };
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
    expect(openLocalData().matches.map(match => match.id)).toEqual(['active']);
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
    const pending = { id: 'r', set: 1, step: 'our_attack' as const, servingTeam: 'own' as const, actions: [], history: [] };
    const invalidRoster = { players: draft().pool, selected: ['A', 'B'], opponent: '', date: '', subLimit: 8 };
    expect(local.pauseActive({ ...b, pending }, { page: 'live', selection: { own: { key: 'r', id: 'C' }, opponent: null },
      editor: { kind: 'roster', draft: invalidRoster } })).toBe(true);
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
    const selection = { own: { key: 'rally-step', id: 'A' }, opponent: null,
      editor: { kind: 'opponent-sub' as const, slot: 2, number: '0', role: 'MB' as const } };
    expect(local.pauseActive(game, { page: 'live', selection })).toBe(true);
    const resumed = openLocalData().active!;
    expect(resumed.events).toEqual(game.events);
    expect(resumeLocation(resumed)).toEqual({ page: 'live', selection });
    expect(resumeLocation({ ...resumed, resume: { ...resumed.resume!, location: {
      page: 'live', selection: { ...selection, editor: { ...selection.editor, slot: 6 } },
    } } })).toBeUndefined();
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
    const archived = openLocalData().matches.find(match => match.id === 'A')!.state;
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
    const lineup = { ...emptyOppLineup(), nums: ['', '2', '', '', '', ''],
      libero: { mode: 'two' as const, rec: '', def: '14', replaces: [1, 4] } };
    const editor: OpponentSetupResume = {
      kind: 'opponent-setup', step: 'roster', roster: { roster: [], lineup },
      lineup: { lineup, slot: 2, number: '07', liberoNumber: '1', pending: '12', phase: 'rec', reapplyReplacements: true },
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
