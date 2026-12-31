import { screen, headerFrame, headerTitle } from '../../shared/ui/layoutStyles';
import { useEffect, useRef } from 'react';
import { t } from '../../shared/i18n/i18n';
import { MatchHomeButton } from '../../shared/ui/SetupActionBar';
import type { PreparationSaves } from '../../contracts/setupContracts';
import type { GameState } from '../../contracts/match';
import type { OpponentRosterPlayer, TeamSide } from '../../contracts/lineup';
import type { PreparedDraft } from '../../contracts/resume';

import { RosterLink, LineupSwitch, Lineups } from './Lineups';
import { useSetBreak } from './useSetBreak';
import { useTrail } from './useTrail';

type Props = PreparationSaves & {
  state: GameState;
  initial?: PreparedDraft;
  onSaveOpponentRoster: (players: OpponentRosterPlayer[]) => boolean;
  onRoster?: () => void; // a running match, for a forgotten player
  onStart: () => void;
  onHome: (draft: PreparedDraft) => void;
  onBack?: (draft: PreparedDraft) => void; // the match roster, while the match is being created
};

/** IDS-213: before the first set, straight to our lineup. The same screen as in the set break, without numbers yet. */
export function FirstLineup({
  state,
  initial,
  onSaveOpponentRoster,
  onRoster,
  onStart,
  onHome,
  onBack,
  ...saves
}: Props) {
  const lineups = useSetBreak(state, initial, saves);
  const { at: side, previous, go, back } = useTrail<TeamSide>(lineups.startSide, Object.is);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const leave = onBack ?? onHome;
  return (
    <div data-first-lineup={side} className={screen}>
      <header
        className={`${headerFrame} !grid grid-cols-centered-header [&>h1]:justify-self-end [&>h1]:max-sm:text-xs`}
      >
        <MatchHomeButton onHome={() => onHome(lineups.draft(side))} />
        <LineupSwitch side={side} onSide={go} lineups={lineups} />
        <h1 ref={heading} tabIndex={-1} className={`${headerTitle} uppercase tracking-label outline-none`}>
          {t('Set {n}', { n: lineups.set })}
        </h1>
      </header>
      {side === 'own' && onRoster && (
        <div className="relative mr-2 h-control shrink-0">
          <RosterLink onRoster={onRoster} />
        </div>
      )}
      <Lineups
        state={state}
        lineups={lineups}
        navigation={{
          set: lineups.set,
          ready: lineups.ready,
          backLabel: previous
            ? previous === 'own'
              ? 'Own Starting 6'
              : lineups.scouted
                ? 'Opponent Starting 6'
                : 'Opponent rotation'
            : onBack
              ? state.oppScout
                ? 'Opponent match roster'
                : 'Own match roster'
              : 'Home',
          onStart,
          onBack: () => back() || leave(lineups.draft(side)),
        }}
        side={side}
        onSide={go}
        onSaveOpponentRoster={onSaveOpponentRoster}
      />
    </div>
  );
}
