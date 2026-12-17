import { t } from './i18n';
import { useState } from 'react';
import type { GameState, PreparedDraft, OwnLineupDraft, OppLineupDraft } from './types';
import { initialPreparationStep } from './matchPreparation';
import { activePlayers, usableLineup } from './roster';
import { LineupSheet } from './Lineup';
import { emptyStartingLineup } from './court';
import { OppLineupSheet } from './OppViews';
import { emptyOppLibero, emptyOppLineup } from './opp';
import { useRosterDialogFocus } from './rosterDialogFocus';
import { useBackdropCancel } from './useBackdropCancel';
import { buttonClass, primaryClass } from './RosterEditor';
import type { PreparationSaves } from './setupContracts';

// IDS-146: after Home/reload, reopen only the unfinished preparation using match snapshots.
// The original creation wizard (including its back navigation) is not reconstructed from master teams.
export function PreparedLineups({ state, onSaveOwn, onSaveOpponent, onClose, initial, onPause }: {
  state: GameState; onClose: () => void; initial?: PreparedDraft; onPause?: (draft: PreparedDraft) => void;
} & PreparationSaves) {
  const [side, setSide] = useState<'own' | 'opponent'>(() => initial?.side ?? initialPreparationStep(state) ?? 'own');
  const [ownEditor, setOwnEditor] = useState<OwnLineupDraft>(initial?.own);
  const [opponentEditor, setOpponentEditor] = useState<OppLineupDraft>(initial?.opponent);
  const [confirmClose, setConfirmClose] = useState(false);
  const opponentDialog = useRosterDialogFocus(side === 'opponent');
  const confirmation = useRosterDialogFocus(confirmClose);
  const cancelClose = () => setConfirmClose(false);
  const closeBackdrop = useBackdropCancel(cancelClose);
  const id = state.matchId!;
  const roster = activePlayers(state);
  const scout = !!state.oppScout;
  const total = scout ? 5 : 3;
  const requestClose = (dirty = false) => {
    if (dirty || opponentEditor) setConfirmClose(true);
    else onClose();
  };
  return <>
    <div className="h-full" inert={confirmClose}>
      {side === 'own' ? <LineupSheet key="prepared-own" players={roster} setNum={1}
        initial={ownEditor?.lineup ?? (state.lineups[1] ? usableLineup(state.lineups[1], roster) : emptyStartingLineup())}
        initialEditor={ownEditor?.editor} onPause={onPause && (draft => onPause({ side, own: draft, opponent: opponentEditor }))}
        setup={{ teamName: state.teamName || t('Team'), total, nextOpponent: scout ? state.opponentName : undefined }}
        onClose={requestClose} onSave={(lineup, wantsScout) => {
          if (onSaveOwn(id, lineup, wantsScout) && wantsScout) { setOwnEditor(undefined); setSide('opponent'); }
        }} /> : <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1}
          aria-label={t('Opponent starting lineup')}>
        <OppLineupSheet key="prepared-opponent" setNum={1} roster={state.oppRoster ?? []}
          initial={opponentEditor?.lineup ?? state.oppLineups?.[1] ?? { ...emptyOppLineup(), libero: emptyOppLibero() }}
          setupTitle={`5/5 · ${t('Opponent starting lineup')} · ${state.opponentName}`} backLabel="Own starting lineup"
          backTeamName={state.teamName}
          onClose={requestClose} editor={opponentEditor}
          onPause={onPause && (draft => onPause({ side, own: ownEditor, opponent: draft }))}
          onBackToRoster={editor => { setOpponentEditor(editor); setSide('own'); }}
          onSave={lineup => onSaveOpponent(id, lineup)} />
      </div>}
    </div>
    {confirmClose && <div {...closeBackdrop} className="fixed inset-0 z-[145] bg-black/80 text-ink grid place-items-center p-5">
      <div ref={confirmation} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="prepared-close-title" className="bg-card rounded-xl border border-line p-5 space-y-3">
        <p id="prepared-close-title">{t('Discard unsaved setup changes? The prepared match remains saved.')}</p>
        <div className="flex flex-wrap gap-2">
          <button className={buttonClass} onClick={cancelClose}>{t('Cancel')}</button>
          <button className={primaryClass} onClick={onClose}>{t('Discard')}</button>
        </div>
      </div>
    </div>}
  </>;
}
