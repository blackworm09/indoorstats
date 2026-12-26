import { newId } from './storage';
import type { OpponentDraft, OpponentRosterPlayer } from './types';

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
