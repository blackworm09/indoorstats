import type { GameState } from '../../contracts/match';
import type { OppLibero, OppRole, Role } from '../../contracts/lineup';
import type { OpponentRosterPlayer } from '../../contracts/lineup';

const ROLE: Record<OppRole, Exclude<Role, 'libero'>> = {
  S: 'setter',
  OH: 'outside',
  MB: 'middle',
  OPP: 'opposite',
};
export const toRole = (role: OppRole): Role => ROLE[role];

/** Their match roster. Older matches have none: then everyone who was entered in an earlier set. */
export function knownOpponents(state: GameState): OpponentRosterPlayer[] {
  if (state.oppRoster) return state.oppRoster.map(({ number, name, role }) => ({ id: number, number, name, role }));
  const players = new Map<string, OpponentRosterPlayer>();
  const add = (number: string, role: Role) => {
    if (number && number !== '?') players.set(number, { id: number, number, name: '', role });
  };
  const liberos = ({ rec, def }: OppLibero) => [rec, def].forEach((number) => add(number, 'libero'));
  for (const lineup of Object.values(state.oppLineups ?? {})) {
    lineup.nums.forEach((number, slot) => add(number, toRole(lineup.roles[slot])));
    liberos(lineup.libero);
  }
  for (const event of state.events) {
    if (event.kind === 'oppSub') add(event.num, toRole(event.role));
    if (event.kind === 'oppLibero') liberos(event.libero);
  }
  return [...players.values()];
}
