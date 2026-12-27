import { Home as HomeIcon, Redo2, Undo2 } from 'lucide-react';
import { FullscreenButton } from './FullscreenButton';
import { canUndo } from './domain/match/matchEngine';
import { t } from './i18n';
import { TIMEOUTS_PER_SET, type GameState, type TeamSide } from './types';
import type { MatchView, useMatchResume } from './useMatchResume';

type Resume = ReturnType<typeof useMatchResume>;

export function MatchHeader({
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
  openTeam,
  adjustScore,
}: Pick<Resume, 'analysisMode' | 'analysisSet' | 'pauseHome' | 'resumeTracking' | 'showAnalysis'> & {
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
  openTeam?: (team: TeamSide) => void; // IDS-87: only during live scouting
}) {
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
    <header className="sticky top-0 z-50 flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 lg:gap-x-1.5 xl:gap-x-2 gap-y-1 border-b border-line bg-surface px-2 py-1 lg:px-3 xl:px-4">
      <nav className="grid min-w-0 w-full grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1fr)] items-stretch gap-1 sm:flex sm:w-auto sm:gap-2 lg:gap-1 xl:gap-2">
        <button
          onClick={pauseHome}
          data-nav="home"
          aria-label={t('Home')}
          className="w-11 min-h-11 rounded-lg border border-line flex items-center justify-center text-mute"
        >
          <HomeIcon className="w-5 h-5" />
        </button>
        {(
          [
            { id: 'track', label: 'Live', active: view === 'track', select: resumeTracking },
            {
              id: 'quick',
              label: 'Quick Analysis',
              active: view === 'report' && analysisMode === 'quick',
              select: () => showAnalysis('quick'),
            },
            {
              id: 'detail',
              label: 'Detail Analysis',
              active: view === 'report' && analysisMode === 'detail',
              select: () => showAnalysis('detail'),
            },
          ] as const
        ).map(({ id, label, active, select }) => (
          <button
            key={id}
            onClick={select}
            data-nav={id}
            aria-current={active ? 'page' : undefined}
            disabled={id === 'track' && (!matchExists || matchOver)}
            className={`min-h-11 min-w-0 rounded-lg border px-1.5 sm:px-3 lg:max-w-24 lg:px-2 xl:max-w-none xl:px-3 font-display font-bold uppercase leading-tight tracking-wide text-sm disabled:opacity-40 [overflow-wrap:anywhere] ${active ? 'border-ink text-ink' : 'border-line text-mute'}`}
          >
            {t(label)}
          </button>
        ))}
      </nav>
      <div className="flex flex-1 items-center justify-center gap-1 sm:gap-2 lg:gap-1 xl:gap-2">
        {openTeam ? (
          /* IDS-87: team buttons beside the score open each team's lineup and subs */
          <>
            {scoreButton('own', -1)}
            <button
              type="button"
              onClick={() => openTeam('own')}
              data-open-team="own"
              className="min-h-11 w-17 sm:w-20 lg:w-auto lg:min-w-12 xl:w-20 shrink-0 rounded-lg border border-primary/50 px-1 lg:px-1.5 xl:px-1 font-display font-bold tracking-label-wide lg:tracking-wide xl:tracking-label-wide uppercase text-xs text-primary whitespace-nowrap"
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
              className="min-h-11 w-17 sm:w-20 lg:w-auto lg:min-w-12 xl:w-20 shrink-0 rounded-lg border border-secondary/50 px-1 lg:px-1.5 xl:px-1 font-display font-bold tracking-label-wide lg:tracking-wide xl:tracking-label-wide uppercase text-xs text-secondary whitespace-nowrap"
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
        <div className="flex flex-wrap items-center gap-1.5 lg:gap-1 xl:gap-1.5">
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
                className={`h-9 px-2.5 lg:px-2 xl:px-2.5 rounded-md border font-display font-bold tracking-widest uppercase text-xs whitespace-nowrap disabled:opacity-35 ${team === 'own' ? 'border-primary/50 text-primary' : 'border-secondary/50 text-secondary'}`}
              >
                {t('TO')} {n}/{TIMEOUTS_PER_SET}
              </button>
            );
          })}
          <button
            data-manual-end-set
            onClick={manualEndSet}
            disabled={matchOver}
            className="h-9 px-2.5 rounded-md border border-line font-display font-bold tracking-widest uppercase text-xs whitespace-nowrap lg:max-w-20 lg:whitespace-normal lg:leading-none xl:max-w-none xl:whitespace-nowrap disabled:opacity-30"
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
