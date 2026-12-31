import { toggleReplacedSlotByRow } from '../../liberoSelection';
import { opponentCourtRole } from '../../opponentRoster';
import { rotateSlots } from '../../rotation';
import type { OppLineup, OppLineupDraft, OppRole, OwnLineupDraft, Player, Role, SetLineup } from '../../types';

// IDS-213: one lineup model for both teams, so both use the same screen.
// A player is her id on our side and her jersey number on theirs. '' = empty position.
export interface Candidate {
  id: string;
  number: string;
  name: string;
  role: Role;
}
export interface Six {
  ids: string[];
  roles: OppRole[];
  libero: { mode: 'none' | 'one' | 'two'; rec: string; def: string };
  replaces: number[]; // positions 0-5 the libero comes in for
  custom: boolean; // chosen by hand, otherwise she follows the middles
}

const middles = ({ ids, roles }: Pick<Six, 'ids' | 'roles'>) =>
  roles.flatMap((role, slot) => (role === 'MB' && ids[slot] ? [slot] : [])).slice(0, 2);
const sameSlots = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((slot) => b.includes(slot));

function settle(six: Six): Six {
  if (six.libero.mode === 'none') return { ...six, replaces: [], custom: false };
  return six.custom && six.replaces.length ? six : { ...six, replaces: middles(six), custom: false };
}

const withReplaces = (six: Omit<Six, 'custom'>): Six =>
  settle({ ...six, custom: six.replaces.length > 0 && !sameSlots(six.replaces, middles(six)) });

export function ownSix(lineup: SetLineup, players: readonly Player[]): Six {
  const ids = lineup.positions.map((id) => id ?? '');
  const rec = lineup.liberoId ?? '';
  const def = lineup.libero2Id ?? '';
  return withReplaces({
    ids,
    roles: ids.map((id, slot) => roleOf(players.find((player) => player.id === id)) ?? FALLBACK[slot]),
    libero: { mode: def ? 'two' : rec ? 'one' : 'none', rec, def },
    replaces: lineup.liberoReplaces.map((id) => ids.indexOf(id)).filter((slot) => slot >= 0),
  });
}
const FALLBACK: readonly OppRole[] = ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'];
const roleOf = (player: Pick<Candidate, 'role'> | undefined) =>
  (player && opponentCourtRole(player as Player)) || undefined;

export const opponentSix = ({ nums, roles, libero }: OppLineup): Six =>
  withReplaces({
    ids: [...nums],
    roles: [...roles],
    libero: { mode: libero.mode, rec: libero.rec, def: libero.def },
    replaces: [...libero.replaces],
  });

export const toOwnLineup = ({ ids, libero, replaces }: Six, base: SetLineup): SetLineup => ({
  ...base,
  positions: ids.map((id) => id || null),
  liberoId: libero.rec || null,
  libero2Id: libero.def || null,
  liberoReplaces: replaces.map((slot) => ids[slot]).filter(Boolean),
});

export const toOpponentLineup = ({ ids, roles, libero, replaces }: Six): OppLineup => ({
  nums: [...ids],
  roles: [...roles],
  libero: { ...libero, replaces: [...replaces] },
});

// Unconfirmed lineups are stored in the format the app has always used for them.
const LIBEROS = { none: 0, one: 1, two: 2 } as const;
export const ownDraft = (six: Six, base: SetLineup): OwnLineupDraft => ({
  lineup: toOwnLineup(six, base),
  editor: {
    libMode: LIBEROS[six.libero.mode],
    pendingLibero: null,
    customLiberoReplaces: six.custom,
    pendingLiberoReplaces: [],
  },
});
export const opponentDraft = (six: Six): OppLineupDraft => ({
  lineup: toOpponentLineup(six),
  slot: null,
  number: '',
  liberoNumber: '',
  pending: null,
  phase: null,
  reapplyReplacements: false,
});

/** Same players, liberos and libero positions. Roles are not compared. */
const sameEntries = (a: Six, b: Six): boolean =>
  a.ids.every((id, slot) => id === b.ids[slot]) &&
  a.libero.mode === b.libero.mode &&
  a.libero.rec === b.libero.rec &&
  a.libero.def === b.libero.def &&
  sameSlots(a.replaces, b.replaces);

/** IDS-195: the roster decides the role of everyone on court, also after a correction while the lineup is open. */
export function withCurrentRoles(six: Six, players: readonly Pick<Candidate, 'id' | 'role'>[]): Six {
  const roles = six.ids.map((id, slot) => roleOf(players.find((player) => player.id === id)) ?? six.roles[slot]);
  return roles.every((role, slot) => role === six.roles[slot]) ? six : settle({ ...six, roles });
}

/** IDS-195: an untouched lineup stays the stored one with the current roles, so a confirmation survives a roster correction. */
export function withRoster(entered: Six, stored: Six | null, players: readonly Pick<Candidate, 'id' | 'role'>[]): Six {
  return stored && sameEntries(entered, stored) ? stored : withCurrentRoles(entered, players);
}

/** Players who left the roster meanwhile leave the lineup, too. */
export function onlyAvailable(six: Six, court: readonly Candidate[], liberos: readonly Candidate[]): Six {
  const ids = six.ids.map((id) => (id === '?' || court.some((player) => player.id === id) ? id : ''));
  const known = (id: string) => (id === '?' || liberos.some((player) => player.id === id) ? id : '');
  const rec = known(six.libero.rec);
  const def = known(six.libero.def);
  if (ids.every((id, slot) => id === six.ids[slot]) && rec === six.libero.rec && def === six.libero.def) return six;
  return settle({ ...six, ids, libero: { mode: six.libero.mode, rec, def } });
}

/** Someone who already stands on court swaps places. The libero keeps replacing the same players. */
export function place(six: Six, slot: number, player: Pick<Candidate, 'id' | 'role'>): Six {
  const ids = [...six.ids];
  const roles = [...six.roles];
  const from = player.id === '?' ? -1 : ids.indexOf(player.id);
  const role = roleOf(player) ?? roles[slot];
  let replaces = six.replaces;
  if (from >= 0) {
    ids[from] = ids[slot];
    roles[from] = roles[slot];
    replaces = replaces.map((s) => (s === from ? slot : s === slot ? from : s));
  } else if (role !== 'MB') replaces = replaces.filter((s) => s !== slot);
  ids[slot] = player.id;
  roles[slot] = role;
  return settle({ ...six, ids, roles, replaces });
}

const rotationOrder = (delta: 1 | -1) => rotateSlots([0, 1, 2, 3, 4, 5], delta);

// Follow the position itself, even when several slots are empty.
export const rotatedSlot = (slot: number, delta: 1 | -1) => rotationOrder(delta).indexOf(slot);

/** +1 = everyone moves one position, P2 → P1. */
export function rotate(six: Six, delta: 1 | -1): Six {
  const from = rotationOrder(delta);
  return {
    ...six,
    ids: from.map((slot) => six.ids[slot]),
    roles: from.map((slot) => six.roles[slot]),
    replaces: six.replaces.map((slot) => from.indexOf(slot)),
  };
}

export const clearSix = (six: Six): Six => settle({ ...six, ids: six.ids.map(() => ''), replaces: [], custom: false });

export const toggleReplaced = (six: Six, slot: number): Six => ({
  ...six,
  replaces: toggleReplacedSlotByRow(six.replaces, slot),
  custom: true,
});

export const chooseMode = (six: Six, mode: Six['libero']['mode']): Six =>
  settle({
    ...six,
    libero: { mode, rec: mode === 'none' ? '' : six.libero.rec, def: mode === 'two' ? six.libero.def : '' },
  });

/** Tapping the chosen libero again takes her out. In the other phase already: both trade. */
export function pickLibero(six: Six, phase: 'rec' | 'def', id: string): Six {
  const other = phase === 'rec' ? 'def' : 'rec';
  const libero = { ...six.libero, [phase]: six.libero[phase] === id ? '' : id };
  if (libero[phase] && libero[other] === id) libero[other] = six.libero[phase];
  if (libero.mode !== 'two') libero.mode = libero.rec ? 'one' : 'none';
  return settle({ ...six, libero });
}

export function isComplete({ ids, libero, replaces }: Six): boolean {
  if (!ids.every(Boolean)) return false;
  if (libero.mode === 'none') return true;
  return !!libero.rec && replaces.length > 0 && (libero.mode === 'one' || (!!libero.def && libero.def !== libero.rec));
}

export const isSame = (a: Six, b: Six): boolean =>
  a.ids.every((id, slot) => id === b.ids[slot] && a.roles[slot] === b.roles[slot]) &&
  a.libero.mode === b.libero.mode &&
  a.libero.rec === b.libero.rec &&
  a.libero.def === b.libero.def &&
  sameSlots(a.replaces, b.replaces);

export function nextEmpty({ ids }: Pick<Six, 'ids'>, after: number): number | null {
  for (let step = 1; step <= 6; step++) if (!ids[(after + step) % 6]) return (after + step) % 6;
  return null;
}

/** The rotation is the position of the only setter. */
export function setterRotation({ ids, roles }: Six): number | null {
  const setters = roles.flatMap((role, slot) => (role === 'S' && ids[slot] ? [slot + 1] : []));
  return setters.length === 1 ? setters[0] : null;
}
