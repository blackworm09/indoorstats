import { standardChoice, neutralChoice } from '../../shared/ui/buttonStyles';
import type { ReactNode } from 'react';
import { t } from '../../shared/i18n/i18n';
import { analysisSets } from '../../domain/analysis/quickAnalysis';
import type { GameState } from '../../contracts/match';
import { currentSetNumber, scoreForSet } from '../../domain/match/scoring';
import { formatMatchDate } from '../../domain/match/matchDate';

type Props = {
  gameState: GameState;
  setFilter: number | null;
  onSetFilter: (set: number | null) => void;
  children?: ReactNode;
};

export default function AnalysisHeader({ gameState, setFilter, onSetFilter, children }: Props) {
  const setNum = currentSetNumber(gameState);
  const hasCurrentPoints = gameState.events.some((event) => event.set === setNum);
  const setScores = [...gameState.setHistory, ...(hasCurrentPoints ? [scoreForSet(gameState.events, setNum)] : [])];
  return (
    <div className="flex flex-wrap items-end justify-between gap-4" data-analysis-header>
      <div className="min-w-0 max-w-full wrap-anywhere">
        <div className="font-display text-sm font-semibold tracking-display uppercase text-mute">
          {formatMatchDate(gameState.matchDate)}
          {gameState.opponentName ? ` · vs ${gameState.opponentName}` : ''}
        </div>
        <div className="flex items-baseline gap-4 mt-1">
          <span className="font-display text-4xl font-bold tabular-nums">
            {gameState.sets.own}–{gameState.sets.opponent}
          </span>
          <span className="font-display text-sm font-semibold tracking-label-wide text-mute">
            {setScores.map((s) => `${s.own}–${s.opponent}`).join('  ·  ')}
          </span>
        </div>
      </div>
      <div className="flex min-w-0 max-w-full flex-wrap gap-1.5 items-center">
        {children}
        {[null, ...analysisSets(gameState)].map((set) => (
          <button
            key={set ?? 'match'}
            onClick={() => onSetFilter(set)}
            aria-pressed={setFilter === set}
            className={`${standardChoice} ${neutralChoice(setFilter === set)}`}
          >
            {set === null ? t('Match') : t('Set {n}', { n: set })}
          </button>
        ))}
      </div>
    </div>
  );
}
