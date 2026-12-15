import { useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { OppPlayerCards } from './OpponentEditorControls';
import type { OppCourt } from './opp';
import { opponentBank, validOpponentRoster } from './opponentRoster';
import { compareJerseys } from './roster';
import { buttonClass, MatchRosterLimitNotice, newRosterPlayer, primaryClass, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { MatchHomeButton } from './SetupActionBar';
import type { OpponentRosterPlayer } from './types';

export function OpponentChangeSheet({ court, roster, target, opponentName, onPick, onAdd, onClose, initialPlayer, onPause }: {
  court: OppCourt;
  roster: OpponentRosterPlayer[];
  target: number | 'libero';
  opponentName: string;
  onPick: (player: OpponentRosterPlayer, target: number | 'libero') => void;
  onAdd: (player: OpponentRosterPlayer) => boolean;
  onClose: () => void;
  initialPlayer?: OpponentRosterPlayer;
  onPause?: (target: number | 'libero', adding?: OpponentRosterPlayer) => void;
}) {
  const [pickedTarget, setTarget] = useState(target);
  const [player, setPlayer] = useState(initialPlayer);
  const dialog = useRosterDialogFocus();
  const addButton = useRef<HTMLButtonElement>(null);
  const returnToAdd = useRef(false);
  useLayoutEffect(() => {
    if (!player && returnToAdd.current) {
      returnToAdd.current = false;
      addButton.current?.focus();
    }
  }, [player]);
  const libero = pickedTarget === 'libero';
  const baseSlot = court.liberoPos === null ? undefined : court.posSlot[court.liberoPos - 1];
  const shown = libero ? court.liberoNum : court.nums[pickedTarget];
  const position = libero ? court.liberoPos : court.posSlot.indexOf(pickedTarget) + 1;
  const candidates = libero
    ? roster.filter(p => p.role === 'libero' && p.number !== court.liberoNum && !court.nums.includes(p.number))
      .sort((a, b) => compareJerseys(a.number, b.number))
    : opponentBank(court, roster, pickedTarget);
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-black/70">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="opponent-change-title" tabIndex={-1}
        data-opp-roster-change className="bg-surface text-ink border border-line rounded-t-2xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-surface p-4 sm:px-6 flex items-start justify-between gap-2">
          <h2 id="opponent-change-title" className="min-w-0 break-words font-display text-2xl uppercase text-secondary">
            {opponentName || t('Opponent')} · {t(libero ? 'Libero swap' : 'Opponent sub')} · #{shown} · P{position}
          </h2>
          <div className="flex items-center gap-2">
            {onPause && <MatchHomeButton onHome={() => onPause(pickedTarget, player)} />}
            <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>
          </div>
        </div>
        <div className="p-4 sm:px-6 space-y-4">
        {player ? <AddOpponentPlayer roster={roster} player={player} onChange={setPlayer} onAdd={onAdd} onBack={() => {
          returnToAdd.current = true;
          setPlayer(undefined);
        }} /> : (
          <>
            {candidates.length > 0
              ? <OppPlayerCards players={candidates} onPick={p => onPick(p, pickedTarget)} />
              : <p className="text-mute">{t('No eligible opponent player on the bench.')}</p>}
            <div className="flex flex-wrap gap-2">
              <button ref={addButton} onClick={() => setPlayer(newRosterPlayer(roster))} className={buttonClass}>{t('Add player')}</button>
              {libero && baseSlot !== undefined && (
                <button onClick={() => setTarget(baseSlot)} className={buttonClass}>
                  {t('Select base player #{n}', { n: court.nums[baseSlot] })}
                </button>
              )}
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
}

function AddOpponentPlayer({ roster, player, onChange, onAdd, onBack }: {
  roster: OpponentRosterPlayer[];
  player: OpponentRosterPlayer;
  onChange: (p: OpponentRosterPlayer) => void;
  onAdd: (p: OpponentRosterPlayer) => boolean;
  onBack: () => void;
}) {
  const form = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { form.current?.querySelector<HTMLInputElement>('[data-roster-number]')?.focus(); }, []);
  const next = [...roster, player];
  return (
    <div ref={form} className="space-y-3">
      <RosterEditor players={[player]} onChange={onChange} opponent validationRoster={next} />
      <MatchRosterLimitNotice count={next.length} />
      <div className="flex gap-2">
        <button onClick={onBack} className={buttonClass}>{t('Back')}</button>
        <button onClick={() => { if (onAdd(player)) onBack(); }} className={primaryClass}
          disabled={!validOpponentRoster(next)}>{t('Save')}</button>
      </div>
    </div>
  );
}
