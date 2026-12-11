import { useState } from 'react';
import { MatchFields } from './Home';
import { t } from './i18n';
import { correctRoster, removalProblem } from './matchRoster';
import { activePlayers, hasPlayerReference, validateRoster } from './roster';
import { buttonClass, newRosterPlayer, primaryClass, RosterEditor } from './RosterEditor';
import { GameState, Player } from './types';
import { localDate, parseMatchDate, playerLabel, validMatchDate } from './utils';

export function LiveMatchEditor({ state, teamPlayers, onSave, onClose, confirm }: {
  state: GameState;
  teamPlayers: Player[];
  onSave: (next: GameState) => void;
  onClose: () => void;
  confirm: (message: string, apply: () => void) => void;
}) {
  const [roster, setRoster] = useState(() => [...state.players, ...teamPlayers.filter(p => !state.players.some(x => x.id === p.id))]);
  const oldPlayers = activePlayers(state);
  const [selected, setSelected] = useState(() => oldPlayers.map(p => p.id));
  const initialDate = validMatchDate(state.matchDate) ? state.matchDate : localDate(parseMatchDate(state.matchDate));
  const [date, setDate] = useState(validMatchDate(initialDate) ? initialDate : '');
  const [opponent, setOpponent] = useState(state.opponentName);
  const [subLimit, setSubLimit] = useState(state.subLimit);
  const [problem, setProblem] = useState<string | null>(null);
  const current = roster.filter(p => selected.includes(p.id));
  const locked = new Set(state.players.filter(p => hasPlayerReference(state, p.id)).map(p => p.id));
  const rosterChanged = current.length !== oldPlayers.length || current.some(p => !oldPlayers.includes(p));
  const removed = oldPlayers.filter(p => !selected.includes(p.id));
  const added = current.some(p => !oldPlayers.some(old => old.id === p.id));

  const toggle = (id: string) => {
    const removing = selected.includes(id);
    const reason = removing && oldPlayers.some(p => p.id === id) ? removalProblem(state, id) : null;
    if (reason) { setProblem(reason); return; }
    setProblem(null);
    setSelected(prev => removing ? prev.filter(value => value !== id) : [...prev, id]);
  };
  const addPlayer = () => {
    const p = newRosterPlayer(roster);
    setRoster(prev => [...prev, p]);
    setSelected(prev => [...prev, p.id]);
  };
  const save = () => {
    const corrected = rosterChanged ? correctRoster(state, current) : state;
    if (!corrected) { setProblem('The roster change could not be applied safely.'); return; }
    const next = {
      ...corrected, subLimit,
      opponentName: opponent === state.opponentName ? state.opponentName : opponent.trim(),
      matchDate: date === initialDate ? state.matchDate : date,
    };
    const apply = () => onSave(next);
    const historical = removed.filter(p => locked.has(p.id));
    if (historical.length) {
      confirm(t('Apply roster changes? The match history for {players} is preserved.', { players: historical.map(p => playerLabel(p)).join(', ') }), apply);
    } else if (added || removed.length) {
      confirm(t('Apply the changes to the match roster?'), apply);
    } else apply();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 flex items-end sm:items-center justify-center">
      <div role="dialog" aria-modal="true" aria-label={t('Match roster')}
        className="bg-surface text-ink border border-line rounded-t-2xl sm:rounded-2xl max-h-[96dvh] w-full max-w-5xl overflow-y-auto p-5 space-y-4">
        <h2 className="font-display text-3xl font-bold uppercase">{t('Match roster')}</h2>
        <MatchFields opponent={opponent} date={date} setOpponent={setOpponent} setDate={setDate} />
        <div className="flex items-center gap-2">
          <span>{t('Subs per set')}</span>
          <button onClick={() => setSubLimit(value => Math.max(0, value - 1))} className={buttonClass} aria-label="−">−</button>
          <output>{subLimit}</output>
          <button onClick={() => setSubLimit(value => value + 1)} className={buttonClass} aria-label="+">+</button>
        </div>
        <RosterEditor players={roster} selected={selected} locked={locked} onToggle={toggle} onAdd={addPlayer}
          onChange={player => setRoster(prev => prev.map(p => p.id === player.id ? player : p))} />
        {problem && <p role="alert" className="text-bad">{t(problem)}</p>}
        <div className="flex gap-2">
          <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>
          <button onClick={save} className={primaryClass}
            disabled={(opponent !== state.opponentName && !opponent.trim()) || (date !== initialDate && !validMatchDate(date))
              || (rosterChanged && !validateRoster(current).valid)}>{t('Save')}</button>
        </div>
      </div>
    </div>
  );
}
