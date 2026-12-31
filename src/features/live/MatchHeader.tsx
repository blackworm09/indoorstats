import { headerFrame } from '../../shared/ui/layoutStyles';
import { buttonBase, iconButton, standardChoice } from '../../shared/ui/buttonStyles';
import { Redo2, Settings, Undo2 } from 'lucide-react';
import { FullscreenButton } from '../../shared/ui/FullscreenButton';
import { canUndo } from '../../domain/match/matchEngine';
import { t } from '../../shared/i18n/i18n';
import { MatchNav } from './MatchNav';
import { canEditSetPreparation } from '../../domain/match/setup';
import { TIMEOUTS_PER_SET } from '../../contracts/events';
import { type GameState } from '../../contracts/match';
import { type TeamSide } from '../../contracts/lineup';
import type { Pause } from '../analysis/usePauseSheet';
import type { MatchView, useMatchResume } from '../../application/resume/useMatchResume';

type Resume = ReturnType<typeof useMatchResume>;

type HeaderProps = Pick<Resume, 'analysisMode' | 'analysisSet' | 'pauseHome' | 'resumeTracking' | 'showAnalysis'> & {
  view: MatchView;
  gameState: GameState;
  headerScore: { own: number; opponent: number };
  matchExists: boolean;
  matchOver: boolean;
  needsOpponentLineup: boolean;
  handleUndo: () => void;
  redoLast: () => void;
  canRedo: boolean;
  timeoutsUsed: (team: TeamSide) => number;
  callTimeout: (team: TeamSide) => void;
  onSettings?: () => void;
  adjustScore?: (team: TeamSide, delta: 1 | -1) => void;
  backTarget?: string;
  back?: () => void; // one screen back
  openTeam?: (team: TeamSide) => void; // IDS-87: only during live scouting
};

type Props = Omit<HeaderProps, 'back'> &
  Partial<Pick<Pause, 'backTarget' | 'timeoutSheet' | 'backInAnalysis'>> & { openLineup?: () => void };

/** The timeout sheet brings its own header. */
export function MatchHeader({ timeoutSheet, backInAnalysis, openLineup, ...header }: Props) {
  if (timeoutSheet) return null;
  // Live scouting starts with the lineup. Once a rally is recorded, Undo is the way back.
  const fromFinished = header.view === 'report' && header.matchOver && header.backTarget === 'Live';
  const back = header.view === 'report' ? backInAnalysis : openLineup;
  const started = header.view === 'track' && !canEditSetPreparation(header.gameState);
  return <Header {...header} back={started || fromFinished ? undefined : back} />;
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
  pauseHome,
  resumeTracking,
  showAnalysis,
  handleUndo,
  redoLast,
  canRedo,
  timeoutsUsed,
  callTimeout,
  onSettings,
  backTarget,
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
      className={`${buttonBase} size-control shrink-0 border text-xl ${team === 'own' ? 'border-primary/50 text-primary' : 'border-secondary/50 text-secondary'}`}
    >
      {delta === 1 ? '+' : '−'}
    </button>
  );
  return (
    <header className={`${headerFrame} sticky top-0 z-50`}>
      <MatchNav
        {...{
          view,
          analysisMode,
          backTarget: view === 'track' ? 'Lineup' : backTarget,
          back,
          pauseHome,
          resumeTracking,
          showAnalysis,
        }}
        liveAvailable={matchExists && !matchOver}
      />
      <div className={openTeam ? 'match-score' : 'flex flex-1 flex-wrap items-center justify-center gap-2'}>
        {openTeam ? (
          /* IDS-87: team buttons beside the score open each team's lineup and subs */
          <>
            {scoreButton('own', -1)}
            <button
              type="button"
              onClick={() => openTeam('own')}
              data-open-team="own"
              className={`${buttonBase} min-h-control min-w-control sm:w-20 shrink-0 border border-primary/50 px-1 text-sm text-primary`}
            >
              {t('Us')}
            </button>
            {scoreButton('own', 1)}
            <div className="flex items-center justify-center gap-1 sm:gap-2">
              <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">
                {headerScore.own}
              </span>
              <span className="font-display text-2xl text-mute leading-none">:</span>
              <span className="font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none">
                {headerScore.opponent}
              </span>
            </div>
            {scoreButton('opponent', 1)}
            <button
              type="button"
              onClick={() => openTeam('opponent')}
              data-open-team="opponent"
              className={`${buttonBase} min-h-control min-w-control sm:w-20 shrink-0 border border-secondary/50 px-1 text-sm text-secondary`}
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
                className={iconButton}
              >
                <Undo2 className="size-5" />
              </button>
              <button
                onClick={redoLast}
                disabled={!canRedo}
                data-redo-rally
                aria-label={t('Redo')}
                title={t('Redo')}
                className={iconButton}
              >
                <Redo2 className="size-5" />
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
                className={`${standardChoice} whitespace-nowrap ${team === 'own' ? 'border-primary/50 text-primary' : 'border-secondary/50 text-secondary'}`}
              >
                {t('TO')} {n}/{TIMEOUTS_PER_SET}
              </button>
            );
          })}
          {onSettings && (
            <button aria-label={t('Settings')} className={iconButton} onClick={onSettings}>
              <Settings className="size-5" />
            </button>
          )}
        </div>
      )}
      <div className="hidden lg:block">
        <FullscreenButton />
      </div>
    </header>
  );
}
