import PointsDistribution from '../analysis/PointsDistribution';
import { pointDistribution } from '../../domain/analysis/pointDistribution';
import { t } from '../../shared/i18n/i18n';
import type { GameState } from '../../contracts/match';
import type { TeamSide } from '../../contracts/lineup';
import type { DetailData } from './detailData';
import { setRows } from './detailRallies';
import { type Cell, DetailTable } from './DetailTable';
import { ShareFigure } from './DetailTables';

const SOURCES = ['ATT', 'Ace', 'Blk', 'Err'] as const;
const TEAMS = ['own', 'opponent'] as const;
const count = (value: number): Cell => (value ? { value } : { value: '·', tone: 'mute' });

export function DetailOverview({
  state,
  set,
  team,
  data,
}: {
  state: GameState;
  set: number | null;
  team: TeamSide;
  data: DetailData;
}) {
  const sets = setRows(state, set);
  const sum = (values: number[][]) => SOURCES.map((_, i) => values.reduce((total, row) => total + row[i], 0));
  const score = (own: number, opponent: number) => ({ value: `${own}:${opponent}` });
  return (
    <>
      <div className="flex flex-wrap gap-x-4 gap-y-3 sm:gap-x-10">
        <ShareFigure label="Side-out" value={data.sideOut} />
        <ShareFigure label="FBSO" value={data.firstBall} />
        <ShareFigure label="Break" value={data.breakPoint} />
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
          <PointsDistribution compact result={pointDistribution(state, set)} />
        </div>
        <div className="min-w-0 max-w-full">
          <DetailTable
            team={team}
            head="Set"
            columns={[
              ...['8', '16', '21', 'Final'].map((label) => ({ id: label, label })),
              ...TEAMS.flatMap((side) =>
                SOURCES.map((label, i) => ({ id: `${side}-${label}`, label, group: i === 0, tone: side })),
              ),
            ]}
            rows={sets.map((row) => ({
              id: String(row.set),
              label: row.set,
              cells: [
                ...row.stages.map((stage): Cell => ({
                  value: stage ? `${stage.own}:${stage.opponent}` : '·',
                  tone: 'mute',
                })),
                score(row.score.own, row.score.opponent),
                ...[...row.own, ...row.opponent].map(count),
              ],
            }))}
            total={
              sets.length > 1
                ? {
                    id: 'all',
                    label: t('All'),
                    cells: [
                      ...['8', '16', '21'].map((): Cell => ({ value: '' })),
                      score(
                        sets.reduce((total, row) => total + row.score.own, 0),
                        sets.reduce((total, row) => total + row.score.opponent, 0),
                      ),
                      ...TEAMS.flatMap((side) => sum(sets.map((row) => row[side]))).map(count),
                    ],
                  }
                : undefined
            }
          />
        </div>
      </div>
    </>
  );
}
