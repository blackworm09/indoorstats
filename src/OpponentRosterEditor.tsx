import { useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { FullscreenButton } from './FullscreenButton';
import { MatchHomeButton, SetupActionBar, SetupCancelButton, SetupLink } from './SetupActionBar';
import { OppLineupSheet, OppPlayerCards } from './OppViews';
import { emptyOppLineup, OppCourt } from './opp';
import { opponentBank, reconcileOpponentDraft, updateOpponentEditor, validOpponentRoster } from './opponentRoster';
import { compareJerseys } from './roster';
import { buttonClass, newRosterPlayer, MatchRosterLimitNotice, primaryClass, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { newId } from './storage';
import { OppLineup, OpponentRosterPlayer } from './types';
import type { OppLineupDraft, OpponentSetupResume } from './resumeContext';

export type OpponentDraft = { roster: OpponentRosterPlayer[]; lineup: OppLineup | null; selected?: string[] };
export const emptyOpponentDraft = (): OpponentDraft => ({ roster: [], lineup: null });

// IDS-134 R4: start setup with every copied player selected, using match-local identities.
export function newMatchOpponentDraft(source: readonly OpponentRosterPlayer[] = []): OpponentDraft {
  const prefix = source.length ? newId('opp') : '';
  const roster = source.map(({ number, name, role }, index) => ({ id: `${prefix}-${index}`, number, name, role }));
  return { roster, selected: roster.map(player => player.id), lineup: null };
}

export function selectedOpponentRoster({ roster, selected }: OpponentDraft) {
  return selected === undefined ? roster : roster.filter(p => selected.includes(p.id));
}

export function OpponentSetupFlow({ setNum, current, draft, opponentName, onChange, onSave, onClose, initial, onPause }: {
  current?: boolean;
  initial?: OpponentSetupResume;
  onPause?: (draft: OpponentSetupResume) => void;
  setNum: number;
  draft: OpponentDraft;
  opponentName: string;
  onChange: (draft: OpponentDraft) => void;
  onSave: (roster: OpponentRosterPlayer[], lineup: OppLineup) => void;
  onClose: () => void;
}) {
  const [lineupOpen, setLineupOpen] = useState(initial?.step ? initial.step === 'lineup' : !!initial?.lineup);
  const [editor, setEditor] = useState<OppLineupDraft>(initial?.lineup);
  const dialog = useRosterDialogFocus(true, lineupOpen ? 'lineup' : 'roster');
  const roster = selectedOpponentRoster(draft);
  const teamName = opponentName || t('Opponent');
  const backToRoster = (snapshot: OppLineupDraft) => {
    onChange({ ...draft, lineup: snapshot.lineup });
    setEditor(snapshot);
    setLineupOpen(false);
  };
  return (
    <div ref={dialog} role="dialog" aria-modal="true" tabIndex={-1}
      aria-label={`${t(lineupOpen ? 'Opponent lineup' : 'Opponent match roster')} · ${teamName}`}>
      {lineupOpen ? <OppLineupSheet setNum={setNum} current={current} initial={draft.lineup ?? emptyOppLineup()}
        roster={roster} onSave={lineup => onSave(roster, lineup)} onClose={onClose} onBackToRoster={backToRoster}
        editor={editor}
        onPause={onPause && (snapshot => onPause({
          kind: 'opponent-setup', step: 'lineup', roster: { ...draft, lineup: snapshot.lineup }, lineup: snapshot,
        }))} />
        : <OpponentMatchRoster draft={draft} opponentName={teamName} onClose={onClose}
            onChange={next => {
              onChange(next);
              setEditor(previous => previous && next.lineup
                ? updateOpponentEditor(previous, next.lineup, roster, selectedOpponentRoster(next)) : undefined);
            }}
            onHome={onPause && (() => onPause({ kind: 'opponent-setup', step: 'roster', roster: draft, lineup: editor }))}
            onNext={() => setLineupOpen(true)} />}
    </div>
  );
}

export function OpponentMatchRoster({ draft, opponentName, onChange, onClose, onHome, onNext, setup }: {
  draft: OpponentDraft;
  opponentName: string;
  onChange: (draft: OpponentDraft) => void;
  onClose: () => void;
  onHome?: () => void;
  onNext: () => void;
  setup?: { onBack: () => void };
}) {
  const roster = selectedOpponentRoster(draft);
  const { selected } = draft;
  const setRoster = (next: OpponentRosterPlayer[], nextSelection = selected) => {
    const updated = { ...draft, roster: next, selected: nextSelection };
    const after = selectedOpponentRoster(updated);
    const lineup = draft.lineup && reconcileOpponentDraft(draft.lineup, roster, after);
    onChange({ ...updated, lineup });
  };
  const toggle = (id: string) => {
    if (!selected) return;
    setRoster(draft.roster, selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]);
  };
  return (
    <div className="fixed inset-0 z-[125] bg-background text-ink flex flex-col" data-opponent-roster>
      <header className="shrink-0 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2 sm:px-8">
        <h1 id="opponent-roster-title" className="min-w-0 line-clamp-2 break-words font-display text-3xl font-bold uppercase text-secondary">
          {setup && '3/5 · '}{t('Opponent match roster')} · {opponentName}
        </h1>
        {(setup || onHome) && <div className="flex items-center gap-2">
          <FullscreenButton />
          {onHome ? <MatchHomeButton onHome={onHome} /> : <SetupCancelButton onClose={onClose} />}
        </div>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-8">
        <div className="max-w-3xl mx-auto space-y-4">
          <RosterEditor players={draft.roster} opponent addBelowList={!!setup}
            onAdd={p => setRoster([...draft.roster, p], selected && [...selected, p.id])}
            selected={selected} checkboxList toggleOnRowTap={!!setup} onToggle={selected && toggle}
            onChange={p => setRoster(draft.roster.map(old => old.id === p.id ? p : old))}
            onRemove={selected === undefined ? id => setRoster(roster.filter(p => p.id !== id)) : undefined} />
          {roster.filter(p => p.role !== 'libero').length < 6
            && <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>}
        </div>
      </div>
      <SetupActionBar notice={<MatchRosterLimitNotice count={roster.length} />}
        navigation={setup && { back: <SetupLink target="Own match roster" direction="back" onClick={setup.onBack} className={buttonClass} /> }}>
        {setup ? <SetupLink target="Own starting lineup" direction="forward" onClick={onNext}
          className={primaryClass} disabled={!validOpponentRoster(roster)} /> : <>
          {!onHome && <button onClick={onClose} className={buttonClass}>{t('Cancel')}</button>}
          <button onClick={onNext} className={`${primaryClass} max-w-full break-words`} disabled={!validOpponentRoster(roster)}>
            {t('Next')} · {t('Lineup')} · {opponentName}
          </button>
        </>}
      </SetupActionBar>
    </div>
  );
}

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
