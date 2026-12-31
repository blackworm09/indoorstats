import type { Player, OppRole, OpponentRosterPlayer, OppLibero, OppLineup, SetLineup } from './lineup';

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
