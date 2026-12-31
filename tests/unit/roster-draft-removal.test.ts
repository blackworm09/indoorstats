import { describe, expect, it } from 'vitest';
import { createRosterDraft, removeUnconfirmedRosterPlayer } from '../../src/application/roster/rosterAutosave';
import type { Player } from '../../src/contracts/lineup';
import { makeGame } from '../fixtures/game';

const added: Player = { id: 'draft-only', name: '', number: '', role: 'outside', slot: 7 };
function fixture(selected = false) {
  const state = makeGame();
  const base = createRosterDraft(state, []);
  return {
    state,
    base,
    draft: {
      ...base,
      players: [...base.players, added],
      selected: selected ? [...base.selected, added.id] : base.selected,
    },
  };
}

describe('IDS-146 RV-B08: explicitly remove only an unconfirmed draft identity', () => {
  it('removes an unselected new row without touching confirmed values', () => {
    const { state, base, draft } = fixture();
    const before = structuredClone(state);
    expect(removeUnconfirmedRosterPlayer(state, draft, [], added.id)).toEqual(base);
    expect(state).toEqual(before);
    expect(draft.players).toContain(added);
  });
  it('removes the invalid selected new row and its selection only', () => {
    const { state, base, draft } = fixture(true);
    expect(removeUnconfirmedRosterPlayer(state, draft, [], added.id)).toEqual(base);
    expect(draft.selected).toContain(added.id);
  });
  it('preserves other still-open raw input', () => {
    const { state, draft } = fixture();
    const next = removeUnconfirmedRosterPlayer(state, { ...draft, opponent: '', date: '' }, [], added.id);
    expect(next?.opponent).toBe('');
    expect(next?.date).toBe('');
    expect(next?.players).toEqual(state.players);
  });
  it('rejects confirmed, inactive, team-pool and absent identities', () => {
    const { state, draft } = fixture();
    expect(removeUnconfirmedRosterPlayer(state, draft, [], 'A')).toBeUndefined();
    expect(
      removeUnconfirmedRosterPlayer(
        { ...state, players: [...state.players, added], activeRosterIds: state.players.map((p) => p.id) },
        draft,
        [],
        added.id,
      ),
    ).toBeUndefined();
    expect(removeUnconfirmedRosterPlayer(state, draft, [added], added.id)).toBeUndefined();
    expect(removeUnconfirmedRosterPlayer(state, draft, [], 'missing')).toBeUndefined();
  });
  it('rejects ambiguous duplicate identities', () => {
    const { state, draft } = fixture();
    expect(
      removeUnconfirmedRosterPlayer(state, { ...draft, players: [...draft.players, added] }, [], added.id),
    ).toBeUndefined();
  });
  it('rejects historical and template references even if the registry is incomplete', () => {
    const { state, draft } = fixture();
    const lineup = { ...state.lineups[1], positions: [added.id, ...state.lineups[1].positions.slice(1)] };
    expect(removeUnconfirmedRosterPlayer({ ...state, lineups: { 1: lineup } }, draft, [], added.id)).toBeUndefined();
    expect(removeUnconfirmedRosterPlayer({ ...state, templateLineup: lineup }, draft, [], added.id)).toBeUndefined();
  });
});
