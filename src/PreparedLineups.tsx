import { t } from './i18n';
import { useLayoutEffect, useRef, useState } from 'react';
import { Users } from 'lucide-react';
import { useRosterDialogFocus } from './rosterDialogFocus';
import type { GameState, PreparedDraft, OwnLineupDraft, OppLineupDraft } from './types';
import { setOwnReady, setOpponentReady } from './matchPreparation';
import { activePlayers, usableLineup } from './roster';
import { LineupSheet, OwnStartingSix } from './Lineup';
import { RefereeSheet } from './RefereeSheet';
import { defaultLineup, emptyStartingLineup } from './court';
import { currentSetNumber } from './scoring';
import { OppLineupSheet, OpponentStartingSix } from './OppViews';
import { defaultOppLineup } from './opp';
import { usableOpponentLineup } from './opponentRoster';
import { MatchHomeButton, SetupActionBar, SetupLink } from './SetupActionBar';
import type { PreparationSaves } from './setupContracts';
import { OpponentStartCard } from './OpponentLightRotation';
import { SetTactics, type TacticsFilter } from './SetTactics';

export function PreparedLineups({
  state,
  onSaveOwn,
  onSaveOpponent,
  onSaveOpponentStart,
  onClose,
  initial,
  onPause,
  onComplete,
  backToRoster,
  onRoster,
}: {
  state: GameState;
  onClose: () => void;
  initial?: PreparedDraft;
  onPause?: (draft: PreparedDraft) => void;
  onComplete: () => void;
  backToRoster?: { label: string; onBack: (draft: PreparedDraft) => void };
  onRoster?: () => void; // running match: own match roster, e.g. for a forgotten player
} & PreparationSaves) {
  const [side, setSide] = useState<PreparedDraft['side']>(
    initial?.side ?? (state.setHistory.length && !setOwnReady(state) ? 'own' : 'overview'),
  );
  const [ownEditor, setOwnEditor] = useState<OwnLineupDraft>(initial?.own);
  const [opponentEditor, setOpponentEditor] = useState<OppLineupDraft>(initial?.opponent);
  // IDS-162: last completed set first. The filter survives switching between the team editors.
  const [tactics, setTactics] = useState<TacticsFilter>({ set: state.setHistory.length || null, rotation: null });
  const [showStats, setShowStats] = useState(false);
  const overviewHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (side === 'overview') overviewHeading.current?.focus();
  }, [side]);
  const opponentDialog = useRosterDialogFocus(side === 'opponent' && !!state.oppScout);
  const id = state.matchId!;
  const setNum = currentSetNumber(state);
  const roster = activePlayers(state);
  const scout = !!state.oppScout;
  const ownConfirmed = setOwnReady(state);
  const opponentConfirmed = setOpponentReady(state);
  const ownReady = ownConfirmed && !ownEditor;
  const opponentReady = opponentConfirmed && !opponentEditor;
  const ownInitial = state.lineups[setNum]
    ? usableLineup(state.lineups[setNum], roster)
    : setNum === 1 && !state.templateLineup
      ? emptyStartingLineup()
      : defaultLineup(state, setNum);
  const opponentInitial = defaultOppLineup(state, setNum);
  const teamName = state.teamName || t('Team');
  function teamCard(team: 'own' | 'opponent', name: string, confirmed: boolean, draft: boolean) {
    return (
      <button
        type="button"
        data-preparation-team={team}
        onClick={() => setSide(team)}
        className={
          'min-w-0 w-full rounded-xl border-2 bg-card p-4 text-left flex flex-col gap-3 ' +
          (team === 'own' ? 'border-primary text-primary' : 'border-secondary text-secondary')
        }
      >
        <span className="font-display text-xl font-bold">{name}</span>
        <span className="text-sm text-ink">{t(draft ? 'Draft' : confirmed ? 'Confirmed' : 'Not confirmed')}</span>
        <div className="w-full text-ink">
          <span className="text-sm font-display font-bold uppercase text-mute">{t('Starting lineup')}</span>
          {team === 'own' ? (
            <OwnStartingSix lineup={ownEditor?.lineup ?? ownInitial} players={roster} />
          ) : (
            <OpponentStartingSix
              lineup={
                opponentEditor?.lineup ??
                (state.oppRoster ? usableOpponentLineup(opponentInitial, state.oppRoster) : opponentInitial)
              }
              roster={state.oppRoster}
              showOrdinals
            />
          )}
        </div>
      </button>
    );
  }
  const nextSide = !ownReady ? 'own' : scout && !opponentReady ? 'opponent' : null;
  const pause = () => (onPause ? onPause({ side, own: ownEditor, opponent: opponentEditor }) : onClose());
  const stats =
    state.setHistory.length > 0 ? <SetTactics state={state} filter={tactics} onFilter={setTactics} /> : null;
  // Break order: own rotation, referee sheet, team talk, and only then the opponent's rotation.
  if (side === 'overview')
    return (
      <div data-set-preparation className="h-full flex flex-col bg-background">
        <header className="border-b border-line px-4 py-3 flex items-center justify-between gap-3">
          <h1 ref={overviewHeading} tabIndex={-1} className="font-display text-2xl font-bold">
            {t('Set overview')} · {t('Set {n}', { n: setNum })}
          </h1>
          <div className="flex items-center gap-2">
            {onRoster && (
              <button
                type="button"
                data-team-roster
                onClick={onRoster}
                className="min-h-11 inline-flex items-center gap-2 rounded-lg border border-line px-4 font-display font-bold text-primary"
              >
                <Users aria-hidden="true" className="w-4 h-4" /> {t('Team Roster')}
              </button>
            )}
            {ownReady && stats && (
              <button
                type="button"
                data-show-stats
                aria-pressed={showStats}
                onClick={() => setShowStats((value) => !value)}
                className="min-h-11 rounded-lg border border-line px-4 font-display font-bold"
              >
                {t(showStats ? 'Lineup sheet' : 'Statistics')}
              </button>
            )}
            {backToRoster && <MatchHomeButton onHome={pause} />}
          </div>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {showStats && ownReady && stats ? (
            <div className="mx-auto w-full max-w-5xl p-4 sm:p-5">{stats}</div>
          ) : (
            <div
              className={`w-full mx-auto p-4 sm:p-5 grid gap-4 items-start ${ownReady ? 'max-w-6xl lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]' : 'max-w-5xl sm:grid-cols-2'}`}
            >
              {ownReady ? (
                <RefereeSheet teamName={teamName} lineup={ownInitial} players={roster} onEdit={() => setSide('own')} />
              ) : (
                teamCard('own', teamName, ownConfirmed, !!ownEditor)
              )}
              {scout && teamCard('opponent', state.opponentName || t('Opponent'), opponentConfirmed, !!opponentEditor)}
              {!scout && ownReady && onSaveOpponentStart && (
                <OpponentStartCard
                  name={state.opponentName || t('Opponent')}
                  value={state.oppStartRotations?.[setNum] ?? null}
                  onPick={(rotation) => onSaveOpponentStart(id, rotation)}
                />
              )}
            </div>
          )}
        </div>
        <SetupActionBar
          navigation={{
            back: (
              <div className="min-w-0" data-preparation-roster-back={backToRoster ? '' : undefined}>
                <SetupLink
                  data-pause-home={backToRoster ? undefined : ''}
                  target={backToRoster?.label ?? 'Home'}
                  direction="back"
                  arrowFirst
                  teamName={backToRoster ? (scout ? state.opponentName : teamName) : undefined}
                  className="min-h-14 rounded-lg border border-line px-3 font-display font-bold uppercase"
                  onClick={() =>
                    backToRoster ? backToRoster.onBack({ side, own: ownEditor, opponent: opponentEditor }) : pause()
                  }
                />
              </div>
            ),
          }}
        >
          <SetupLink
            data-preparation-next={nextSide ?? 'start'}
            target={
              nextSide === 'own'
                ? 'Own starting lineup'
                : nextSide === 'opponent'
                  ? 'Opponent starting lineup'
                  : 'Start set'
            }
            direction="forward"
            arrowFirst
            teamName={nextSide === 'own' ? teamName : nextSide === 'opponent' ? state.opponentName : undefined}
            onClick={() => (nextSide ? setSide(nextSide) : onComplete())}
            className="min-h-14 rounded-lg bg-ink text-background px-3 font-display font-bold uppercase"
          />
        </SetupActionBar>
      </div>
    );

  if (side === 'own' || !scout)
    return (
      <LineupSheet
        key="prepared-own"
        players={roster}
        setNum={setNum}
        initial={ownEditor?.lineup ?? ownInitial}
        initialEditor={ownEditor?.editor}
        stats={stats}
        onClose={onClose}
        onPause={onPause && ((draft) => onPause({ side: 'own', own: draft, opponent: opponentEditor }))}
        preparation={{
          teamName,
          scout,
          nextLabel: 'Confirm lineup',
          onOverview: (draft) => {
            setOwnEditor(draft);
            setSide('overview');
          },
        }}
        onSave={(lineup, wantsScout) => {
          if (!onSaveOwn(id, lineup, wantsScout)) return;
          setOwnEditor(undefined);
          setShowStats(false);
          setSide('overview');
        }}
      />
    );

  return (
    <div ref={opponentDialog} role="dialog" aria-modal="true" tabIndex={-1} aria-label={t('Opponent starting lineup')}>
      <OppLineupSheet
        key="prepared-opponent"
        setNum={setNum}
        roster={state.oppRoster}
        initial={
          opponentEditor?.lineup ??
          (state.oppRoster ? usableOpponentLineup(opponentInitial, state.oppRoster) : opponentInitial)
        }
        editor={opponentEditor}
        setupTitle={t('Opponent starting lineup') + ' · ' + state.opponentName}
        onClose={onClose}
        onPause={onPause && ((draft) => onPause({ side: 'opponent', own: ownEditor, opponent: draft }))}
        preparation={{
          nextLabel: ownReady ? 'Start set' : 'Own starting lineup',
          nextTeamName: ownReady ? undefined : teamName,
          onOverview: (draft) => {
            setOpponentEditor(draft);
            setSide('overview');
          },
        }}
        onSave={(lineup) => {
          if (!onSaveOpponent(id, lineup)) return;
          setOpponentEditor(undefined);
          if (!ownReady) setSide('own');
          else onComplete();
        }}
      />
    </div>
  );
}
