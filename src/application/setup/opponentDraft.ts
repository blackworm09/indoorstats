import { newId } from '../../infrastructure/identity/newId';
import type { OpponentDraft } from '../../contracts/resume';
import type { OpponentRosterPlayer } from '../../contracts/lineup';

export const emptyOpponentDraft = (): OpponentDraft => ({ roster: [], lineup: null });

// IDS-134 R4: start setup with every copied player selected, using match-local identities.
export function newMatchOpponentDraft(source: readonly OpponentRosterPlayer[] = []): OpponentDraft {
  const prefix = source.length ? newId('opp') : '';
  const roster = source.map(({ number, name, role }, index) => ({ id: `${prefix}-${index}`, number, name, role }));
  return { roster, selected: roster.map((player) => player.id), lineup: null };
}

export function selectedOpponentRoster({ roster, selected }: OpponentDraft) {
  return selected === undefined ? roster : roster.filter((p) => selected.includes(p.id));
}

/** Numbers added on the lineup screen stay when someone goes back to the match roster. */
export function withAddedPlayers(draft: OpponentDraft, roster: readonly OpponentRosterPlayer[] = []): OpponentDraft {
  const added = roster.filter(({ number }) => !draft.roster.some((player) => player.number === number));
  return {
    ...draft,
    roster: [...draft.roster, ...added],
    ...(draft.selected && { selected: [...draft.selected, ...added.map(({ id }) => id)] }),
  };
}
