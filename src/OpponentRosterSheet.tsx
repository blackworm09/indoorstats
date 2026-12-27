import { useState } from 'react';
import { t } from './i18n';
import type { OppCourt } from './opp';
import { correctOpponentRoster, opponentNeeded } from './opponentRoster';
import { buttonClass, MatchRosterLimitNotice, primaryClass, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from './rosterDialogFocus';
import type { GameState, OpponentRosterPlayer } from './types';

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
    <div className="fixed inset-0 z-100 bg-black/80 flex items-end sm:items-center justify-center">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="opponent-roster-title"
        tabIndex={-1}
        data-opponent-roster
        className="bg-surface text-ink border border-line rounded-t-2xl sm:rounded-2xl max-h-[96dvh] w-full max-w-5xl flex flex-col overflow-hidden"
      >
        <header className="shrink-0 p-4 border-b border-line">
          <h2 id="opponent-roster-title" className="min-w-0 break-words font-display text-3xl font-bold uppercase">
            {t('Match roster')} · <span className="text-secondary">{state.opponentName || t('Opponent')}</span>
          </h2>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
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
        <footer className="shrink-0 p-3 border-t border-line space-y-2">
          <div className="flex items-center justify-end gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <MatchRosterLimitNotice count={entered.length} />
              <p role="alert" className="min-w-0 flex-1 text-sm text-bad">
                {problem && t(problem)}
              </p>
            </div>
            {changed && (
              <button type="button" className={buttonClass + ' shrink-0'} onClick={onClose}>
                {t('Cancel')}
              </button>
            )}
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
          </div>
        </footer>
      </div>
    </div>
  );
}
