import { labeledButton } from './shared/ui/buttonStyles';
import { analysisPage } from './shared/ui/statisticsStyles';
import { useMemo, useState, type ReactNode } from 'react';
import AnalysisHeader from './AnalysisHeader';
import { AnalysisBlock } from './features/analysis/AnalysisBlock';
import { useQuickBlocks, type QuickBlockId } from './features/analysis/quickBlocks';
import { useBlockDrag } from './features/analysis/useBlockDrag';
import { quickData } from './features/analysis/quickData';
import type { OpenDetail } from './features/detail/detailTarget';
import { t } from './i18n';
import { analysisSets } from './quickAnalysis';
import type { GameState } from './types';

type Props = {
  gameState: GameState;
  setFilter: number | null;
  onSetFilter: (set: number | null) => void;
  selector?: ReactNode;
  live: boolean; // a set of this match is being played
  onDetail: OpenDetail;
};

const GROUPS = [
  { group: 'US', color: 'text-primary' },
  { group: 'THEM', color: 'text-secondary' },
  { group: 'Both', color: 'text-ink' },
] as const;
const SPAN: Partial<Record<QuickBlockId, string>> = {
  history: '@2xl/quick:col-span-2',
  players: '@2xl/quick:col-span-2 @4xl/quick:col-span-3',
};
const control = `${labeledButton} text-ink`;

/** IDS-213: Quick answers "what do I change now?". Every block leads to one decision. */
export default function QuickAnalysisView({ gameState, setFilter, onSetFilter, selector, live, onDetail }: Props) {
  const data = useMemo(() => quickData(gameState, setFilter, live), [gameState, setFilter, live]);
  const { blocks, visible, toggle, move } = useQuickBlocks(data.scouted);
  const { drag, handleProps } = useBlockDrag(visible, move);
  const [choosing, setChoosing] = useState(false);
  const sets = setFilter === null ? analysisSets(gameState) : [setFilter];
  return (
    <div className={`${analysisPage} @container/quick`}>
      <AnalysisHeader gameState={gameState} setFilter={setFilter} onSetFilter={onSetFilter}>
        <button
          type="button"
          data-quick-choose
          aria-expanded={choosing}
          onClick={() => setChoosing(!choosing)}
          className={`${control} ${choosing ? 'border-primary' : 'border-line'}`}
        >
          {t(choosing ? 'Done' : 'Show / Hide')}
        </button>
        {selector}
      </AnalysisHeader>
      {choosing && (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3" data-quick-choices>
          {GROUPS.map(({ group, color }) => {
            const members = blocks.filter((block) => block.group === group);
            return (
              members.length > 0 && (
                <div key={group} role="group" aria-label={t(group)} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`w-14 shrink-0 font-display text-sm leading-11 font-bold uppercase ${color}`}
                  >
                    {t(group)}
                  </span>
                  <div className="flex min-w-0 flex-wrap gap-2">
                    {members.map(({ id, title, shown }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={shown}
                        onClick={() => toggle(id)}
                        className={`${control} ${shown ? 'border-primary' : 'border-line'}`}
                      >
                        {t(title)}
                      </button>
                    ))}
                  </div>
                </div>
              )
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 @2xl/quick:grid-cols-2 @4xl/quick:grid-cols-3" data-quick-blocks>
        {visible.map((id) => (
          <AnalysisBlock
            key={id}
            id={id}
            content={{ data, gameState, sets }}
            span={SPAN[id]}
            scope={id === 'setter' && setFilter !== null ? t('Match') : undefined}
            onDetail={onDetail}
            handle={choosing ? handleProps(id) : undefined}
            drag={drag?.id === id ? 'source' : drag?.over === id ? 'target' : undefined}
          />
        ))}
      </div>
    </div>
  );
}
