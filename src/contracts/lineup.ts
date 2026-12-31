export type TeamSide = 'own' | 'opponent';
export type Role = 'outside' | 'middle' | 'opposite' | 'setter' | 'libero';

export interface Player {
  id: string;
  name: string;
  number: string;
  role: Role;
  onCourt?: boolean; // legacy (pre-rotation saves); court now comes from the set lineup
  slot?: number; // stable placeholder number for unnamed players
}

// ---------- Opponent scouting ----------
export type OppRole = 'S' | 'OH' | 'MB' | 'OPP';
export type OpponentRosterPlayer = Pick<Player, 'id' | 'number' | 'name' | 'role'>;
export type OppCat = 'OH' | 'OPP' | 'MB' | 'PIPE' | 'S'; // who attacked: front OH, OPP, MB, back-row OH (pipe), setter dump
export const OPP_DEFAULT_ROLES: OppRole[] = ['S', 'OH', 'MB', 'OPP', 'OH', 'MB']; // P1..P6
// Libero: one for the whole set, or two by phase (rec = when they receive, i.e. we serve; def = when they serve)
export interface OppLibero {
  mode: 'none' | 'one' | 'two';
  rec: string;
  def: string;
  replaces: number[];
} // replaces = starting slots (0-5)
// Slot i is P(i+1) at capture. An absent capture preserves legacy Live replay.
export interface OppLineup {
  nums: string[];
  roles: OppRole[];
  libero: OppLibero;
  // An optional permutation offset keeps captured slot identities stable when the anchor moves back.
  capture?: { kind: 'start' } | { kind: 'current'; afterEventId: string | null; at: number; positionOffset?: number };
}

// Starting lineup for one set. positions[0] = P1 ... positions[5] = P6
export interface SetLineup {
  positions: (string | null)[];
  liberoId: string | null; // receive libero (or the only libero)
  libero2Id?: string | null; // defence libero: comes in when we serve. Unset = one libero all set
  liberoReplaces: string[];
  firstServe: TeamSide | null;
}

export const ROLE_LABEL: Record<Role, string> = {
  outside: 'Outside',
  middle: 'Middle',
  opposite: 'Opposite',
  setter: 'Setter',
  libero: 'Libero',
};
export const ROLE_SHORT: Record<Role, string> = {
  outside: 'OH',
  middle: 'MB',
  opposite: 'OPP',
  setter: 'S',
  libero: 'L',
};
export const ROLES: Role[] = ['outside', 'middle', 'opposite', 'setter', 'libero'];

// Court layout as seen from behind our baseline: front row P4 P3 P2, back row P5 P6 P1
export const COURT_LAYOUT: number[][] = [
  [4, 3, 2],
  [5, 6, 1],
];

export interface Team {
  id: string;
  name: string;
  players: Player[];
  subLimit: number;
  lastLineup?: SetLineup | null;
  isDefault?: boolean;
}
