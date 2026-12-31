import { correctRoster, removalProblem } from '../../domain/roster/matchRoster';
import { activePlayers, hasPlayerReference, lineupIds, validateRoster } from '../../domain/roster/roster';
import type { GameState } from '../../contracts/match';
import type { Player } from '../../contracts/lineup';
import type { RosterDraft } from '../../contracts/resume';
import { localDate, parseMatchDate, validMatchDate } from '../../domain/match/matchDate';

function displayDate(state: GameState) {
  const date = validMatchDate(state.matchDate) ? state.matchDate : localDate(parseMatchDate(state.matchDate));
  return validMatchDate(date) ? date : '';
}

export function createRosterDraft(state: GameState, pool: readonly Player[]): RosterDraft {
  return {
    players: [...state.players, ...pool.filter((p) => !state.players.some((x) => x.id === p.id))],
    selected: activePlayers(state).map((p) => p.id),
    opponent: state.opponentName,
    date: displayDate(state),
    subLimit: state.subLimit,
  };
}

type SavePlan = { kind: 'unchanged' } | { kind: 'invalid'; reason: string } | { kind: 'ready'; next: GameState };
const unsafe = 'The roster change could not be applied safely.';

export function planRosterSave(
  state: GameState,
  draft: RosterDraft,
  approvedRemovals: ReadonlySet<string> = new Set(),
): SavePlan {
  const invalid = (reason: string): SavePlan => ({ kind: 'invalid', reason });
  const ids = new Set(draft.selected);
  const current = draft.players.filter((p) => ids.has(p.id));
  if (
    ids.size !== draft.selected.length ||
    current.length !== ids.size ||
    new Set(current.map((p) => p.id)).size !== ids.size
  ) {
    return invalid(unsafe);
  }
  const previous = activePlayers(state);
  const registry = new Map(state.players.map((p) => [p.id, p]));
  const rosterChanged =
    current.length !== previous.length ||
    current.some((p) => {
      const old = previous.find((x) => x.id === p.id);
      return !old || old.number !== p.number || old.name !== p.name || old.role !== p.role;
    });
  if (draft.opponent !== state.opponentName && !draft.opponent.trim()) return invalid('Opponent name required.');
  if (draft.date !== displayDate(state) && !validMatchDate(draft.date)) return invalid('Valid match date required.');
  if (draft.subLimit !== state.subLimit && (!Number.isSafeInteger(draft.subLimit) || draft.subLimit < 0))
    return invalid(unsafe);
  const opponentName = draft.opponent === state.opponentName ? state.opponentName : draft.opponent.trim();
  const matchDate = draft.date === displayDate(state) ? state.matchDate : draft.date;
  if (
    !rosterChanged &&
    opponentName === state.opponentName &&
    matchDate === state.matchDate &&
    draft.subLimit === state.subLimit
  ) {
    return { kind: 'unchanged' };
  }
  let corrected = state;
  if (rosterChanged) {
    if (!validateRoster(current).valid) return invalid('Check the selected players and jersey numbers.');
    for (const p of previous) {
      if (ids.has(p.id)) continue;
      const reason = removalProblem(state, p.id);
      if (reason) return invalid(reason);
      if (hasPlayerReference(state, p.id) && !approvedRemovals.has(p.id)) return invalid(unsafe);
    }
    // Only the editable attributes may change for an existing identity.
    const players = current.map((p) => {
      const old = registry.get(p.id);
      return old ? { ...old, name: p.name, number: p.number, role: p.role } : p;
    });
    const result = correctRoster(state, players);
    if (!result) return invalid(unsafe);
    corrected = result;
  }
  return { kind: 'ready', next: { ...corrected, opponentName, matchDate, subLimit: draft.subLimit } };
}

export function commitRosterDraft(
  state: GameState,
  draft: RosterDraft,
  approvedRemovals: ReadonlySet<string>,
  persist: (expected: GameState, next: GameState) => boolean,
  confirmUnchanged?: () => boolean,
): Exclude<SavePlan, { kind: 'ready' }> | { kind: 'saved'; state: GameState } | { kind: 'failed' } {
  const plan = planRosterSave(state, draft, approvedRemovals);
  // A no-op needs no write, but the live editor must not claim a stale snapshot is saved.
  if (plan.kind === 'unchanged' && confirmUnchanged && !confirmUnchanged()) return { kind: 'failed' };
  if (plan.kind !== 'ready') return plan;
  return persist(state, plan.next) ? { kind: 'saved', state: plan.next } : { kind: 'failed' };
}

// IDS-146 RV-B08: only an identity which exists exclusively in the draft
// can be removed here. Never remove a registered or historically used player.
export function removeUnconfirmedRosterPlayer(
  state: GameState,
  draft: RosterDraft,
  pool: readonly Player[],
  id: string,
): RosterDraft | undefined {
  if (
    !id ||
    draft.players.filter((p) => p.id === id).length !== 1 ||
    state.players.some((p) => p.id === id) ||
    pool.some((p) => p.id === id) ||
    state.activeRosterIds?.includes(id) ||
    hasPlayerReference(state, id) ||
    (state.templateLineup && lineupIds(state.templateLineup).includes(id))
  )
    return undefined;
  return {
    ...draft,
    players: draft.players.filter((p) => p.id !== id),
    selected: draft.selected.filter((value) => value !== id),
  };
}

// IDS-146 B06.1: a clean roster is not an unfinished editor.
// Check raw input too: a save plan can ignore unselected pool entries.
export function isRosterDraftFullySaved(state: GameState, draft: RosterDraft, pool: readonly Player[]): boolean {
  if (planRosterSave(state, draft).kind !== 'unchanged') return false;

  const canonical = createRosterDraft(state, pool);

  if (
    draft.opponent !== canonical.opponent ||
    draft.date !== canonical.date ||
    draft.subLimit !== canonical.subLimit ||
    draft.selected.length !== canonical.selected.length ||
    new Set(draft.selected).size !== draft.selected.length ||
    !canonical.selected.every((id) => draft.selected.includes(id)) ||
    draft.players.length !== canonical.players.length ||
    new Set(draft.players.map((p) => p.id)).size !== draft.players.length ||
    new Set(canonical.players.map((p) => p.id)).size !== canonical.players.length
  ) {
    return false;
  }

  return draft.players.every((player) => {
    const saved = canonical.players.find((p) => p.id === player.id);

    return (
      !!saved &&
      player.name === saved.name &&
      player.number === saved.number &&
      player.role === saved.role &&
      player.slot === saved.slot &&
      player.onCourt === saved.onCourt
    );
  });
}
