import { Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { uid } from '../../eventId';
import { t } from '../../i18n';
import { OpponentStartCard } from '../../OpponentLightRotation';
import { RefereeSheet } from '../../RefereeSheet';
import { activePlayers } from '../../roster';
import type { GameState, OpponentRosterPlayer, TeamSide } from '../../types';
import { LineupEditor } from './LineupEditor';
import type { Candidate } from './six';
import type { useSetBreak } from './useSetBreak';

export const button =
  'min-h-11 rounded-lg border px-3 font-display text-sm font-bold uppercase tracking-label whitespace-nowrap';
const SIDES = [
  { side: 'own', label: 'Us', on: 'border-primary bg-primary text-background', off: 'border-line text-primary' },
  {
    side: 'opponent',
    label: 'Them',
    on: 'border-secondary bg-secondary text-background',
    off: 'border-line text-secondary',
  },
] as const;

type Props = {
  state: GameState;
  lineups: ReturnType<typeof useSetBreak>;
  side: TeamSide;
  onSide: (side: TeamSide) => void;
  stats?: Record<TeamSide, ReactNode>; // nothing has been played before the first set
  onSaveOpponentRoster: (players: OpponentRosterPlayer[]) => boolean;
  onRoster?: () => void;
};

/** Both lineups of a set, the same in every set. */
export function Lineups({ state, lineups, side, onSide, stats, onSaveOpponentRoster, onRoster }: Props) {
  const addOpponent = (player: Candidate) => {
    if (!state.oppRoster) {
      lineups.remember(player);
      return true;
    }
    const { number, name, role } = player;
    return onSaveOpponentRoster([...state.oppRoster, { id: uid('op'), number, name, role }]);
  };
  return (
    <>
      <div className="flex shrink-0 gap-2 border-b border-line px-2 py-2 lg:px-4">
        {SIDES.map(({ side: team, label, on, off }) => (
          <button
            key={team}
            type="button"
            data-break-side={team}
            aria-pressed={side === team}
            onClick={() => onSide(team)}
            className={`${button} ${side === team ? on : off}`}
          >
            {t(label)}
            {lineups[team].confirmed && ' ✓'}
          </button>
        ))}
        {side === 'own' && onRoster && (
          <button
            type="button"
            data-team-roster
            onClick={onRoster}
            className={`${button} ml-auto flex items-center gap-2 border-line`}
          >
            <Users aria-hidden="true" className="size-4" /> {t('Team Roster')}
          </button>
        )}
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto ${lineups.ready ? 'pb-18 sm:pb-0' : ''}`}>
        {side === 'opponent' && !lineups.scouted ? (
          <div data-opponent-rotation className="mx-auto grid max-w-6xl items-start gap-4 p-3 sm:p-5 lg:grid-cols-5">
            <div className="min-w-0 lg:order-last lg:col-span-2">
              <OpponentStartCard
                name={state.opponentName || t('Opponent')}
                value={lineups.rotation}
                onPick={lineups.pickRotation}
              />
            </div>
            <div className="min-w-0 lg:col-span-3">
              <RefereeSheet
                teamName={state.teamName || t('Team')}
                lineup={lineups.ownLineup}
                players={activePlayers(state)}
                confirmed={lineups.own.confirmed}
                onEdit={() => onSide('own')}
              />
            </div>
          </div>
        ) : (
          <LineupEditor
            key={side}
            team={side}
            {...lineups[side]}
            onConfirm={() => lineups[side].onConfirm() && onSide('opponent')}
            onAdd={side === 'opponent' ? addOpponent : undefined}
            stats={stats?.[side]}
          />
        )}
      </div>
    </>
  );
}

/** Top right, on the phone at the bottom. */
export const StartButton = ({ set, ready, onStart }: { set: number; ready: boolean; onStart: () => void }) => (
  <button
    type="button"
    data-start-set
    disabled={!ready}
    onClick={onStart}
    className={`${button} fixed inset-x-2 bottom-safe z-50 min-h-13 border-ink bg-ink text-background sm:max-lg:px-2 sm:max-lg:text-xs sm:max-lg:tracking-normal disabled:hidden sm:static sm:min-h-11 sm:disabled:block sm:disabled:opacity-35`}
  >
    {t('Start set {n}', { n: set })}
  </button>
);
