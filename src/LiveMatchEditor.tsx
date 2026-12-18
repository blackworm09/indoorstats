import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MatchFields } from './MatchFields';
import { MatchHomeButton } from './SetupActionBar';
import { t } from './i18n';
import { removalProblem } from './matchRoster';
import { activePlayers, hasPlayerReference } from './roster';
import { buttonClass, MatchRosterLimitNotice, primaryClass, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import {
  commitRosterDraft,
  createRosterDraft,
  isRosterDraftFullySaved,
  planRosterSave,
  removeUnconfirmedRosterPlayer,
} from './rosterAutosave';
import type { RosterDraft, GameState, Player, SetLineup } from './types';
import { playerLabel } from './utils';
import type { CourtState } from './court';
import { legalSubsIn, subsUsed } from './substitutions';
import { toggleLiberoReplaceByRow } from './liberoSelection';

type Decision = { kind: 'remove'; id: string; label: string }
  | { kind: 'remove-draft'; id: string; label: string }
  | { kind: 'discard' } | { kind: 'revert-inputs' };
const saveError = 'Changes could not be saved on this device. Check available storage or reload if another tab changed the data.';

export function LiveMatchEditor({ state, teamPlayers, teamName, onSave, onClose, getSavedState, isStorageCurrent, initialDraft, onPause, readOnly = false,
  court, setNum, onSub, onSaveLineup }: {
  state: GameState;
  teamPlayers: Player[];
  teamName?: string;
  onSave: (expected: GameState, next: GameState) => boolean;
  initialDraft?: RosterDraft;
  readOnly?: boolean;
  onPause?: (draft?: RosterDraft) => void;
  court?: CourtState;
  setNum?: number;
  onSub?: (inId: string, outId: string) => void;
  onSaveLineup?: (lineup: SetLineup) => void;
  onClose: () => void;
  getSavedState: () => GameState;
  isStorageCurrent: () => boolean;
}) {
  const [draft, setDraft] = useState(() => initialDraft ?? createRosterDraft(state, teamPlayers));
  const draftRef = useRef(draft);
  const baseRef = useRef(state);
  const latestState = useRef(state);
  useLayoutEffect(() => { latestState.current = state; }, [state]);
  const approvedRemovals = useRef(new Set<string>());
  const lastFailure = useRef<RosterDraft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [liberoMode, setLiberoMode] = useState<'one' | 'two'>(
    state.lineups?.[setNum ?? 0]?.libero2Id ? 'two' : 'one',
  );
  const decisionRef = useRef<Decision | null>(null);
  const dialog = useRosterDialogFocus();
  const confirmation = useRosterDialogFocus(decision !== null);
  const cancelDecision = () => ask(null);
  const decisionBackdrop = useBackdropCancel(cancelDecision);
  const confirmationOpener = useRef<HTMLElement | null>(null);
  const backdrop = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const locked = new Set(state.players.filter(p => hasPlayerReference(state, p.id)).map(p => p.id));
  const statisticIds = new Set(getSavedState().events.flatMap(e => e.kind === 'stat' ? [e.playerId] : []));
  const plan = planRosterSave(baseRef.current, draft, approvedRemovals.current);
  const liveSet = setNum ?? 0;
  const liveLineup = state.lineups?.[liveSet];
  const courtIds = new Set((court?.display ?? []).filter((id): id is string => !!id));
  const saved = !saveFailed && plan.kind === 'unchanged' && getSavedState() === baseRef.current
    && state === baseRef.current && isStorageCurrent()
    && isRosterDraftFullySaved(baseRef.current, draft, teamPlayers);
  const visibleProblem = problem ?? (saveFailed ? saveError : null);

  function update(next: RosterDraft) {
    draftRef.current = next;
    setDraft(next);
    lastFailure.current = null;
    setProblem(null);
  }

  function ask(next: Decision | null) {
    if (next && document.activeElement instanceof HTMLElement) confirmationOpener.current = document.activeElement;
    decisionRef.current = next;
    setDecision(next);
    if (!next) queueMicrotask(() => {
      const opener = confirmationOpener.current;
      if (opener?.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
    });
  }

  // IDS-125: refs serialize synchronous input/blur/click transactions even before
  // React renders the next draft. Failure leaves both the previous state and draft intact.
  function tryCommit(retry = false): boolean {
    if (readOnly || decisionRef.current) return false;
    const current = draftRef.current;
    const base = baseRef.current;
    if (!retry && lastFailure.current === current) return false;
    const result = commitRosterDraft(base, current, approvedRemovals.current, (expected, next) =>
      latestState.current === expected && getSavedState() === expected && onSave(expected, next),
      () => latestState.current === base && getSavedState() === base && isStorageCurrent());
    if (result.kind === 'unchanged') {
      lastFailure.current = null;
      approvedRemovals.current.clear();
      setSaveFailed(false);
      setProblem(null);
      return true;
    }
    if (result.kind === 'invalid') {
      setProblem(result.reason);
      return false;
    }
    if (result.kind === 'failed') {
      lastFailure.current = current;
      setSaveFailed(true);
      setProblem(saveError);
      return false;
    }
    setSaveFailed(false);
    baseRef.current = result.state;
    latestState.current = result.state;
    approvedRemovals.current.clear();
    // Keep the entire visible pool and its ordering; normalize saved attributes.
    const normalized = createRosterDraft(result.state, current.players);
    const byId = new Map(normalized.players.map(p => [p.id, p]));
    update({ ...normalized, players: current.players.map(p => byId.get(p.id) ?? p) });
    return true;
  }

  function change(values: Partial<RosterDraft>, complete: boolean) {
    if (readOnly || decisionRef.current) return;
    update({ ...draftRef.current, ...values });
    if (complete) tryCommit();
  }

  function deselect(id: string) {
    change({ selected: draftRef.current.selected.filter(value => value !== id) }, true);
  }

  function toggle(id: string) {
    if (readOnly || decisionRef.current) return;
    const current = draftRef.current;
    const base = baseRef.current;
    if (current.selected.includes(id)) {
      if (activePlayers(base).some(p => p.id === id)) {
        const reason = removalProblem(base, id);
        if (reason) { setProblem(reason); return; }
        if (hasPlayerReference(base, id)) {
          const p = base.players.find(p => p.id === id)!;
          ask({ kind: 'remove', id, label: playerLabel(p) });
          return;
        }
      }
      deselect(id);
    } else {
      approvedRemovals.current.delete(id);
      change({ selected: [...current.selected, id] }, true);
    }
  }

  function addPlayer(p: Player) {
    if (decisionRef.current) return;
    const current = draftRef.current;
    change({ players: [...current.players, p], selected: [...current.selected, p.id] }, false);
  }

  function canRemoveDraft(id: string) {
    return !readOnly && !!removeUnconfirmedRosterPlayer(baseRef.current, draftRef.current, teamPlayers, id);
  }

  function requestRemoveDraft(id: string) {
    if (decisionRef.current || !canRemoveDraft(id)) return;
    const player = draftRef.current.players.find(p => p.id === id)!;
    ask({ kind: 'remove-draft', id, label: playerLabel(player) });
  }

  function editPlayer(player: Player) {
    const current = draftRef.current;
    const previous = current.players.find(p => p.id === player.id);
    if (!previous || !current.selected.includes(player.id)) return;
    const rendered = draft.players.find(p => p.id === player.id);
    if (!rendered) return;
    // Apply only the field(s) changed by this event, not a stale rendered row.
    const edited = { ...previous,
      ...(player.name !== rendered.name ? { name: player.name } : {}),
      ...(player.number !== rendered.number ? { number: player.number } : {}),
      ...(player.role !== rendered.role ? { role: player.role } : {}),
    };
    change({ players: current.players.map(p => p.id === player.id ? edited : p) }, previous.role !== edited.role);
  }

  // IDS-146 B06.1: keep real drafts, not an already saved dialog.
  // Never force another roster commit just to navigate Home.
  function pauseRoster() {
    if (!onPause || decisionRef.current) return;
    if (readOnly) {
      onPause();
      return;
    }

    const current = draftRef.current;
    const base = baseRef.current;

    const clean = !saveFailed
      && lastFailure.current === null
      && latestState.current === base
      && getSavedState() === base
      && isStorageCurrent()
      && isRosterDraftFullySaved(base, current, teamPlayers);

    onPause(clean ? undefined : current);
  }

  function requestClose() {
    if (decisionRef.current) return;
    if (readOnly) {
      onClose();
      return;
    }
    if (tryCommit()) {
      // A loaded draft must not disappear merely because its save
      // plan ignores remaining raw input.
      if (onPause && !isRosterDraftFullySaved(
        baseRef.current, draftRef.current, teamPlayers,
      )) {
        // B08: a successful save plan can leave raw, unapplied input.
        // Offer an explicit, cancellable way out; never silently lose it.
        ask({ kind: 'revert-inputs' });
        return;
      }
      onClose();
    } else if (!onPause) ask({ kind: 'discard' });
  }

  function acceptDecision() {
    const pending = decisionRef.current;
    ask(null);
    if (pending?.kind === 'discard') onClose();
    if (pending?.kind === 'revert-inputs' || pending?.kind === 'remove-draft') {
      const base = baseRef.current;
      if (readOnly || latestState.current !== base || getSavedState() !== base || !isStorageCurrent()) {
        setProblem(saveError);
        return;
      }
      if (pending.kind === 'remove-draft') {
        const next = removeUnconfirmedRosterPlayer(base, draftRef.current, teamPlayers, pending.id);
        if (next) update(next);
        else setProblem('The roster change could not be applied safely.');
      } else if (planRosterSave(base, draftRef.current).kind === 'unchanged') {
        // Only unapplied input is abandoned. App consumes the owned stored
        // draft on successful close; on failure the original input stays here.
        onClose();
      } else setProblem('Roster not saved');
      return;
    }
    if (pending?.kind === 'remove') {
      approvedRemovals.current.add(pending.id);
      deselect(pending.id);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 flex items-end sm:items-center justify-center"
      onPointerDown={e => { backdrop.current = e.target === e.currentTarget ? { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false } : null; }}
      onPointerMove={e => { const p = backdrop.current; if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) p.moved = true; }}
      onPointerCancel={() => { backdrop.current = null; }}
      onClick={e => { const p = backdrop.current; backdrop.current = null; if (!onPause && e.target === e.currentTarget && p && !p.moved) requestClose(); }}>
      <div ref={dialog} role="dialog" aria-modal={!decision} aria-labelledby="live-roster-title" tabIndex={-1} inert={!!decision}
        className="bg-surface text-ink border border-line rounded-t-2xl sm:rounded-2xl max-h-[96dvh] w-full max-w-5xl flex flex-col overflow-hidden"
        onBlur={e => { if (e.target instanceof HTMLInputElement && e.target.type !== 'checkbox' && !e.target.closest('dialog')) tryCommit(); }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') { e.preventDefault(); e.target.blur(); } }}>
        <header className="flex shrink-0 items-center justify-between gap-3 p-4 border-b border-line">
          <h2 id="live-roster-title" className="min-w-0 break-words font-display text-3xl font-bold uppercase">
            {t('Own match roster')} · <span className="text-primary">{state.teamName || teamName || t('Team')}</span>
          </h2>
          {onPause ? <MatchHomeButton onHome={pauseRoster} />
            : <button type="button" className={`${buttonClass} shrink-0 !px-3`} aria-label={t('Close roster')} onClick={requestClose}><X aria-hidden="true" className="size-6" /></button>}
        </header>
        {readOnly && <p role="status" className="shrink-0 px-4 pt-3 text-sm text-mute">
          {t('A paused draft is saved. Use Home and Resume to continue editing.')}
        </p>}
        <fieldset disabled={readOnly} className="min-h-0 min-w-0 border-0 overflow-y-auto p-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-4">
              <MatchFields opponent={draft.opponent} date={draft.date}
                setOpponent={opponent => change({ opponent }, false)} setDate={(date, complete) => change({ date }, complete)} />
              <div className="flex items-center gap-2">
                <span>{t('Subs per set')}</span>
                <button onClick={() => change({ subLimit: Math.max(0, draftRef.current.subLimit - 1) }, true)} className={buttonClass} aria-label="−">−</button>
                <output>{draft.subLimit}</output>
                <button onClick={() => change({ subLimit: draftRef.current.subLimit + 1 }, true)} className={buttonClass} aria-label="+">+</button>
              </div>
              <RosterEditor players={draft.players} selected={draft.selected} locked={locked} onToggle={toggle} onAdd={addPlayer}
                onRemove={requestRemoveDraft} canRemove={canRemoveDraft} removeLabel="Remove unconfirmed player"
                checkboxList statisticIds={statisticIds} allowReferencedNumberEdit onChange={editPlayer}
                onCourtIds={courtIds} />
            </div>
            {court && liveLineup && onSub && onSaveLineup && (
              <aside className="space-y-4 border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Sub')} · {subsUsed(state.events, liveSet)}/{draft.subLimit}</span>
                  {selectedOutId && <button className={buttonClass} onClick={() => setSelectedOutId(null)}>{t('Cancel')}</button>}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {court.display.map((id, index) => {
                    const player = draft.players.find(p => p.id === id);
                    if (!player) return <div key={index} className="h-14 rounded-lg border border-dashed border-line" />;
                    return (
                      <button key={player.id} onClick={() => setSelectedOutId(selectedOutId === player.id ? null : player.id)}
                        className={`h-14 rounded-lg px-2 text-left ${selectedOutId === player.id ? 'border-2 border-primary' : 'border border-line'}`}>
                        <span className="block font-display text-lg font-bold leading-none">#{player.number || '?'}</span>
                        <span className="block truncate text-xs text-mute">{player.name || playerLabel(player)}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedOutId && (() => {
                  const out = draft.players.find(p => p.id === selectedOutId);
                  const candidates = out ? (out.role === 'libero'
                    ? draft.players.filter(p => p.role === 'libero' && p.id !== out.id)
                    : draft.players.filter(p => legalSubsIn(state, liveSet, out.id, court.positions).includes(p.id)))
                    : [];
                  return (
                    <div className="space-y-2">
                      <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('In')}</span>
                      {candidates.length === 0
                        ? <p className="text-sm text-mute">{t('No eligible player.')}</p>
                        : candidates.map(player => (
                          <button key={player.id} onClick={() => { onSub(player.id, selectedOutId); setSelectedOutId(null); }}
                            className="flex h-12 w-full items-center justify-between rounded-lg border border-line px-3">
                            <span className="font-display font-bold">#{player.number || '?'}</span>
                            <span className="truncate text-sm">{player.name || playerLabel(player)}</span>
                          </button>
                        ))}
                    </div>
                  );
                })()}
                <div className="space-y-2 border-t border-line pt-4">
                  <div className="flex gap-2">
                    <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Libero')}</span>
                    <button className={buttonClass} onClick={() => setLiberoMode('one')}>{t('One libero')}</button>
                    <button className={buttonClass} onClick={() => setLiberoMode('two')}>{t('Two liberos')}</button>
                  </div>
                  {draft.players.filter(p => p.role === 'libero').map(player => (
                    <button key={player.id}
                      onClick={() => {
                        if (liberoMode === 'one') {
                          onSaveLineup({ ...liveLineup, liberoId: player.id, libero2Id: null });
                        } else if (!liveLineup.liberoId) {
                          onSaveLineup({ ...liveLineup, liberoId: player.id });
                        } else if (liveLineup.liberoId !== player.id && liveLineup.libero2Id !== player.id) {
                          onSaveLineup({ ...liveLineup, libero2Id: player.id });
                        } else {
                          onSaveLineup({ ...liveLineup, liberoId: liveLineup.liberoId === player.id ? (liveLineup.libero2Id ?? null) : liveLineup.liberoId,
                            libero2Id: liveLineup.liberoId === player.id ? null : liveLineup.libero2Id });
                        }
                      }}
                      className={`h-11 w-full rounded-lg border px-3 text-left ${liveLineup.liberoId === player.id || liveLineup.libero2Id === player.id ? 'border-secondary text-secondary' : 'border-line'}`}>
                      #{player.number || '?'} · {player.name || playerLabel(player)}
                    </button>
                  ))}
                  {liveLineup.liberoId && (
                    <div className="space-y-2">
                      <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Replaces')}</span>
                      <div className="flex flex-wrap gap-2">
                        {liveLineup.positions.map((id, slot) => {
                          if (!id) return null;
                          const player = draft.players.find(p => p.id === id);
                          if (!player) return null;
                          return (
                            <button key={id}
                              onClick={() => onSaveLineup({ ...liveLineup, liberoReplaces: toggleLiberoReplaceByRow(liveLineup.liberoReplaces, liveLineup.positions, id) })}
                              className={`h-10 px-3 rounded-lg font-display text-sm font-bold ${liveLineup.liberoReplaces.includes(id) ? 'border-[1.5px] border-secondary text-secondary' : 'border border-line text-mute'}`}>
                              #{player.number || '?'} · P{slot + 1}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            )}
          </div>
        </fieldset>
        <footer className="shrink-0 p-3 border-t border-line space-y-1">
          <MatchRosterLimitNotice count={draft.selected.length} own />
          <div className="flex items-center justify-between gap-2">
            <p role="status" className={saved ? 'text-good text-sm' : 'text-mute text-sm'}>{t(saved ? 'Roster saved' : 'Roster not saved')}</p>
            {lastFailure.current === draft && <button className={buttonClass} onClick={() => tryCommit(true)}>{t('Retry')}</button>}
            {onPause && <button className={buttonClass} onClick={requestClose}>{t('Done')}</button>}
          </div>
          {visibleProblem && <p role="alert" className="text-bad text-sm">{t(visibleProblem)}</p>}
        </footer>
      </div>
      {decision && <div {...decisionBackdrop} className="fixed inset-0 z-[110] bg-black/80 grid place-items-center p-5">
        <div ref={confirmation} role="dialog" aria-modal="true" aria-labelledby="roster-confirmation-title" tabIndex={-1}
          data-roster-decision={decision.kind} className="bg-surface border border-line rounded-xl p-5 space-y-4 w-full max-w-sm">
          <p id="roster-confirmation-title">{decision.kind === 'discard' ? t('Discard unsaved roster changes?')
            : decision.kind === 'revert-inputs' ? t('Finish without unapplied roster input? Saved players and match history are unchanged.')
            : decision.kind === 'remove-draft' ? t('Remove unconfirmed player {player} from this draft only?', { player: decision.label })
            : t('Apply roster changes? The match history for {players} is preserved.', { players: decision.label })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass} onClick={cancelDecision}>{t(decision.kind === 'discard' || decision.kind === 'revert-inputs' ? 'Keep editing' : 'Cancel')}</button>
            <button type="button" className={primaryClass} onClick={acceptDecision}>{t(decision.kind === 'discard' ? 'Discard unsaved changes'
              : decision.kind === 'revert-inputs' ? 'Finish without unapplied input'
              : decision.kind === 'remove-draft' ? 'Remove unconfirmed player' : 'Apply')}</button>
          </div>
        </div>
      </div>}
    </div>
  );
}
