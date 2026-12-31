import { tableScroll } from '../../shared/ui/statisticsStyles';
import type { ReactNode } from 'react';
import { t } from '../../shared/i18n/i18n';
import type { TeamSide } from '../../contracts/lineup';
import type { Person } from './detailData';

export type Tone = 'good' | 'bad' | 'mute' | 'own' | 'opponent' | '';
const TONE: Record<Tone, string> = {
  good: 'text-good',
  bad: 'text-bad',
  mute: 'text-mute',
  own: 'text-primary',
  opponent: 'text-secondary',
  '': '',
};
export interface Cell {
  value: ReactNode;
  sample?: number; // small number behind the value
  tone?: Tone;
  fill?: number; // 0 to 1, how strong the team color shows behind the value
}
export interface Column {
  id: string;
  label: string;
  group?: boolean; // a line in front of the column
  tone?: Tone;
}
export interface Row {
  id: string;
  label: ReactNode;
  cells: Cell[];
  marked?: boolean;
}

const TEAM = {
  own: { text: 'text-primary', total: '*:border-t-primary', marked: 'bg-marked-own' },
  opponent: { text: 'text-secondary', total: '*:border-t-secondary', marked: 'bg-marked-opponent' },
} as const;
const tint = (team: TeamSide, fill: number) =>
  `color-mix(in srgb, var(--color-${team === 'own' ? 'primary' : 'secondary'}) ${Math.round(fill * 60)}%, transparent)`;
const line = (column: Column) => (column.group ? 'border-l-2 border-l-line-strong' : '');

/** As wide as its content. The first column stays in place when the rest scrolls. */
export function DetailTable({
  team,
  head,
  columns,
  rows,
  total,
}: {
  team: TeamSide;
  head: string;
  columns: Column[];
  rows: Row[];
  total?: Row;
}) {
  if (!rows.length) return <p className="text-mute">–</p>;
  return (
    <div className={tableScroll}>
      <table className="border-separate border-spacing-0 font-display text-lg font-semibold tabular-nums">
        <thead className="text-detail font-bold uppercase text-mute">
          <tr className="bg-surface">
            <th
              scope="col"
              className="sticky left-0 z-1 h-7 border-r-2 border-b border-line border-r-line-strong bg-inherit pr-3 text-left"
            >
              {t(head)}
            </th>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={`border-b border-line px-2.5 text-right whitespace-nowrap ${line(column)} ${TONE[column.tone ?? '']}`}
              >
                {t(column.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows, ...(total ? [total] : [])].map((row) => (
            <tr
              key={row.id}
              data-row={row.id}
              data-marked={row.marked ? '' : undefined}
              className={`${row.marked ? TEAM[team].marked : 'bg-surface'} ${row === total ? `font-bold *:border-t-2 ${TEAM[team].total}` : ''}`}
            >
              <th
                scope="row"
                className="sticky left-0 z-1 h-8.5 border-r-2 border-b border-line border-r-line-strong bg-inherit pr-3 text-left font-bold whitespace-nowrap"
              >
                {row.label}
              </th>
              {columns.map((column, i) => {
                const { value, sample, tone = '', fill } = row.cells[i];
                return (
                  <td
                    key={column.id}
                    style={fill ? { backgroundColor: tint(team, fill) } : undefined}
                    className={`border-b border-line px-2.5 text-right whitespace-nowrap ${line(column)} ${TONE[tone]}`}
                  >
                    {value}
                    {sample !== undefined && <span className="ml-1 text-sm text-mute">{sample}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Number, name and position. Tapping her marks her in every table. */
export function PersonLabel({ person, team, onPick }: { person: Person; team: TeamSide; onPick: () => void }) {
  if (!person.number && !person.name) return <span className="text-mute">{t('Unknown')}</span>;
  return (
    <button type="button" onClick={onPick} className="flex min-h-8.5 items-center gap-1.5">
      <span className={`min-w-6.5 text-left ${TEAM[team].text}`}>{person.number}</span>
      {person.name}
      {person.role && <span className="text-sm text-mute">{t(person.role)}</span>}
    </button>
  );
}
