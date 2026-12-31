import { Users } from 'lucide-react';
import { labeledButton } from '../../shared/ui/buttonStyles';
import { PreparationActions, type PreparationNavigation } from './PreparationActions';
import { TeamSwitch } from '../../shared/ui/TeamSwitch';
import { rotationLayout, scrollContent } from '../../shared/ui/layoutStyles';
import type { ReactNode } from 'react';
import { uid } from '../../eventId';
import { t } from '../../i18n';
import { OpponentStartCard } from '../../OpponentLightRotation';
import { RefereeSheet } from '../../RefereeSheet';
import { activePlayers } from '../../roster';
import type { GameState, OpponentRosterPlayer, TeamSide } from '../../types';
import { LineupEditor } from './LineupEditor';
import { isComplete, type Candidate } from './six';
import type { useSetBreak } from './useSetBreak';

export function RosterLink({ onRoster }: { onRoster: () => void }) {
  return (
    <button
      type="button"
      aria-label={t('Team Roster')}
      data-team-roster
      onClick={onRoster}
      className={`${labeledButton} absolute right-0 flex items-center gap-2 border-line max-sm:px-2`}
    >
      <Users aria-hidden="true" className="size-4" />
      <span className="max-sm:hidden">{t('Team Roster')}</span>
    </button>
  );
}

type Props = {
  state: GameState;
  lineups: ReturnType<typeof useSetBreak>;
  navigation: PreparationNavigation;
  side: TeamSide;
  onSide: (side: TeamSide) => void;
  stats?: Record<TeamSide, ReactNode>; // nothing has been played before the first set
  onSaveOpponentRoster: (players: OpponentRosterPlayer[]) => boolean;
};

export function LineupSwitch({ side, onSide, lineups }: Pick<Props, 'side' | 'onSide' | 'lineups'>) {
  return (
    <div data-lineup-switch className="flex justify-center gap-1 [&>button]:max-sm:px-1">
      <TeamSwitch team={side} onTeam={onSide} dataAttribute="data-break-side">
        {(team) => (
          <>
            {t(team === 'own' ? 'Us' : 'Them')}
            {lineups[team].confirmed && ' \u2713'}
          </>
        )}
      </TeamSwitch>
    </div>
  );
}
/** IDS-195: a complete lineup that was not kept yet is kept right here, never a dead end without Start set. */
function keepHere(own: ReturnType<typeof useSetBreak>['own']) {
  if (own.confirmed || !isComplete(own.six)) return undefined;
  return { onConfirm: () => void own.onConfirm(), canConfirm: true };
}

/** IDS-195: from either side, the forward action leads to the lineup that is still missing. */
function nextLineup(lineups: Props['lineups'], side: TeamSide, onSide: (side: TeamSide) => void) {
  if (lineups.ready) return undefined;
  if (side === 'opponent' && !lineups.own.confirmed)
    return { target: 'Own Starting 6', notice: 'Own lineup incomplete', onGo: () => onSide('own') };
  if (side === 'own' && lineups.scouted && !lineups.opponent.confirmed)
    return { target: 'Opponent Starting 6', onGo: () => onSide('opponent') };
  return undefined;
}

/** Both lineups of a set, the same in every set. */
export function Lineups({ state, lineups, side, onSide, stats, onSaveOpponentRoster, ...props }: Props) {
  const navigation = { ...props.navigation, missing: nextLineup(lineups, side, onSide) };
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
      {side === 'opponent' && !lineups.scouted ? (
        <>
          <div data-preparation-content className={scrollContent}>
            <div data-opponent-rotation className={rotationLayout}>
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
                  complete={isComplete(lineups.own.six)}
                  onEdit={() => onSide('own')}
                />
              </div>
            </div>
          </div>
          <PreparationActions navigation={navigation} editor={keepHere(lineups.own)} />
        </>
      ) : (
        <LineupEditor
          key={side}
          navigation={navigation}
          confirmTarget={
            side === 'own' && (!lineups.scouted || !lineups.opponent.confirmed)
              ? lineups.scouted
                ? 'Opponent Starting 6'
                : 'Opponent rotation'
              : undefined
          }
          team={side}
          {...lineups[side]}
          onConfirm={() => lineups[side].onConfirm() && onSide('opponent')}
          onAdd={side === 'opponent' ? addOpponent : undefined}
          stats={stats?.[side]}
        />
      )}
    </>
  );
}
