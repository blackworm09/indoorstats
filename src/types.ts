export type TeamSide = 'own' | 'opponent';
export type Role = 'outside' | 'middle' | 'opposite' | 'setter' | 'libero';
export type Skill = 'serve' | 'attack' | 'pass' | 'set'; // 'set' = setter credit on a teammate's attack
export type Grade = 'minus' | 'zero' | 'plus'; // shown as − / 0 / #

export interface Player {
  id: string;
  name: string;
  number: string;
  role: Role;
  onCourt?: boolean; // legacy (pre-rotation saves); court now comes from the set lineup
  slot?: number; // stable placeholder number for unnamed players
}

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

export const POINT_REASONS: { reason: Exclude<PointReason, 'other'>; team: TeamSide; label: string }[] = [
  { reason: 'opp_attack_point', team: 'opponent', label: 'Attack point opponent' },
  { reason: 'opp_ace', team: 'opponent', label: 'Ace opponent' },
  { reason: 'opp_attack_error', team: 'own', label: 'Attack mistake opponent' },
  { reason: 'opp_serve_error', team: 'own', label: 'Service mistake opponent' },
];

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

// Starting lineup for one set. positions[0] = P1 ... positions[5] = P6
export interface SetLineup {
  positions: (string | null)[];
  liberoId: string | null; // receive libero (or the only libero)
  libero2Id?: string | null; // defence libero: comes in when we serve. Unset = one libero all set
  liberoReplaces: string[];
  firstServe: TeamSide | null;
}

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

type TrackMode = 'rally' | 'quick';

export interface GameState {
  resume?: MatchResume;
  matchId?: string; // IDS-146: stable identity across activation and archive; absent in legacy saves
  players: Player[];
  activeRosterIds?: string[];
  teamName?: string;
  events: MatchEvent[];
  setHistory: { own: number; opponent: number }[];
  sets: { own: number; opponent: number };
  matchDate: string;
  opponentName: string;
  autoScore: boolean;
  subLimit: number;
  mode?: TrackMode; // legacy
  pending: PendingRally | null;
  lineups: Record<number, SetLineup>;
  templateLineup?: SetLineup | null; // last used lineup retained in stored match state
  teamId?: string;
  alertLog?: AlertLogEntry[]; // every time an alert showed up on the live screen
  oppRoster?: OpponentRosterPlayer[]; // undefined = legacy opponent input
  oppScout?: boolean; // opponent scouting is on for this match
  oppLineups?: Record<number, OppLineup>; // their captured lineup per set
  oppStartRotations?: Record<number, number>; // IDS-161: their starting rotation per set, without a lineup
  lastRally?: { set: number; rallyId: string; pending: PendingRally } | null; // state before the final tap of the last rally (Back reopens it)
}

interface AlertLogEntry {
  id: string;
  set: number;
  time: number;
  own: number;
  opponent: number;
  text: string;
}

// Buttons in quick-tap mode
export const SKILLS_BY_ROLE: Record<Role, Skill[]> = {
  outside: ['serve', 'attack', 'pass'],
  middle: ['serve', 'attack', 'pass'],
  opposite: ['serve', 'attack', 'pass'],
  setter: ['serve', 'attack'],
  libero: ['pass'],
};

// What the report shows per role (assists are recorded automatically)
export const REPORT_SKILLS_BY_ROLE: Record<Role, Skill[]> = {
  outside: ['serve', 'attack', 'pass'],
  middle: ['serve', 'attack', 'pass'],
  opposite: ['serve', 'attack', 'pass'],
  setter: ['serve', 'attack', 'set'],
  libero: ['pass'],
};

export const SKILL_LABEL: Record<Skill, string> = { serve: 'Serve', attack: 'Attack', pass: 'Pass', set: 'Assist' };
export const SKILL_SHORT: Record<Skill, string> = { serve: 'SRV', attack: 'ATK', pass: 'PAS', set: 'SET' };
export const GRADE_LABEL: Record<Grade, string> = { minus: '−', zero: '0', plus: '#' };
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
export interface SavedMatch {
  id: string;
  teamId: string | null;
  teamName: string;
  savedAt: number;
  state: GameState;
}

// IDS-146 A2.1: editor-only phase assignment; persisted lineup formats are unchanged.
export type LiberoPhase = 'rec' | 'def';

// An unfinished replacement choice belongs to the lineup draft.
export type PendingLiberoReplacement = { id: string; slot: number };

export type LiberoMode = 0 | 1 | 2;

// IDS-134 R5: keep unfinished libero choices in the setup draft only.
export type StartingLineupEditor = {
  libMode: LiberoMode;
  pendingLibero: string | null;
  pendingPhase?: LiberoPhase | null;
  slot?: number | null;
  customLiberoReplaces: boolean;
  pendingLiberoReplaces: PendingLiberoReplacement[];
};

export type OpponentDraft = { roster: OpponentRosterPlayer[]; lineup: OppLineup | null; selected?: string[] };

// IDS-125: a dialog draft never replaces the match until every selected player
// and changed field has passed the existing live-roster validation.
export type RosterDraft = {
  players: Player[];
  selected: string[];
  opponent: string;
  date: string;
  subLimit: number;
};

export type OwnLineupDraft = { lineup: SetLineup; editor: StartingLineupEditor };
export type OppLineupDraft = {
  lineup: OppLineup;
  slot: number | null;
  number: string;
  liberoNumber: string;
  pending: string | null;
  phase: LiberoPhase | null;
  reapplyReplacements: boolean;
};

export type SetupDraft = {
  id: string;
  step: number;
  pick: string;
  scouting: boolean;
  date: string;
  manualOpponent: string | null;
  opponentChoice: string;
  newOpponentName: string;
  acceptedNewName: string;
  teamRoster: Player[];
  pool: Player[];
  selected: string[];
  nameDraft: string | null;
  opponent: OpponentDraft;
  opponentDirty: boolean;
  pendingOpponentLibero?: OpponentRosterPlayer;
  own?: OwnLineupDraft;
  opponentEditor?: OppLineupDraft;
  preparationSide?: PreparedDraft['side'];
};

export type PreparedDraft = { side: 'overview' | 'own' | 'opponent'; own?: OwnLineupDraft; opponent?: OppLineupDraft };
export type RallyEditor =
  | { kind: 'quick'; playerId: string }
  | { kind: 'opponent-change'; target: number | 'libero'; adding?: OpponentRosterPlayer }
  | { kind: 'opponent-sub'; slot: number; number: string; role: OppRole }
  | { kind: 'opponent-libero'; libero: OppLibero; field: 'rec' | 'def'; number: string };
export type RallySelection = {
  editor?: RallyEditor;
  own: { key: string; id: string | null };
  opponent: { key: string; slot: number | 'libero'; num: string; receiving: boolean } | null;
};
export type OpponentSetupResume = {
  kind: 'opponent-setup';
  roster: OpponentDraft;
  lineup?: OppLineupDraft;
  step?: 'roster' | 'lineup';
};
export type LiveEditorDraft =
  | { kind: 'roster'; draft: RosterDraft }
  | { kind: 'own'; draft: OwnLineupDraft }
  | { kind: 'opponent'; draft: OppLineupDraft }
  | OpponentSetupResume;

export type AnalysisLocation = {
  page: 'analysis';
  mode: 'quick' | 'detail';
  filter: number | null;
  betweenSets: boolean;
  selection?: RallySelection;
};
export type ResumeLocation =
  | { page: 'setup'; draft: SetupDraft }
  | { page: 'starting'; draft: PreparedDraft }
  | { page: 'live'; selection?: RallySelection; editor?: LiveEditorDraft; analysis?: AnalysisLocation }
  | AnalysisLocation;
export type MatchResume = {
  version: 1;
  matchId: string | null;
  set: number;
  location: ResumeLocation;
  review?: AnalysisLocation;
};

export type LiveResumeLocation = Extract<ResumeLocation, { page: 'live' }>;
