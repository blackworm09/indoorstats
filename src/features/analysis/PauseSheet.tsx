import { labeledButton } from '../../shared/ui/buttonStyles';
import { headerFrame, scrollContent, contentPadding } from '../../shared/ui/layoutStyles';
import { useEffect, useMemo, useRef } from 'react';
import { t } from '../../shared/i18n/i18n';
import { analysisScore } from '../../domain/analysis/quickAnalysis';
import { SetupLink } from '../../shared/ui/SetupActionBar';
import { BackButton } from '../../shared/ui/BackButton';
import type { GameState } from '../../contracts/match';
import type { DetailTarget, OpenDetail } from '../detail/detailTarget';
import { AnalysisBlock } from './AnalysisBlock';
import { pauseBlocks, type PauseKind } from './pauseBlocks';
import { quickData } from './quickData';

const COLUMNS = { timeout: '', setBreak: '@4xl/quick:grid-cols-3' } as const;

/** Same blocks in the same place every time. The set is the running one in a timeout, the finished one in the break. */
export function PauseBlocks({
  kind,
  gameState,
  set,
  onDetail,
}: {
  kind: PauseKind;
  gameState: GameState;
  set: number;
  onDetail: OpenDetail;
}) {
  const timeout = kind === 'timeout';
  const data = useMemo(() => quickData(gameState, set, timeout), [gameState, set, timeout]);
  const content = { data, gameState, sets: gameState.setHistory.map((_, index) => index + 1), brief: true };
  return (
    <div data-pause={kind} className={`@container/quick ${contentPadding}`}>
      <div className={`grid grid-cols-1 gap-3 @2xl/quick:grid-cols-2 ${COLUMNS[kind]}`}>
        {pauseBlocks(kind, data.scouted).map((id) => (
          <AnalysisBlock
            key={id}
            id={id}
            content={content}
            span={id === 'history' ? '@2xl/quick:col-span-full' : id === 'points' ? '@2xl/quick:col-span-2' : ''}
            scope={id === 'history' ? undefined : id === 'setter' ? t('Match') : t('Set {n}', { n: set })}
            onDetail={onDetail}
          />
        ))}
      </div>
    </div>
  );
}

const button = `${labeledButton} grow sm:grow-0`;

type Props = {
  gameState: GameState;
  set: number;
  onAnalysis: (mode: 'quick' | 'detail', target?: DetailTarget) => void;
  onLive: () => void;
};

/** IDS-213: opens by itself with a timeout. */
export function TimeoutSheet({ gameState, set, onAnalysis, onLive }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const score = analysisScore(gameState, set);
  return (
    <div data-timeout-sheet className={`${scrollContent} bg-background`}>
      <header className={`${headerFrame} sticky top-0 z-40`}>
        <BackButton target="Live" onBack={onLive} />
        <div className="flex flex-1 items-baseline gap-2 whitespace-nowrap font-display font-bold">
          <h1 ref={heading} tabIndex={-1} className="text-xl uppercase tracking-label outline-none sm:text-2xl">
            {t('Timeout')}
          </h1>
          <span className="text-mute tabular-nums">{t('Set {n}', { n: set })}</span>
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
          <SetupLink
            data-nav="track"
            target="Live"
            direction="back"
            onClick={onLive}
            className={`${button} border-ink bg-ink text-background`}
          />
        </nav>
      </header>
      <PauseBlocks kind="timeout" gameState={gameState} set={set} onDetail={(target) => onAnalysis('detail', target)} />
    </div>
  );
}
