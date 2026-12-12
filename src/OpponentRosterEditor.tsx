import { useState } from 'react';
import { t } from './i18n';
import { OppLineupSheet, OppPlayerCards } from './OppViews';
import { emptyOppLineup, OppCourt } from './opp';
import { opponentBank, validOpponentRoster, usableOpponentLineup } from './opponentRoster';
import { compareJerseys } from './roster';
import { buttonClass, newRosterPlayer, primaryClass, RosterEditor } from './RosterEditor';
import { OppLineup, OpponentRosterPlayer } from './types';

export type OpponentDraft = { roster: OpponentRosterPlayer[]; lineup: OppLineup | null };
export const emptyOpponentDraft = (): OpponentDraft => ({ roster: [], lineup: null });

export function OpponentSetupFlow({ setNum, current, draft, onChange, onSave, onClose, onBack }: {
  current?: boolean;
  setNum: number;
  draft: OpponentDraft;
  onChange: (draft: OpponentDraft) => void;
  onSave: (roster: OpponentRosterPlayer[], lineup: OppLineup) => void;
  onClose: () => void;
  onBack?: () => void;
}) {
  const [lineupOpen, setLineupOpen] = useState(false);
  const roster = draft.roster;
  const setRoster = (next: OpponentRosterPlayer[]) => onChange({
    roster: next, lineup: draft.lineup && usableOpponentLineup(draft.lineup, next),
  });
  const backToRoster = (lineup: OppLineup) => {
    onChange({ ...draft, lineup });
    setLineupOpen(false);
  };
  if (lineupOpen) return <OppLineupSheet setNum={setNum} current={current} initial={draft.lineup ?? emptyOppLineup()}
    roster={roster} onSave={lineup => onSave(roster, lineup)} onClose={onClose} onBackToRoster={backToRoster} />;

  return (
    <div className="fixed inset-0 z-[125] bg-background text-ink overflow-y-auto p-4 sm:p-8" data-opponent-roster>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="font-display text-3xl font-bold uppercase text-secondary">{t('Opponent roster')}</h1>
        <RosterEditor players={roster} opponent onAdd={() => setRoster([...roster, newRosterPlayer(roster)])}
          onChange={p => setRoster(roster.map(old => old.id === p.id ? p : old))}
          onRemove={id => setRoster(roster.filter(p => p.id !== id))} />
        {roster.filter(p => p.role !== 'libero').length < 6
          && <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>}
        <div className="flex flex-wrap gap-2">
          <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>
          {onBack && <button onClick={onBack} className={buttonClass}>{t('Back')}</button>}
          <button onClick={() => setLineupOpen(true)} className={primaryClass} disabled={!validOpponentRoster(roster)}>
            {t('Next')} &middot; {t('Lineup')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OpponentChangeSheet({ court, roster, target, onPick, onAdd, onClose }: {
  court: OppCourt;
  roster: OpponentRosterPlayer[];
  target: number | 'libero';
  onPick: (player: OpponentRosterPlayer, target: number | 'libero') => void;
  onAdd: (player: OpponentRosterPlayer) => boolean;
  onClose: () => void;
}) {
  const [pickedTarget, setTarget] = useState(target);
  const [adding, setAdding] = useState(false);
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
      <div role="dialog" aria-modal="true" aria-label={t(libero ? 'Libero swap' : 'Opponent sub')}
        data-opp-roster-change className="bg-surface text-ink border border-line rounded-t-2xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl uppercase text-secondary">{t(libero ? 'Libero swap' : 'Opponent sub')} &middot; #{shown} &middot; P{position}</h2>
          <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>
        </div>
        {adding ? <AddOpponentPlayer roster={roster} onAdd={onAdd} onBack={() => setAdding(false)} /> : (
          <>
            {candidates.length > 0
              ? <OppPlayerCards players={candidates} onPick={p => onPick(p, pickedTarget)} />
              : <p className="text-mute">{t('No eligible opponent player on the bench.')}</p>}
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setAdding(true)} className={buttonClass}>{t('Add player')}</button>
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
  );
}

function AddOpponentPlayer({ roster, onAdd, onBack }: {
  roster: OpponentRosterPlayer[];
  onAdd: (p: OpponentRosterPlayer) => boolean;
  onBack: () => void;
}) {
  const [player, setPlayer] = useState(() => newRosterPlayer(roster));
  const next = [...roster, player];
  return (
    <div className="space-y-3">
      <RosterEditor players={[player]} onChange={setPlayer} opponent validationRoster={next} />
      <div className="flex gap-2">
        <button onClick={onBack} className={buttonClass}>{t('Back')}</button>
        <button onClick={() => { if (onAdd(player)) onBack(); }} className={primaryClass}
          disabled={!validOpponentRoster(next)}>{t('Save')}</button>
      </div>
    </div>
  );
}
