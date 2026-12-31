import type { TeamSide, OppRole, OppCat, OppLibero } from './lineup';

export type Skill = 'serve' | 'attack' | 'pass' | 'set'; // 'set' = setter credit on a teammate's attack
export type Grade = 'minus' | 'zero' | 'plus'; // shown as − / 0 / #

export interface StatEvent {
  kind: 'stat';
  id: string;
  rallyId?: string;
  set: number;
  playerId: string;
  skill: Skill;
  grade: Grade;
  code?: RatingCode; // v2 fine rating (grade is derived from it for older reports)
  recycle?: boolean; // attack kept in play on our side (counts as a 0 attempt)
  afterReception?: false; // IDS-213: we received, but this is not the first ball (freeball, their attack or recycle in between)
  pos?: number; // player's court position (1-6) when the stat happened
  rot?: number; // team rotation (setter's position) when the stat happened
  oppPass?: ScaleCode; // our serve: how the opponent passed it (#, +, !, −, /, = from their side)
  oppPassSlot?: number; // opponent scouting: who passed it (their lineup slot + number), if tapped
  oppPassNum?: string;
  point: TeamSide | null; // auto-awarded point, if any
  timestamp: number;
}

// v2 rating codes. Pass/serve (DataVolley): = error, / overpass, - negative, ! ok, + positive, # perfect/ace.
// Attack: err error, blk blocked (counts as error), play in play, rec recycle, kill.
export type ScaleCode = '=' | '/' | '-' | '!' | '+' | '#';
export type AttackCode = 'err' | 'blk' | 'play' | 'rec' | 'kill';
export type RatingCode = ScaleCode | AttackCode;

export type PointReason =
  'opp_attack_point' | 'opp_ace' | 'opp_attack_error' | 'opp_serve_error' | 'opp_blocked' | 'own_error' | 'other';

export interface PointEvent {
  kind: 'point';
  id: string;
  rallyId?: string;
  set: number;
  team: TeamSide;
  reason?: PointReason;
  manual?: boolean; // IDS-138: score-only addition, no rally winner
  playerId?: string; // own_error: who made the unforced error
  oppNum?: string; // their fault: jersey number of the opponent who made it, if known
  timestamp: number;
}

interface ScoreCorrectionEvent {
  kind: 'scoreCorrection';
  id: string;
  rallyId?: never;
  set: number;
  team: TeamSide;
  timestamp: number;
}

export interface SubEvent {
  kind: 'sub';
  id: string;
  rallyId?: string;
  set: number;
  inId: string;
  outId: string;
  counts: boolean; // libero swaps don't count toward the sub limit
  liberoRests?: boolean; // see LiberoEvent
  fix?: boolean; // corrected court from here on, not a real substitution. Never counts
  timestamp: number;
}

// Libero change during a set: who is libero and whom she replaces from now on. Never counts as a sub.
// liberoId = receive (or the only libero), libero2Id = defence, as in SetLineup.
export interface LiberoEvent {
  kind: 'libero';
  id: string;
  rallyId?: string;
  set: number;
  liberoId: string | null;
  libero2Id: string | null;
  replaces: string[];
  // FIVB 19.3.2.1: one completed rally between two libero replacements. Set when the libero left for one
  // player and would come straight back for another: she stays off until the next point.
  liberoRests?: boolean;
  timestamp: number;
}

// Manual rotation correction (+1 = one step clockwise, like a side-out)
export interface RotateEvent {
  kind: 'rotate';
  id: string;
  rallyId?: string;
  set: number;
  delta: number;
  timestamp: number;
}

export interface TimeoutEvent {
  kind: 'timeout';
  id: string;
  rallyId?: string;
  set: number;
  team: TeamSide;
  timestamp: number;
}

export const TIMEOUTS_PER_SET = 2;

export interface OppAttackEvent {
  kind: 'oppAttack';
  id: string;
  rallyId?: string;
  set: number;
  slot: number | null;
  num: string;
  cat: OppCat | null; // null = attacker not tapped
  rot: number | null; // their rotation (setter's position)
  code: AttackCode; // their attack result
  pass?: ScaleCode | null; // their reception, if this is the first attack after it
  timestamp: number;
}
// Their sub: slot gets a new number (fix = the number was unknown, not a real sub)
export interface OppSubEvent {
  kind: 'oppSub';
  id: string;
  rallyId?: string;
  set: number;
  slot: number;
  num: string;
  role: OppRole;
  fix?: boolean;
  liberoRests?: boolean;
  timestamp: number;
}
interface OppRotateEvent {
  kind: 'oppRotate';
  id: string;
  rallyId?: string;
  set: number;
  delta: number;
  timestamp: number;
}
export interface OppLiberoEvent {
  kind: 'oppLibero';
  id: string;
  rallyId?: string;
  set: number;
  libero: OppLibero;
  liberoRests?: boolean;
  timestamp: number;
}

// IDS-161: opponent rotation observed without a lineup. Absolute values after the observation:
// rotation = position of their setter now, double = their double switch is on.
interface OppLightEvent {
  kind: 'oppLight';
  id: string;
  rallyId?: string;
  set: number;
  rotation: number | null;
  double: boolean;
  timestamp: number;
}

export type MatchEvent =
  | StatEvent
  | PointEvent
  | ScoreCorrectionEvent
  | SubEvent
  | LiberoEvent
  | RotateEvent
  | TimeoutEvent
  | OppAttackEvent
  | OppSubEvent
  | OppRotateEvent
  | OppLiberoEvent
  | OppLightEvent;

export type RallyStep = 'our_serve' | 'opp_serve' | 'our_attack' | 'opp_attack';

export interface PendingRally {
  id: string;
  set: number;
  servingTeam: TeamSide;
  step: RallyStep;
  actions: (StatEvent | OppAttackEvent)[]; // not yet committed (e.g. a pass before the attack)
  trail?: string[]; // breadcrumb, incl. opponent actions
  lastAt?: number; // time of the last step (Undo order vs timeouts/subs)
  history: { step: RallyStep; actionCount: number; trailCount?: number }[];
}
