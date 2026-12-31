import { responsiveBackdrop, rosterPanel, confirmBackdropClass, compactDialog } from '../../shared/ui/overlayStyles';
import { ActionRow, SetupActionBar } from '../../shared/ui/SetupActionBar';
import { headerFrame, headerTitle, scrollContent, contentPadding } from '../../shared/ui/layoutStyles';
import { buttonClass, primaryClass, iconButton } from '../../shared/ui/buttonStyles';
import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MatchFields } from './MatchFields';
import { t } from '../../shared/i18n/i18n';
import { liberoChangeProblem, removalProblem } from '../../domain/roster/matchRoster';
import { activePlayers, hasPlayerReference } from '../../domain/roster/roster';
import { MatchRosterLimitNotice, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from '../../shared/ui/rosterDialogFocus';
import { useBackdropCancel } from '../../shared/ui/useBackdropCancel';
import {
  commitRosterDraft,
  createRosterDraft,
  isRosterDraftFullySaved,
  planRosterSave,
  removeUnconfirmedRosterPlayer,
} from '../../application/roster/rosterAutosave';
import type { RosterDraft } from '../../contracts/resume';
import type { GameState } from '../../contracts/match';
import type { Player } from '../../contracts/lineup';
import { playerLabel } from '../../shared/formatting/playerStats';

type Decision =
  | { kind: 'remove'; id: string; label: string }
  | { kind: 'remove-draft'; id: string; label: string }
  | { kind: 'discard' }
  | { kind: 'revert-inputs' };
const saveError =
  'Changes could not be saved on this device. Check available storage or reload if another tab changed the data.';

export function LiveMatchEditor({
  state,
  teamPlayers,
  teamName,
  onSave,
  onClose,
  getSavedState,
  isStorageCurrent,
  initialDraft,
  keepOpenUntilSaved = false,
  readOnly = false,
  compact = false,
  rosterOnly = false,
}: {
  state: GameState;
  teamPlayers: Player[];
  teamName?: string;
  onSave: (expected: GameState, next: GameState) => boolean;
  initialDraft?: RosterDraft;
  readOnly?: boolean;
  compact?: boolean; // opened from the team sheet: only what matters during play
  rosterOnly?: boolean;
  keepOpenUntilSaved?: boolean; // live match: no way out that silently drops entries
  onClose: () => void;
  getSavedState: () => GameState;
  isStorageCurrent: () => boolean;
}) {
  const [draft, setDraft] = useState(() => initialDraft ?? createRosterDraft(state, teamPlayers));
  // An older paused draft can still contain unsaved match details. Keep its
  // controls available until that editing session is safely finished.
  const [showMatchFields] = useState(() => {
    if (!rosterOnly) return true;
    if (!initialDraft) return false;
    const saved = createRosterDraft(state, teamPlayers);
    return (['opponent', 'date', 'subLimit'] as const).some((key) => initialDraft[key] !== saved[key]);
  });
  const draftRef = useRef(draft);
  const baseRef = useRef(state);
  const latestState = useRef(state);
  useLayoutEffect(() => {
    latestState.current = state;
  }, [state]);
  const approvedRemovals = useRef(new Set<string>());
  const lastFailure = useRef<RosterDraft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const decisionRef = useRef<Decision | null>(null);
  const dialog = useRosterDialogFocus();
  const confirmation = useRosterDialogFocus(decision !== null);
  const cancelDecision = () => ask(null);
  const decisionBackdrop = useBackdropCancel(cancelDecision);
  const confirmationOpener = useRef<HTMLElement | null>(null);
  const backdrop = useBackdropCancel(keepOpenUntilSaved ? undefined : requestClose);
  const statisticIds = new Set(getSavedState().events.flatMap((e) => (e.kind === 'stat' ? [e.playerId] : [])));
  const plan = planRosterSave(baseRef.current, draft, approvedRemovals.current);
  const saved =
    !saveFailed &&
    plan.kind === 'unchanged' &&
    getSavedState() === baseRef.current &&
    state === baseRef.current &&
    isStorageCurrent() &&
    isRosterDraftFullySaved(baseRef.current, draft, teamPlayers);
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
    if (!next)
      queueMicrotask(() => {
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
    const result = commitRosterDraft(
      base,
      current,
      approvedRemovals.current,
      (expected, next) => latestState.current === expected && getSavedState() === expected && onSave(expected, next),
      () => latestState.current === base && getSavedState() === base && isStorageCurrent(),
    );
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
    const byId = new Map(normalized.players.map((p) => [p.id, p]));
    update({ ...normalized, players: current.players.map((p) => byId.get(p.id) ?? p) });
    return true;
  }

  function change(values: Partial<RosterDraft>, complete: boolean) {
    if (readOnly || decisionRef.current) return;
    update({ ...draftRef.current, ...values });
    if (complete) tryCommit();
  }

  function deselect(id: string) {
    change({ selected: draftRef.current.selected.filter((value) => value !== id) }, true);
  }

  function toggle(id: string) {
    if (readOnly || decisionRef.current) return;
    const current = draftRef.current;
    const base = baseRef.current;
    if (current.selected.includes(id)) {
      if (activePlayers(base).some((p) => p.id === id)) {
        const reason = removalProblem(base, id);
        if (reason) {
          setProblem(reason);
          return;
        }
        if (hasPlayerReference(base, id)) {
          const p = base.players.find((p) => p.id === id)!;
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
    const player = draftRef.current.players.find((p) => p.id === id)!;
    ask({ kind: 'remove-draft', id, label: playerLabel(player) });
  }

  function editPlayer(player: Player) {
    const current = draftRef.current;
    const previous = current.players.find((p) => p.id === player.id);
    if (!previous || !current.selected.includes(player.id)) return;
    const rendered = draft.players.find((p) => p.id === player.id);
    if (!rendered) return;
    const registered = baseRef.current.players.find((p) => p.id === player.id);
    const reason = registered && liberoChangeProblem(baseRef.current, registered, player);
    if (reason) {
      setProblem(reason);
      return;
    }
    // Apply only the field(s) changed by this event, not a stale rendered row.
    const edited = {
      ...previous,
      ...(player.name !== rendered.name ? { name: player.name } : {}),
      ...(player.number !== rendered.number ? { number: player.number } : {}),
      ...(player.role !== rendered.role ? { role: player.role } : {}),
    };
    change({ players: current.players.map((p) => (p.id === player.id ? edited : p)) }, previous.role !== edited.role);
  }

  function requestClose() {
    if (decisionRef.current) return;
    if (readOnly) {
      onClose();
      return;
    }
    // A row added by mistake and left empty never blocks Done.
    let cleaned = draftRef.current;
    for (const p of cleaned.players) {
      if (!p.number.trim() && !p.name.trim())
        cleaned = removeUnconfirmedRosterPlayer(baseRef.current, cleaned, teamPlayers, p.id) ?? cleaned;
    }
    if (cleaned !== draftRef.current) update(cleaned);
    if (tryCommit()) {
      // A loaded draft must not disappear merely because its save
      // plan ignores remaining raw input.
      if (keepOpenUntilSaved && !isRosterDraftFullySaved(baseRef.current, draftRef.current, teamPlayers)) {
        // B08: a successful save plan can leave raw, unapplied input.
        // Offer an explicit, cancellable way out; never silently lose it.
        ask({ kind: 'revert-inputs' });
        return;
      }
      onClose();
    } else if (!keepOpenUntilSaved) ask({ kind: 'discard' });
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
    <div role="presentation" className={responsiveBackdrop} {...backdrop}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal={!decision}
        aria-labelledby="live-roster-title"
        tabIndex={-1}
        inert={!!decision}
        className={rosterPanel}
      >
        <header className={headerFrame}>
          <h2 id="live-roster-title" className={`${headerTitle} uppercase`}>
            {t(compact ? 'Match roster' : 'Own match roster')} ·{' '}
            <span className="text-primary">{state.teamName || teamName || t('Team')}</span>
          </h2>
          {!keepOpenUntilSaved && (
            <button type="button" className={iconButton} aria-label={t('Close roster')} onClick={requestClose}>
              <X aria-hidden="true" className="size-5" />
            </button>
          )}
        </header>
        {readOnly && (
          <p role="status" className="shrink-0 px-4 pt-3 text-sm text-mute">
            {t('A paused draft is saved. Use Home and Resume to continue editing.')}
          </p>
        )}
        {/* Safari does not scroll a fieldset: the wrapper does, so the footer never covers players */}
        <div
          role="presentation"
          className={scrollContent}
          onBlur={(e) => {
            if (isRosterTextInput(e.target) && !e.target.closest('dialog')) tryCommit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && isRosterTextInput(e.target)) {
              e.preventDefault();
              e.target.blur();
            }
          }}
        >
          <fieldset disabled={readOnly} className={`${contentPadding} min-w-0 border-0 space-y-4`}>
            <RosterMatchFields
              visible={showMatchFields}
              draft={draft}
              onChange={change}
              onAdjustSubLimit={(delta) => change({ subLimit: Math.max(0, draftRef.current.subLimit + delta) }, true)}
            />
            <RosterEditor
              players={draft.players}
              selected={draft.selected}
              onToggle={toggle}
              onAdd={addPlayer}
              onRemove={requestRemoveDraft}
              canRemove={canRemoveDraft}
              removeLabel="Remove unconfirmed player"
              checkboxList
              statisticIds={statisticIds}
              compact={compact}
              addBelowList={rosterOnly}
              onChange={editPlayer}
            />
          </fieldset>
        </div>
        <SetupActionBar
          notice={
            <div className="min-w-0 flex-1 space-y-1">
              <MatchRosterLimitNotice count={draft.selected.length} own />
              {/* Beside Done, so a message never moves the button away from the finger */}
              {compact ? (
                <p role="alert" className="min-w-0 flex-1 text-sm text-bad">
                  {visibleProblem && t(visibleProblem)}
                </p>
              ) : (
                <p role="status" className={saved ? 'text-good text-sm' : 'text-mute text-sm'}>
                  {t(saved ? 'Roster saved' : 'Roster not saved')}
                </p>
              )}
              {!compact && visibleProblem && (
                <p role="alert" className="text-bad text-sm">
                  {t(visibleProblem)}
                </p>
              )}
            </div>
          }
        >
          {lastFailure.current === draft && (
            <button className={buttonClass + ' shrink-0'} onClick={() => tryCommit(true)}>
              {t('Retry')}
            </button>
          )}
          {keepOpenUntilSaved && (
            <button className={buttonClass + ' shrink-0'} onClick={requestClose}>
              {t('Done')}
            </button>
          )}
        </SetupActionBar>
      </div>
      {decision && (
        <div {...decisionBackdrop} className={confirmBackdropClass}>
          <div
            ref={confirmation}
            role="dialog"
            aria-modal="true"
            aria-labelledby="roster-confirmation-title"
            tabIndex={-1}
            data-roster-decision={decision.kind}
            className={`${compactDialog} space-y-4`}
          >
            <p id="roster-confirmation-title">
              {decision.kind === 'discard'
                ? t('Discard unsaved roster changes?')
                : decision.kind === 'revert-inputs'
                  ? t('Finish without unapplied roster input? Saved players and match history are unchanged.')
                  : decision.kind === 'remove-draft'
                    ? t('Remove unconfirmed player {player} from this draft only?', { player: decision.label })
                    : t('Apply roster changes? The match history for {players} is preserved.', {
                        players: decision.label,
                      })}
            </p>
            <ActionRow
              secondary={
                <button type="button" className={buttonClass} onClick={cancelDecision}>
                  {t(['discard', 'revert-inputs'].includes(decision.kind) ? 'Keep editing' : 'Cancel')}
                </button>
              }
            >
              <button type="button" className={primaryClass} onClick={acceptDecision}>
                {t(
                  decision.kind === 'discard'
                    ? 'Discard unsaved changes'
                    : decision.kind === 'revert-inputs'
                      ? 'Finish without unapplied input'
                      : decision.kind === 'remove-draft'
                        ? 'Remove unconfirmed player'
                        : 'Apply',
                )}
              </button>
            </ActionRow>
          </div>
        </div>
      )}
    </div>
  );
}

function RosterMatchFields({
  visible,
  draft,
  onChange,
  onAdjustSubLimit,
}: {
  visible: boolean;
  draft: RosterDraft;
  onChange: (values: Partial<RosterDraft>, complete: boolean) => void;
  onAdjustSubLimit: (delta: number) => void;
}) {
  if (!visible) return null;
  return (
    <>
      <div className="flex items-center gap-2">
        <span>{t('Subs per set')}</span>
        <button onClick={() => onAdjustSubLimit(-1)} className={iconButton} aria-label="−">
          −
        </button>
        <output>{draft.subLimit}</output>
        <button onClick={() => onAdjustSubLimit(1)} className={iconButton} aria-label="+">
          +
        </button>
      </div>
      <MatchFields
        opponent={draft.opponent}
        date={draft.date}
        setOpponent={(opponent) => onChange({ opponent }, false)}
        setDate={(date, complete) => onChange({ date }, complete)}
      />
    </>
  );
}

function isRosterTextInput(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type !== 'checkbox';
}
