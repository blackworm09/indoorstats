import { useEffect, useRef } from 'react';
import { t } from '../../i18n';
import { MatchHomeButton } from '../../SetupActionBar';
import type { PreparationSaves } from '../../setupContracts';
import { BackButton } from '../../shared/ui/BackButton';
import type { GameState, OpponentRosterPlayer, PreparedDraft, TeamSide } from '../../types';
import { Lineups, StartButton } from './Lineups';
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
  const { at: side, go, back } = useTrail<TeamSide>(lineups.startSide, Object.is);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const leave = onBack ?? onHome;
  return (
    <div data-first-lineup={side} className="flex h-full flex-col bg-background text-ink">
      <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 py-1.5 lg:px-4">
        <div className="flex flex-1 gap-2">
          <BackButton onBack={() => back() || leave(lineups.draft(side))} />
          <MatchHomeButton onHome={() => onHome(lineups.draft(side))} />
        </div>
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-display text-2xl font-bold uppercase tracking-label outline-none"
        >
          {t('Set {n}', { n: lineups.set })}
        </h1>
        <div className="flex flex-1 justify-end">
          <StartButton set={lineups.set} ready={lineups.ready} onStart={onStart} />
        </div>
      </header>
      <Lineups
        state={state}
        lineups={lineups}
        side={side}
        onSide={go}
        onSaveOpponentRoster={onSaveOpponentRoster}
        onRoster={onRoster}
      />
    </div>
  );
}
