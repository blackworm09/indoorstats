import { Redo2, Undo2 } from 'lucide-react';
import { FullscreenButton } from './FullscreenButton';
import { canUndo } from './domain/match/matchEngine';
import { t } from './i18n';
import { MatchNav } from './MatchNav';
import { canEditSetPreparation } from './matchPreparation';
import { TIMEOUTS_PER_SET, type GameState, type TeamSide } from './types';
import type { Pause } from './usePauseSheet';
import type { MatchView, useMatchResume } from './useMatchResume';

type Resume = ReturnType<typeof useMatchResume>;

type HeaderProps = Pick<Resume, 'analysisMode' | 'analysisSet' | 'pauseHome' | 'resumeTracking' | 'showAnalysis'> & {
  view: MatchView;
  gameState: GameState;
  headerScore: { own: number; opponent: number };
  matchExists: boolean;
  matchOver: boolean;
  needsOpponentLineup: boolean;
  nextSetAvailable: boolean;
  handleUndo: () => void;
  redoLast: () => void;
  canRedo: boolean;
  timeoutsUsed: (team: TeamSide) => number;
  callTimeout: (team: TeamSide) => void;
  manualEndSet: () => void;
  adjustScore?: (team: TeamSide, delta: 1 | -1) => void;
  back?: () => void; // one screen back
  openTeam?: (team: TeamSide) => void; // IDS-87: only during live scouting
};

type Props = Omit<HeaderProps, 'back'> &
  Partial<Pick<Pause, 'timeoutSheet' | 'backInAnalysis'>> & { openLineup?: () => void };

/** The timeout sheet brings its own header. */
export function MatchHeader({ timeoutSheet, backInAnalysis, openLineup, ...header }: Props) {
  if (timeoutSheet) return null;
  // Live scouting starts with the lineup. Once a rally is recorded, Undo is the way back.
  const back = header.view === 'report' ? backInAnalysis : openLineup;
  const started = header.view === 'track' && !canEditSetPreparation(header.gameState);
  return <Header {...header} back={started ? undefined : back} />;
}

function Header({
  view,
  gameState,
  headerScore,
  analysisMode,
  analysisSet,
  matchExists,
  matchOver,
  needsOpponentLineup,
  nextSetAvailable,
  pauseHome,
  resumeTracking,
  showAnalysis,
  handleUndo,
  redoLast,
  canRedo,
  timeoutsUsed,
  callTimeout,
  manualEndSet,
  back,
  openTeam,
  adjustScore,
}: HeaderProps) {
  const scoreButton = (team: TeamSide, delta: 1 | -1) => (
    <button
      type="button"
      disabled={!adjustScore || (delta === -1 && headerScore[team] === 0)}
      onClick={() => adjustScore?.(team, delta)}
      data-score-change={team + ':' + delta}
      aria-label={t(delta === 1 ? 'Add point to {team}' : 'Remove point from {team}', {
        team: t(team === 'own' ? 'Us' : 'Them'),
      })}
      className={`min-h-11 w-8 sm:w-11 shrink-0 rounded-lg border font-display text-xl font-bold disabled:opacity-30 ${team === 'own' ? 'border-primary/50 text-primary' : 'border-secondary/50 text-secondary'}`}
    >
      {delta === 1 ? '+' : '−'}
    </button>
  );
  return (
    <header className="sticky top-0 z-50 flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-2 py-1 lg:px-4">
      <MatchNav
        {...{ view, analysisMode, back, pauseHome, resumeTracking, showAnalysis }}
        liveAvailable={matchExists && !matchOver}
      />
      <div className="flex flex-1 items-center justify-center gap-1 sm:gap-2">
        {openTeam ? (
          /* IDS-87: team buttons beside the score open each team's lineup and subs */
          <>
            {scoreButton('own', -1)}
            <button
              type="button"
              onClick={() => openTeam('own')}
              data-open-team="own"
              className="min-h-11 w-17 sm:w-20 shrink-0 rounded-lg border border-primary/50 px-1 font-display font-bold tracking-label-wide uppercase text-xs text-primary whitespace-nowrap"
            >
              {t('Us')}
            </button>
            {scoreButton('own', 1)}
            <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">
              {headerScore.own}
            </span>
            <span className="font-display text-2xl text-mute leading-none">:</span>
            <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">
              {headerScore.opponent}
            </span>
            {scoreButton('opponent', 1)}
            <button
              type="button"
              onClick={() => openTeam('opponent')}
              data-open-team="opponent"
              className="min-h-11 w-17 sm:w-20 shrink-0 rounded-lg border border-secondary/50 px-1 font-display font-bold tracking-label-wide uppercase text-xs text-secondary whitespace-nowrap"
            >
              {t('Them')}
            </button>
            {scoreButton('opponent', -1)}
          </>
        ) : (
          <>
            <span className="font-display text-caption font-bold tracking-display-wide text-primary">{t('US')}</span>
            <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">
              {headerScore.own}
            </span>
            <span className="font-display text-2xl text-mute leading-none">:</span>
            <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">
              {headerScore.opponent}
            </span>
            <span className="font-display text-caption font-bold tracking-display-wide text-secondary">
              {t('THEM')}
            </span>
          </>
        )}
        {view === 'report' && (
          <span className="ml-2 whitespace-nowrap font-display text-caption font-semibold tracking-display text-mute">
            {analysisSet === null ? t('Match points') : t('Set {n}', { n: analysisSet })}
          </span>
        )}
      </div>
      {view === 'track' && !needsOpponentLineup && (
        <div className="flex flex-wrap items-center gap-1.5">
          {!matchOver && (
            <>
              <button
                onClick={handleUndo}
                disabled={!canUndo(gameState)}
                data-undo-rally
                aria-label={t('Undo last rally')}
                title={t('Undo last rally')}
                className="h-9 w-9 rounded-md border border-line flex items-center justify-center disabled:opacity-30"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                onClick={redoLast}
                disabled={!canRedo}
                data-redo-rally
                aria-label={t('Redo')}
                title={t('Redo')}
                className="h-9 w-9 rounded-md border border-line flex items-center justify-center disabled:opacity-30"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </>
          )}
          {(['own', 'opponent'] as TeamSide[]).map((team) => {
            const n = timeoutsUsed(team);
            return (
              <button
                key={team}
                onClick={() => callTimeout(team)}
                disabled={matchOver || n >= TIMEOUTS_PER_SET}
                aria-label={`${t('TO')} ${n}/${TIMEOUTS_PER_SET} ${t(team === 'own' ? 'Our timeout' : 'Their timeout')}`}
                className={`h-9 px-2.5 rounded-md border font-display font-bold tracking-widest uppercase text-xs whitespace-nowrap disabled:opacity-35 ${team === 'own' ? 'border-primary/50 text-primary' : 'border-secondary/50 text-secondary'}`}
              >
                {t('TO')} {n}/{TIMEOUTS_PER_SET}
              </button>
            );
          })}
          <button
            data-manual-end-set
            onClick={manualEndSet}
            disabled={matchOver}
            className="h-9 px-2.5 rounded-md border border-line font-display font-bold tracking-widest uppercase text-xs whitespace-nowrap disabled:opacity-30"
          >
            {t('End set')}
          </button>
        </div>
      )}
      {nextSetAvailable && (
        <button
          type="button"
          onClick={resumeTracking}
          data-next-set
          className="ml-auto min-h-11 rounded-md bg-ink px-3 font-display font-bold uppercase tracking-wide text-background"
        >
          {t('Next set')}
        </button>
      )}
      <div className="hidden lg:block">
        <FullscreenButton />
      </div>
    </header>
  );
}
