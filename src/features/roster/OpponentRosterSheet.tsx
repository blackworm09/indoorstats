import { responsiveBackdrop, rosterPanel } from '../../shared/ui/overlayStyles';
import { SetupActionBar } from '../../shared/ui/SetupActionBar';
import { headerFrame, headerTitle, scrollContent, contentPadding } from '../../shared/ui/layoutStyles';
import { buttonClass, primaryClass } from '../../shared/ui/buttonStyles';
import { useState } from 'react';
import { t } from '../../shared/i18n/i18n';
import type { OppCourt } from '../../domain/lineup/opponentCourt';
import { correctOpponentRoster, opponentNeeded } from '../../domain/roster/opponentRoster';
import { MatchRosterLimitNotice, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from '../../shared/ui/rosterDialogFocus';
import type { GameState } from '../../contracts/match';
import type { OpponentRosterPlayer } from '../../contracts/lineup';

// Opponent match roster during a match: add, correct or delete any player. Nothing changes before Save.
export function OpponentRosterSheet({
  state,
  court,
  onSave,
  onClose,
}: {
  state: GameState;
  court: OppCourt;
  onSave: (roster: OpponentRosterPlayer[]) => boolean;
  onClose: () => void;
}) {
  const [players, setPlayers] = useState<OpponentRosterPlayer[]>(() => state.oppRoster ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const dialog = useRosterDialogFocus();
  const entered = players.filter((p) => p.number.trim() || p.name.trim()); // ignore rows left empty
  const changed = JSON.stringify(entered) !== JSON.stringify(state.oppRoster ?? []);
  const edit = (next: OpponentRosterPlayer[]) => {
    setPlayers(next);
    setProblem(null);
  };
  const needed = (id: string) => opponentNeeded(court, state.oppRoster?.find((p) => p.id === id)?.number ?? '');
  const change = (player: OpponentRosterPlayer) => {
    const before = players.find((p) => p.id === player.id);
    const reason = before && (before.role === 'libero') !== (player.role === 'libero') ? needed(player.id) : null;
    if (reason) setProblem(reason);
    else edit(players.map((p) => (p.id === player.id ? player : p)));
  };
  const remove = (id: string) => {
    const reason = needed(id);
    if (reason) setProblem(reason);
    else edit(players.filter((p) => p.id !== id));
  };
  return (
    <div className={responsiveBackdrop}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="opponent-roster-title"
        tabIndex={-1}
        data-opponent-roster
        className={rosterPanel}
      >
        <header className={headerFrame}>
          <h2 id="opponent-roster-title" className={`${headerTitle} uppercase`}>
            {t('Match roster')} · <span className="text-secondary">{state.opponentName || t('Opponent')}</span>
          </h2>
        </header>
        <div className={`${scrollContent} ${contentPadding}`}>
          <RosterEditor
            players={players}
            opponent
            compact
            addBelowList
            validationRoster={players}
            onChange={change}
            onAdd={(player) => edit([...players, player])}
            onRemove={remove}
          />
        </div>
        <SetupActionBar
          notice={
            <div className="min-w-0 flex-1 space-y-1">
              <MatchRosterLimitNotice count={entered.length} />
              <p role="alert" className="min-w-0 flex-1 text-sm text-bad">
                {problem && t(problem)}
              </p>
            </div>
          }
          secondary={
            changed && (
              <button type="button" className={buttonClass + ' shrink-0'} onClick={onClose}>
                {t('Cancel')}
              </button>
            )
          }
        >
          <button
            type="button"
            data-opponent-roster-done
            className={(changed ? primaryClass : buttonClass) + ' shrink-0'}
            disabled={changed && !correctOpponentRoster(state, entered, court)}
            onClick={() => {
              if (!changed || onSave(entered)) onClose();
              else setProblem('Roster not saved');
            }}
          >
            {t(changed ? 'Save' : 'Done')}
          </button>
        </SetupActionBar>
      </div>
    </div>
  );
}
