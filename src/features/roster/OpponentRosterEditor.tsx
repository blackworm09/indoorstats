import { fullscreenOverlay } from '../../shared/ui/overlayStyles';
import { headerFrame, headerTitle } from '../../shared/ui/layoutStyles';
import { buttonClass, primaryClass } from '../../shared/ui/buttonStyles';
import { useState } from 'react';
import { t } from '../../shared/i18n/i18n';
import { FullscreenButton } from '../../shared/ui/FullscreenButton';
import { MatchHomeButton, SetupActionBar, SetupCancelButton, SetupLink } from '../../shared/ui/SetupActionBar';
import { OppLineupSheet } from '../lineup/OppViews';
import { emptyOppLineup } from '../../domain/lineup/opponentCourt';
import { reconcileOpponentDraft, updateOpponentEditor, validOpponentRoster } from '../../domain/roster/opponentRoster';
import { MatchRosterLimitNotice, RosterEditor } from './RosterEditor';
import { useRosterDialogFocus } from '../../shared/ui/rosterDialogFocus';
import { selectedOpponentRoster } from '../../application/setup/opponentDraft';
import { OppLineup, OpponentRosterPlayer } from '../../contracts/lineup';
import { type OpponentDraft, type OppLineupDraft, type OpponentSetupResume } from '../../contracts/resume';

export {
  emptyOpponentDraft,
  newMatchOpponentDraft,
  selectedOpponentRoster,
} from '../../application/setup/opponentDraft';

export function OpponentSetupFlow({
  setNum,
  current,
  draft,
  opponentName,
  onChange,
  onSave,
  onClose,
  initial,
  onPause,
}: {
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
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-label={`${t(lineupOpen ? 'Opponent lineup' : 'Opponent match roster')} · ${teamName}`}
    >
      {lineupOpen ? (
        <OppLineupSheet
          setNum={setNum}
          current={current}
          initial={draft.lineup ?? emptyOppLineup()}
          roster={roster}
          onSave={(lineup) => onSave(roster, lineup)}
          onClose={onClose}
          onBackToRoster={backToRoster}
          editor={editor}
          onPause={
            onPause &&
            ((snapshot) =>
              onPause({
                kind: 'opponent-setup',
                step: 'lineup',
                roster: { ...draft, lineup: snapshot.lineup },
                lineup: snapshot,
              }))
          }
        />
      ) : (
        <OpponentMatchRoster
          draft={draft}
          opponentName={teamName}
          onClose={onClose}
          onChange={(next) => {
            onChange(next);
            setEditor((previous) =>
              previous && next.lineup
                ? updateOpponentEditor(previous, next.lineup, roster, selectedOpponentRoster(next))
                : undefined,
            );
          }}
          onHome={onPause && (() => onPause({ kind: 'opponent-setup', step: 'roster', roster: draft, lineup: editor }))}
          onNext={() => setLineupOpen(true)}
        />
      )}
    </div>
  );
}

export function OpponentMatchRoster({
  draft,
  opponentName,
  onChange,
  onClose,
  onHome,
  onNext,
  setup,
}: {
  draft: OpponentDraft;
  opponentName: string;
  onChange: (draft: OpponentDraft) => void;
  onClose: () => void;
  onHome?: () => void;
  onNext: () => void;
  setup?: { onBack: () => void; ownTeamName: string };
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
    setRoster(draft.roster, selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
  };
  return (
    <div className={`${fullscreenOverlay} text-ink`} data-opponent-roster>
      <header className={headerFrame}>
        {onHome && <MatchHomeButton onHome={onHome} />}
        <h1 id="opponent-roster-title" className={`${headerTitle} flex-1 line-clamp-2 uppercase text-secondary`}>
          {setup && '3/5 · '}
          {t('Opponent match roster')} · {opponentName}
        </h1>
        {(setup || onHome) && <FullscreenButton />}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-8">
        <div className="max-w-3xl mx-auto space-y-4">
          <RosterEditor
            players={draft.roster}
            opponent
            addBelowList={!!setup}
            onAdd={(p) => setRoster([...draft.roster, p], selected && [...selected, p.id])}
            selected={selected}
            checkboxList
            toggleOnRowTap={!!setup}
            onToggle={selected && toggle}
            onChange={(p) => setRoster(draft.roster.map((old) => (old.id === p.id ? p : old)))}
            onRemove={selected === undefined ? (id) => setRoster(roster.filter((p) => p.id !== id)) : undefined}
          />
          {roster.filter((p) => p.role !== 'libero').length < 6 && (
            <p className="text-mute">{t('Select at least six non-libero players for the lineup.')}</p>
          )}
        </div>
      </div>
      <SetupActionBar
        notice={<MatchRosterLimitNotice count={roster.length} />}
        secondary={
          <>
            {!onHome &&
              (setup ? (
                <SetupCancelButton onClose={onClose} />
              ) : (
                <button onClick={onClose} className={buttonClass}>
                  {t('Cancel')}
                </button>
              ))}
            {setup && (
              <SetupLink
                target="Own match roster"
                direction="back"
                teamName={setup.ownTeamName}
                onClick={setup.onBack}
                className={buttonClass}
              />
            )}
          </>
        }
      >
        {setup ? (
          <SetupLink
            target="Own starting lineup"
            direction="forward"
            teamName={setup.ownTeamName}
            onClick={onNext}
            className={primaryClass}
            disabled={!validOpponentRoster(roster)}
          />
        ) : (
          <SetupLink
            target="Lineup"
            teamName={opponentName}
            direction="forward"
            onClick={onNext}
            disabled={!validOpponentRoster(roster)}
            className={primaryClass}
          />
        )}
      </SetupActionBar>
    </div>
  );
}
