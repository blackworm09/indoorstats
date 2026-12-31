import type { Player, OpponentRosterPlayer, OppLineup, SetLineup } from './lineup';
import type { MatchEvent, PendingRally } from './events';
import type { MatchResume } from './resume';

type TrackMode = 'rally' | 'quick';

export interface GameState {
  resume?: MatchResume;
  matchId?: string; // IDS-146: stable identity across activation and archive; absent in legacy saves
  players: Player[];
  activeRosterIds?: string[];
  teamName?: string;
  events: MatchEvent[];
  /** IDS-186: terminal without awarding a set or a match winner. */
  endedEarly?: true;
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

export interface SavedMatch {
  id: string;
  teamId: string | null;
  teamName: string;
  savedAt: number;
  state: GameState;
}
