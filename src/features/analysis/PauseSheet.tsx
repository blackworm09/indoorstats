import { useEffect, useMemo, useRef } from 'react';
import { t } from '../../i18n';
import { analysisScore } from '../../quickAnalysis';
import type { GameState } from '../../types';
import { AnalysisBlock } from './AnalysisBlock';
import { pauseBlocks, type PauseKind } from './pauseBlocks';
import { quickData } from './quickData';

const TITLE = { timeout: 'Timeout', setBreak: 'Set break' } as const;
const COLUMNS = { timeout: '', setBreak: '@4xl/quick:grid-cols-3' } as const;
const button =
  'min-h-11 grow rounded-lg border px-3 font-display text-sm font-bold uppercase tracking-label whitespace-nowrap sm:grow-0';

type Props = {
  kind: PauseKind;
  gameState: GameState;
  set: number; // running set in a timeout, finished set in the break
  onAnalysis: (mode: 'quick' | 'detail') => void;
  onLive: () => void;
};

/** IDS-213: opens by itself with a timeout or a finished set. Same blocks in the same place every time. */
export function PauseSheet({ kind, gameState, set, onAnalysis, onLive }: Props) {
  const timeout = kind === 'timeout';
  const data = useMemo(() => quickData(gameState, set, timeout), [gameState, set, timeout]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const setScore = analysisScore(gameState, set);
  const score = timeout ? setScore : gameState.sets;
  const setName = t('Set {n}', { n: set });
  const content = { data, gameState, sets: gameState.setHistory.map((_, index) => index + 1), brief: true };
  return (
    <div data-pause={kind} className="min-h-0 flex-1 overflow-y-auto bg-background">
      <header className="sticky top-0 z-40 flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-surface px-2 py-1.5 lg:px-4">
        <div className="flex flex-1 items-baseline gap-2 whitespace-nowrap font-display font-bold">
          <h1 ref={heading} tabIndex={-1} className="text-xl uppercase tracking-label outline-none sm:text-2xl">
            {t(TITLE[kind])}
          </h1>
          <span className="text-mute tabular-nums">
            {timeout ? setName : `${setName}, ${setScore.own}:${setScore.opponent}`}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5 font-display font-bold sm:gap-2" data-pause-score>
          <span className="text-detail text-primary">{t('US')}</span>
          <span className="text-2xl leading-none tabular-nums sm:text-4xl">
            {score.own} : {score.opponent}
          </span>
          <span className="text-detail text-secondary">{t('THEM')}</span>
        </div>
        <nav className="flex w-full flex-wrap justify-end gap-2 sm:w-auto sm:flex-1 sm:flex-nowrap">
          <button
            type="button"
            data-nav="quick"
            onClick={() => onAnalysis('quick')}
            className={`${button} border-line text-ink`}
          >
            {t('Quick')}
          </button>
          <button
            type="button"
            data-nav="detail"
            onClick={() => onAnalysis('detail')}
            className={`${button} border-line text-ink`}
          >
            {t('Detail')}
          </button>
          <button
            type="button"
            data-nav="track"
            data-next-set={timeout ? undefined : ''}
            onClick={onLive}
            className={`${button} border-ink bg-ink text-background`}
          >
            {t('Back to live')}
          </button>
        </nav>
      </header>
      <div className="@container/quick p-3 pb-16 lg:p-4">
        <div className={`grid grid-cols-1 gap-3 @2xl/quick:grid-cols-2 ${COLUMNS[kind]}`}>
          {pauseBlocks(kind, data.scouted).map((id) => (
            <AnalysisBlock
              key={id}
              id={id}
              content={content}
              span={id === 'history' ? '@2xl/quick:col-span-full' : id === 'points' ? '@2xl/quick:col-span-2' : ''}
              scope={id === 'history' ? undefined : id === 'setter' ? t('Match') : setName}
              onDetail={() => onAnalysis('detail')}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
