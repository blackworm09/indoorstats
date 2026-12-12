import { useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { OppLineupSheet, OppPlayerCards } from './OppViews';
import { emptyOppLineup, OppCourt } from './opp';
import { opponentBank, validOpponentRoster, usableOpponentLineup } from './opponentRoster';
import { compareJerseys, MAX_MATCH_PLAYERS } from './roster';
import { buttonClass, newRosterPlayer, primaryClass, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { newId } from './storage';
import { OppLineup, OpponentRosterPlayer } from './types';

export type OpponentDraft = { roster: OpponentRosterPlayer[]; lineup: OppLineup | null; selected?: string[] };
export const emptyOpponentDraft = (): OpponentDraft => ({ roster: [], lineup: null });

// IDS-134: copy only roster attributes into the match draft, with match-local identities.
export function newMatchOpponentDraft(source: readonly OpponentRosterPlayer[] = []): OpponentDraft {
  return {
    roster: source.map(({ number, name, role }) => ({ id: newId('p'), number, name, role })),
    selected: [], lineup: null,
  };
}

export function selectedOpponentRoster({ roster, selected }: OpponentDraft) {
  return selected === undefined ? roster : roster.filter(p => selected.includes(p.id));
}

export function OpponentSetupFlow({ setNum, current, draft, opponentName, onChange, onSave, onClose, onBack }: {
  current?: boolean;
  setNum: number;
  draft: OpponentDraft;
  opponentName: string;
  onChange: (draft: OpponentDraft) => void;
  onSave: (roster: OpponentRosterPlayer[], lineup: OppLineup) => void;
  onClose: () => void;
  onBack?: () => void;
}) {
  const [lineupOpen, setLineupOpen] = useState(false);
  const [selectionFull, setSelectionFull] = useState(false);
  const dialog = useRosterDialogFocus(true, lineupOpen ? 'lineup' : 'roster');
  const roster = selectedOpponentRoster(draft);
  const { selected } = draft;
  const teamName = opponentName || t('Opponent');
  const setRoster = (next: OpponentRosterPlayer[], nextSelection = selected) => {
    setSelectionFull(false);
    const updated = { ...draft, roster: next, selected: nextSelection };
    onChange({ ...updated, lineup: draft.lineup && usableOpponentLineup(draft.lineup, selectedOpponentRoster(updated)) });
  };
  const toggle = (id: string) => {
    if (!selected) return;
    if (selected.includes(id)) setRoster(draft.roster, selected.filter(value => value !== id));
    else if (selected.length >= MAX_MATCH_PLAYERS) setSelectionFull(true);
    else setRoster(draft.roster, [...selected, id]);
  };
  const backToRoster = (lineup: OppLineup) => {
    onChange({ ...draft, lineup });
    setLineupOpen(false);
  };
  return (
    <div ref={dialog} role="dialog" aria-modal="true" tabIndex={-1}
      aria-label={`${t(lineupOpen ? 'Opponent lineup' : 'Opponent roster')} · ${teamName}`}>
      {lineupOpen ? <OppLineupSheet setNum={setNum} current={current} initial={draft.lineup ?? emptyOppLineup()}
        setupTitle={onBack ? `5/5 · ${t('Opponent lineup')} · ${teamName}` : undefined}
        roster={roster} onSave={lineup => onSave(roster, lineup)} onClose={onClose} onBackToRoster={backToRoster} />
        : <div className="fixed inset-0 z-[125] bg-background text-ink flex flex-col" data-opponent-roster>
          <header className="shrink-0 border-b border-line p-4 sm:px-8">
            <h1 id="opponent-roster-title" className="max-w-3xl mx-auto break-words font-display text-3xl font-bold uppercase text-secondary">
              {onBack && '4/5 · '}{t('Opponent roster')} · {teamName}
            </h1>
          </header>
          <div className="min-h-0 overflow-y-auto p-4 sm:px-8">
            <div className="max-w-3xl mx-auto space-y-4">
              <RosterEditor players={draft.roster} opponent onAdd={p => setRoster([...draft.roster, p], selected && [...selected, p.id])}
                selected={selected} checkboxList onToggle={selected && toggle}
                onChange={p => setRoster(draft.roster.map(old => old.id === p.id ? p : old))}
                onRemove={selected === undefined ? id => setRoster(roster.filter(p => p.id !== id)) : undefined} />
              {selectionFull && <p role="status" className="text-bad">{t('Select at most 14 players.')}</p>}
              {roster.filter(p => p.role !== 'libero').length < 6
                && <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>}
              <div className="flex flex-wrap gap-2">
                <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>
                {onBack && <button onClick={onBack} className={buttonClass}>{t('Back')}</button>}
                <button onClick={() => setLineupOpen(true)} className={`${primaryClass} max-w-full break-words`} disabled={!validOpponentRoster(roster)}>
                  {t('Next')} · {t('Lineup')} · {teamName}
                </button>
              </div>
            </div>
          </div>
        </div>}
    </div>
  );
}

export function OpponentChangeSheet({ court, roster, target, opponentName, onPick, onAdd, onClose }: {
  court: OppCourt;
  roster: OpponentRosterPlayer[];
  target: number | 'libero';
  opponentName: string;
  onPick: (player: OpponentRosterPlayer, target: number | 'libero') => void;
  onAdd: (player: OpponentRosterPlayer) => boolean;
  onClose: () => void;
}) {
  const [pickedTarget, setTarget] = useState(target);
  const [adding, setAdding] = useState(false);
  const dialog = useRosterDialogFocus();
  const addButton = useRef<HTMLButtonElement>(null);
  const returnToAdd = useRef(false);
  useLayoutEffect(() => {
    if (!adding && returnToAdd.current) {
      returnToAdd.current = false;
      addButton.current?.focus();
    }
  }, [adding]);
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
          <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>
        </div>
        <div className="p-4 sm:px-6 space-y-4">
        {adding ? <AddOpponentPlayer roster={roster} onAdd={onAdd} onBack={() => {
          returnToAdd.current = true;
          setAdding(false);
        }} /> : (
          <>
            {candidates.length > 0
              ? <OppPlayerCards players={candidates} onPick={p => onPick(p, pickedTarget)} />
              : <p className="text-mute">{t('No eligible opponent player on the bench.')}</p>}
            <div className="flex flex-wrap gap-2">
              <button ref={addButton} onClick={() => setAdding(true)} className={buttonClass}>{t('Add player')}</button>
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

function AddOpponentPlayer({ roster, onAdd, onBack }: {
  roster: OpponentRosterPlayer[];
  onAdd: (p: OpponentRosterPlayer) => boolean;
  onBack: () => void;
}) {
  const [player, setPlayer] = useState(() => newRosterPlayer(roster));
  const form = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { form.current?.querySelector<HTMLInputElement>('[data-roster-number]')?.focus(); }, []);
  const next = [...roster, player];
  return (
    <div ref={form} className="space-y-3">
      <RosterEditor players={[player]} onChange={setPlayer} opponent validationRoster={next} />
      <div className="flex gap-2">
        <button onClick={onBack} className={buttonClass}>{t('Back')}</button>
        <button onClick={() => { if (onAdd(player)) onBack(); }} className={primaryClass}
          disabled={!validOpponentRoster(next)}>{t('Save')}</button>
      </div>
    </div>
  );
}
