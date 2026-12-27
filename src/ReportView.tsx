import { t } from './i18n';
import { useMemo } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { GameState } from './types';
import { historyLog, impactReport } from './analysis';
import { InfoDot } from './shared/ui/InfoDot';
import { DetailPage, type Marks, type OlderCard } from './features/detail/DetailPage';
import { ImpactReport } from './features/detail/ImpactReport';
import { MatchLog } from './features/detail/MatchLog';
import type { DetailTarget } from './features/detail/detailTarget';

interface ReportViewProps {
  gameState: GameState;
  onExport: () => void;
  onReset: () => void; // this match: new match. Saved match: delete it
  resetDisabled?: boolean;
  past?: boolean; // viewing a saved match
  selector?: React.ReactNode;
  setFilter: number | null;
  onSetFilter: (set: number | null) => void;
  target?: DetailTarget; // opened from a statistic or a name
}

function Card({
  title,
  info,
  children,
  className = '',
}: {
  title: string;
  info: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface p-3 lg:p-4 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="font-display text-lg font-bold tracking-label-wide text-primary uppercase">{title}</span>
        <InfoDot light text={info} />
      </div>
      {children}
    </section>
  );
}

const Empty = () => <span className="text-sm text-mute">{t('No data yet.')}</span>;

export default function ReportView({
  gameState,
  onExport,
  onReset,
  resetDisabled,
  past,
  selector,
  setFilter,
  onSetFilter,
  target,
}: ReportViewProps) {
  const history = useMemo(() => historyLog(gameState, setFilter), [gameState, setFilter]);
  const impact = useMemo(() => impactReport(gameState, setFilter), [gameState, setFilter]);

  const older = ({ isMarked, isDecisive }: Marks): Record<OlderCard, React.ReactNode> => ({
    history: (
      <Card
        title={t('Match log')}
        info={t(
          'Every point in order with the score after it, plus subs, timeouts and alerts (with the score when they showed). Orange = our point, purple = theirs.',
        )}
      >
        {history.length === 0 ? (
          <Empty />
        ) : (
          <MatchLog entries={history} allSets={setFilter === null} isDecisive={isDecisive} />
        )}
      </Card>
    ),
    impact: (
      <Card
        title={setFilter === null ? 'Impact' : t('Impact · Set {n}', { n: setFilter })}
        info={t(
          'What decided it. Benchmarks checked against the FIVB VNL 2025 report: attack eff below 15% is a problem, from 30% a strength. Positive passes below 35% is a problem, 50%+ with max 1 reception error per set a strength. Serve errors above 10% of serves is a problem when there are more errors than aces. Also: 12+ their attack points or 3+ unforced errors per set, crunch time won or lost 60%+. Player: Pos/Neg from 3 actions. Net = points won minus points given away.',
        )}
      >
        {!impact.figures.length || history.length === 0 ? (
          <Empty />
        ) : (
          <ImpactReport impact={impact} set={setFilter} isMarked={isMarked} />
        )}
      </Card>
    ),
  });

  return (
    <div className="flex flex-col gap-7 px-3 pt-3 pb-16 lg:px-4 lg:pt-4">
      <DetailPage
        gameState={gameState}
        setFilter={setFilter}
        onSetFilter={onSetFilter}
        selector={selector}
        target={target}
        older={older}
      />

      <div className="flex flex-wrap gap-2 border-t border-line pt-5">
        <button
          onClick={onExport}
          className="h-11 px-4 rounded-lg border border-line font-display font-bold tracking-widest uppercase text-sm flex items-center gap-2"
        >
          <Download className="w-4 h-4" /> {t('Export (CSV)')}
        </button>
        <button
          onClick={onReset}
          disabled={resetDisabled}
          className="h-11 px-4 rounded-lg border border-bad/40 disabled:opacity-40 text-bad font-display font-bold tracking-widest uppercase text-sm flex items-center gap-2"
        >
          {past ? <Trash2 className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}{' '}
          {past ? t('Delete match') : t('New match')}
        </button>
      </div>
    </div>
  );
}
