import { sectionTitle, tableScroll } from '../../shared/ui/statisticsStyles';
import { iconButton } from '../../shared/ui/buttonStyles';
import { GripVertical } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import type { SetHint } from '../../domain/analysis/setDistribution';
import { t } from '../../shared/i18n/i18n';
import { formatPercent as pct } from '../../shared/ui/formatPercent';
import { type Bar, type QuickData } from './quickData';
import { catRole, lowSample } from '../../domain/analysis/analysisRules';

type Team = 'own' | 'opponent' | 'both';
const TITLE: Record<Team, string> = { own: 'text-primary', opponent: 'text-secondary', both: 'text-ink' };
const FILL = { own: 'bg-primary', opponent: 'bg-secondary' } as const;
const TOP = 5;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const tone = (value: number | null, sample: number, good: number, bad: number) =>
  value === null || lowSample(sample) ? 'text-mute' : value >= good ? 'text-good' : value < bad ? 'text-bad' : '';

const DRAG = { source: 'opacity-35', target: 'outline-2 outline-ink' } as const;

export function Block({
  id,
  title,
  team,
  scope,
  span = '',
  onDetail,
  handle,
  drag,
  children,
}: {
  id: string;
  title: string;
  team: Team;
  scope?: string;
  span?: string;
  onDetail: () => void;
  handle?: ComponentProps<'button'>; // set while the blocks can be moved
  drag?: 'source' | 'target';
  children: ReactNode;
}) {
  const heading = `block-${id}`;
  return (
    <section
      aria-labelledby={heading}
      data-block={id}
      className={`@container min-w-0 flex flex-col gap-1.5 rounded-xl border border-line bg-surface px-4 pt-2.5 pb-3 @2xl/quick:min-h-74 ${span} ${drag ? DRAG[drag] : ''}`}
    >
      <div className="flex flex-wrap items-center gap-x-2.5">
        <h2 id={heading} className={`${sectionTitle} ${TITLE[team]}`}>
          {t(title)}
        </h2>
        {scope && <span className="font-display text-detail font-bold uppercase text-mute">{scope}</span>}
        {handle ? (
          <button
            type="button"
            {...handle}
            data-move={id}
            aria-label={t('{title}: move', { title: t(title) })}
            className={`${iconButton} ml-auto cursor-grab touch-none text-ink`}
          >
            <GripVertical className="size-5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onDetail}
            aria-label={t('{title}: open detail', { title: t(title) })}
            className="ml-auto min-h-control shrink-0 px-1 font-display text-sm font-bold text-mute"
          >
            {t('Detail')} ›
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

type OnPlayer = (id: string, team: 'own' | 'opponent') => void;
/** Tapping a name opens Detail with her marked. */
const Name = ({ onPick, children }: { onPick?: () => void; children: ReactNode }) =>
  onPick ? (
    <button type="button" data-player onClick={onPick} className="min-h-6 max-w-full truncate text-left">
      {children}
    </button>
  ) : (
    children
  );

const Empty = () => <p className="text-mute">–</p>;

function Bars({
  rows,
  unit,
  team,
  max = 1,
  person = team,
  onPlayer,
}: {
  rows: readonly Bar[];
  unit: string;
  team: 'own' | 'opponent';
  max?: number;
  person?: 'own' | 'opponent'; // whose players the rows are
  onPlayer?: OnPlayer;
}) {
  if (!rows.length) return <Empty />;
  return (
    <table className="w-full border-collapse font-display font-bold tabular-nums">
      <thead className="text-detail text-mute">
        <tr>
          <th className="sr-only" scope="col">
            {t('Player')}
          </th>
          <td />
          <th scope="col" className="w-15 text-right">
            {t(unit)}
          </th>
          <th scope="col" className="w-10 text-right">
            #
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, TOP).map((row) => (
          <tr key={row.id} className="h-8 text-lg leading-none">
            <th scope="row" className="max-w-28 truncate pr-2 text-left">
              <Name onPick={onPlayer && (() => onPlayer(row.id, person))}>
                <span className={row.role ? '' : 'text-secondary'}>{row.name}</span>
                {row.role && <span className="ml-1 text-sm text-mute">{t(row.role)}</span>}
              </Name>
            </th>
            <td className="w-1/2">
              <div className="h-3.5 rounded-sm bg-card">
                <div
                  className={`h-full rounded-sm ${FILL[team]}`}
                  style={{ width: `${Math.max(0, Math.min(1, (row.value ?? 0) / max)) * 100}%` }}
                />
              </div>
            </td>
            <td className={`pl-2 text-right ${lowSample(row.sample) ? 'text-mute' : ''}`}>{pct(row.value)}</td>
            <td className="pl-3 text-right text-base text-mute">{row.sample}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Figure({ value, label, large }: { value: ReactNode; label: string; large?: boolean }) {
  return (
    <div className="whitespace-nowrap font-display font-bold tabular-nums">
      <span className={`leading-none ${large ? 'text-4xl' : 'text-2xl'}`}>{value}</span>{' '}
      <span className="text-sm text-mute">{t(label)}</span>
    </div>
  );
}
const Figures = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">{children}</div>
);

export const Hitting = ({ rows, onPlayer }: { rows: QuickData['hitting']; onPlayer?: OnPlayer }) => (
  <Bars
    onPlayer={onPlayer}
    rows={rows}
    unit="Eff"
    team="own"
    max={Math.max(0.01, ...rows.slice(0, TOP).map((row) => row.value ?? 0))}
  />
);

export const Serving = ({ data, onPlayer }: { data: QuickData['serving']; onPlayer?: OnPlayer }) => (
  <>
    <Figures>
      <Figure large value={pct(data.positive)} label="positive" />
      <Figure value={data.aces} label={data.aces === 1 ? 'ace' : 'aces'} />
      <Figure value={data.errors} label={data.errors === 1 ? 'error' : 'errors'} />
    </Figures>
    <Bars rows={data.rows} unit="Pos" team="opponent" person={data.their ? 'opponent' : 'own'} onPlayer={onPlayer} />
  </>
);

export const Reception = ({ data, onPlayer }: { data: QuickData['reception']; onPlayer?: OnPlayer }) => (
  <>
    <Figures>
      <Figure large value={pct(data.positive)} label="positive" />
      <Figure value={pct(data.perfect)} label="perfect" />
    </Figures>
    <Bars rows={data.rows} unit="Pos" team="own" onPlayer={onPlayer} />
  </>
);

function HintLine({ quality, hint }: { quality: string; hint: SetHint | null }) {
  return (
    <div
      className="flex min-h-9 flex-wrap items-center gap-x-2.5 font-display font-bold tabular-nums"
      data-hint={quality}
    >
      <span className="w-8 text-lg text-mute">{quality}</span>
      {hint ? (
        <>
          <span className="text-3xl leading-none text-secondary">{hint.id}</span>
          <span className="text-3xl leading-none">{pct(hint.count / hint.total)}</span>
          <span className="text-sm text-mute">
            {t(hint.scope === 'rotation' ? '{n} of {m} in this rotation' : '{n} of {m}, all rotations', {
              n: hint.count,
              m: hint.total,
            })}
          </span>
        </>
      ) : (
        <span className="text-mute">{t('No clear favorite')}</span>
      )}
    </div>
  );
}

export const SetterDistribution = ({ data, onPlayer }: { data: QuickData['setter']; onPlayer?: OnPlayer }) => (
  <>
    {data.live && <HintLine quality="# +" hint={data.good} />}
    <HintLine quality="!" hint={data.ok} />
    <div className="border-t border-line pt-1.5">
      <p className="font-display text-sm font-bold text-mute">{t('All rotations, # +')}</p>
      {data.shares.length ? (
        data.shares.slice(0, TOP).map((row) => (
          <div
            key={row.id}
            className="flex h-6 items-center gap-2 font-display text-lg leading-none font-bold tabular-nums"
          >
            <span className="w-18 shrink-0">
              <Name onPick={onPlayer && (() => onPlayer(row.id, 'opponent'))}>
                {row.id} <span className="text-sm text-mute">{row.cat && t(catRole(row.cat)!)}</span>
              </Name>
            </span>
            <div className="h-3.5 min-w-0 flex-1 rounded-sm bg-card">
              <div
                className="h-full rounded-sm bg-secondary"
                style={{ width: `${(row.count / data.shares[0].count) * 100}%` }}
              />
            </div>
            <span className="w-12 shrink-0 text-right">{pct(row.share)}</span>
            <span className="w-7 shrink-0 text-right text-base text-mute">{row.count}</span>
          </div>
        ))
      ) : (
        <Empty />
      )}
    </div>
  </>
);

type CellValue = ReactNode | { value: ReactNode; color: string };
const isToned = (cell: CellValue): cell is { value: ReactNode; color: string } =>
  !!cell && typeof cell === 'object' && 'color' in cell;

type NumberRow = { id: string; label: ReactNode; cells: CellValue[] };
export function NumberTable({ head, rows, total }: { head: string[]; rows: NumberRow[]; total?: NumberRow }) {
  if (!rows.length) return <Empty />;
  return (
    <div className={tableScroll}>
      <table className="border-separate border-spacing-0 font-display text-lg font-semibold tabular-nums">
        <thead className="text-detail font-bold uppercase text-mute">
          <tr>
            {head.map((label, i) => (
              <th
                key={label}
                scope="col"
                className={`h-6 border-b border-line px-2.5 whitespace-nowrap ${i ? 'text-right' : 'border-r-2 border-r-line-strong pl-0 text-left'}`}
              >
                {t(label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows, ...(total ? [total] : [])].map(({ id, label, cells }) => (
            <tr key={id} className={id === total?.id ? '*:border-t-2 *:border-t-secondary uppercase' : ''}>
              <th
                scope="row"
                className="h-7 border-b border-r-2 border-line border-r-line-strong pr-2.5 text-left font-bold whitespace-nowrap"
              >
                {label}
              </th>
              {cells.map((cell, i) => (
                <td
                  key={head[i + 1]}
                  className={`h-7 border-b border-line px-2.5 text-right ${isToned(cell) ? cell.color : ''}`}
                >
                  {isToned(cell) ? cell.value : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Rotations({ rows, brief = false }: { rows: QuickData['rotations']; brief?: boolean }) {
  return (
    <NumberTable
      head={['Rot', 'Points', '+/−', ...(brief ? [] : ['SO', 'Break'])]}
      rows={rows.map((row) => {
        const difference = 2 * row.won - row.total;
        return {
          id: String(row.rotation),
          label: `R${row.rotation}`,
          cells: [
            `${row.won}:${row.total - row.won}`,
            { value: signed(difference), color: difference > 0 ? 'text-good' : difference < 0 ? 'text-bad' : '' },
            ...(brief ? [] : [row.so, row.bp].map(({ won, total }) => pct(total ? won / total : null))),
          ],
        };
      })}
    />
  );
}

export const SettingEfficiency = ({ rows, onPlayer }: { rows: QuickData['setters']; onPlayer?: OnPlayer }) => (
  <NumberTable
    head={['Setter', '# +', 'Assists', 'Eff']}
    rows={rows.map((row) => ({
      id: row.id,
      label: <Name onPick={onPlayer && (() => onPlayer(row.id, 'own'))}>{row.name}</Name>,
      cells: [row.att, row.assists, { value: pct(row.eff), color: tone(row.eff, row.att, 0.25, 0) }],
    }))}
  />
);

const attackCells = (row: Pick<QuickData['theirs'][number], 'total' | 'kills' | 'errors' | 'blocked'>) => {
  const negative = row.errors + row.blocked;
  const efficiency = (row.kills - negative) / row.total;
  return [row.total, row.kills, negative, { value: pct(efficiency), color: tone(efficiency, row.total, 0.25, 0) }];
};

export function TheirAttack({ rows, onPlayer }: { rows: QuickData['theirs']; onPlayer?: OnPlayer }) {
  const sum = (key: 'total' | 'kills' | 'errors' | 'blocked') => rows.reduce((n, row) => n + row[key], 0);
  const team = { total: sum('total'), kills: sum('kills'), errors: sum('errors'), blocked: sum('blocked') };
  return (
    <NumberTable
      head={['Player', '#', 'K', 'Err', 'Eff']}
      rows={rows.map((row) => ({
        id: row.id,
        label: row.id ? (
          <Name onPick={onPlayer && (() => onPlayer(row.id, 'opponent'))}>
            {row.id} <span className="text-sm text-mute">{row.cat && t(catRole(row.cat)!)}</span>
          </Name>
        ) : (
          <span className="text-mute">{t('Attacker unknown')}</span>
        ),
        cells: attackCells(row),
      }))}
      total={{ id: 'team', label: t('Team'), cells: attackCells(team) }}
    />
  );
}

export const ByPosition = ({ rows }: { rows: QuickData['positions'] }) => (
  <div className="font-display text-lg font-bold tabular-nums">
    {rows.map(({ position, own, opponent }) => (
      <div key={position} className="flex h-10 items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {pct(own)}
          <div className="h-4.5 rounded-sm bg-primary" style={{ width: `${Math.max(0, own ?? 0) * 70}%` }} />
        </div>
        <span className="w-12 shrink-0 text-center text-base text-mute">{t(position)}</span>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="h-4.5 rounded-sm bg-secondary" style={{ width: `${Math.max(0, opponent ?? 0) * 70}%` }} />
          {pct(opponent)}
        </div>
      </div>
    ))}
  </div>
);

export function TeamPerformance({ data }: { data: QuickData }) {
  const { so, bp } = data.phases;
  const kills = data.attack?.att ? data.attack.kills / data.attack.att : null;
  return (
    <dl className="grid grid-cols-2 gap-4 font-display font-bold tabular-nums">
      {(
        [
          ['Side-out', pct(so.total ? so.won / so.total : null)],
          ['Break points', pct(bp.total ? bp.won / bp.total : null)],
          ['Attack efficiency', pct(data.attack?.eff ?? null)],
          ['Kill rate', pct(kills)],
        ] as const
      ).map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-mute">{t(label)}</dt>
          <dd className="text-2xl leading-tight">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
