import { compactMetric, tableRow } from '../../shared/ui/statisticsStyles';
import type { ReactNode } from 'react';
import { formatPercent as pct } from '../../shared/ui/formatPercent';
import { N_MIN, type EffLine } from '../../application/analysis/alerts';
import type { attackBreakdown, passRows, serveRows, setterRows, winLoss } from '../../application/analysis/analysis';
import { t } from '../../shared/i18n/i18n';
import type { GameState } from '../../contracts/match';
import type { Player } from '../../contracts/lineup';

// IDS-162: shared by Quick Analysis and the set preparation, so both show the same figures.
const share = (count: number, total: number) => (total ? count / total : null);
const tone = (value: number | null) => (value === null || value === 0 ? '' : value < 0 ? 'text-bad' : 'text-good');
const attackTone = (line?: EffLine) => {
  if (!line || line.eff === null) return 'text-mute';
  const value = line.eff;
  return `${value >= 0.25 ? 'text-good' : value < 0 ? 'text-bad' : ''} ${line.att < N_MIN ? 'opacity-55' : ''}`;
};
const caption = 'font-display text-sm font-bold tracking-label-wide uppercase';
export const groupHeading = 'font-display text-base font-bold tracking-label-wide uppercase';
const playerGrid = '@2xl:grid-cols-[minmax(7rem,2fr)_repeat(10,minmax(0,1fr))] @2xl:gap-x-3';
const playerDivider =
  '@2xl:relative @2xl:before:absolute @2xl:before:inset-y-0 @2xl:before:-left-1.5 @2xl:before:w-0.5 @2xl:before:-translate-x-1/2 @2xl:before:bg-ink/25 @2xl:before:pointer-events-none';
const columnTone = (label: string) =>
  label === 'K' || label === 'Pos' ? 'text-good' : label === 'Err' || label === 'Neg' ? 'text-bad' : 'text-mute';
const groups = [
  { title: 'Attack', columns: ['Eff', 'K', 'Err', 'N', 'TOT'], layout: 'grid-cols-5 @2xl:col-span-5' },
  { title: 'Reception', columns: ['Pos', 'Neg'], layout: 'grid-cols-2 @2xl:col-span-2' },
  { title: 'Serve', columns: ['Pos', 'Neg'], layout: 'grid-cols-2 @2xl:col-span-2' },
] as const;
type Cell = { value: ReactNode; sample?: number; color?: string };

function PlayerCells({ group, cells }: { group: (typeof groups)[number]; cells: Cell[] }) {
  return (
    <div
      role="presentation"
      className={`grid content-start gap-x-1 border-t border-ink/25 pt-1 @2xl:contents ${group.layout}`}
    >
      <span className={`${groupHeading} col-span-full mb-1 @2xl:hidden`}>{t(group.title)}</span>
      {group.columns.map((column, i) => {
        const { value, sample, color } = cells[i];
        return (
          <div
            role="cell"
            key={column}
            className={`min-w-0 px-1 @2xl:@max-3xl:px-0 text-center ${compactMetric} ${i === 0 ? playerDivider : ''} ${color ?? ''}`}
          >
            <div className={`${caption} ${columnTone(column)} @2xl:hidden`}>{t(column)}</div>
            {value}
            {sample !== undefined && <span className="block text-sm leading-tight text-mute">N={sample}</span>}
          </div>
        );
      })}
    </div>
  );
}

type OnPlayer = (id: string) => void;
type IdentityProps = { id?: string; number: string; name: string; onPlayer?: OnPlayer };
function PlayerIdentity({ id, number, name, onPlayer }: IdentityProps) {
  const onClick = id && onPlayer ? () => onPlayer(id) : undefined;
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      {...(onClick && { type: 'button', onClick })}
      className={`inline-grid max-w-full grid-cols-[minmax(3ch,auto)_minmax(0,1fr)] items-baseline gap-2 ${onClick ? 'text-left uppercase' : ''}`}
      title={[number && `#${number}`, name].filter(Boolean).join(' ')}
    >
      <span className="font-display font-bold tabular-nums text-primary">{number && `#${number}`}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
    </Tag>
  );
}

function playerIdentity(player: Player, index: number) {
  const number = player.number.trim();
  return { number, name: player.name.trim() || (number ? '' : t('Player {n}', { n: player.slot ?? index + 1 })) };
}

function receptionCell(count: number, total: number, color: string): Cell {
  const value = pct(share(count, total));
  return { value, color: value === '0%' || total === 0 ? 'text-mute' : color };
}

type PlayerTableProps = {
  gameState: GameState;
  attacks: ReturnType<typeof attackBreakdown>;
  passes: ReturnType<typeof passRows>;
  serves: ReturnType<typeof serveRows>;
  setters: ReturnType<typeof setterRows>;
  balance: ReturnType<typeof winLoss>;
  onPlayer?: OnPlayer;
  notes?: boolean; // IDS-213: Quick shows the full list and keeps the explanation for screen readers only
};

export function SetterEfficiency({ gameState, setters }: Pick<PlayerTableProps, 'gameState' | 'setters'>) {
  return setters.length ? (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-baseline gap-x-2 gap-y-2 font-display tabular-nums">
      <span className={`${caption} text-mute`}>{t('Player')}</span>
      <span className={`${caption} text-right text-mute`}>{t('Eff')}</span>
      <span className={`${caption} text-right text-mute`}>{t('Att')}</span>
      <span className={`${caption} text-right text-mute`}>{t('Assists')}</span>
      {setters.map((row) => {
        const index = gameState.players.findIndex((player) => player.id === row.id);
        const identity = index >= 0 ? playerIdentity(gameState.players[index], index) : { name: row.name, number: '' };
        return (
          <div key={row.id} className="contents">
            <span className="min-w-0 text-lg font-bold">
              <PlayerIdentity {...identity} />
            </span>
            <span className={`text-right text-lg font-bold ${tone(row.eff)}`}>{pct(row.eff)}</span>
            <span className="text-right text-lg">{row.att}</span>
            <span className="text-right text-lg">{row.assists}</span>
          </div>
        );
      })}
    </div>
  ) : (
    <p className="text-mute">–</p>
  );
}

export function PlayerTable({
  gameState,
  attacks,
  passes,
  serves,
  setters,
  balance,
  onPlayer,
  notes = true,
}: PlayerTableProps) {
  const players = gameState.players.flatMap((player, index) => {
    const a = attacks.find((row) => row.id === player.id);
    const p = passes.find((row) => row.id === player.id);
    const s = serves.find((row) => row.id === player.id);
    const setter = setters.find((row) => row.id === player.id);
    return a || p || s || setter || balance[player.id] !== undefined
      ? [{ id: player.id, ...playerIdentity(player, index), a, p, s }]
      : [];
  });
  return (
    <>
      {players.length ? (
        <div
          role="region"
          className={notes ? 'max-h-144 overflow-y-auto' : ''}
          tabIndex={notes ? 0 : undefined}
          aria-label={t('Players')}
        >
          <div role="table" aria-label={t('Players')}>
            <div role="rowgroup" className="sticky top-0 z-10 hidden bg-background @2xl:block">
              <div role="row" className={`grid ${playerGrid} text-center`}>
                {groups.map((group, i) => (
                  <div
                    role="columnheader"
                    aria-colspan={group.columns.length}
                    key={group.title}
                    className={`${groupHeading} ${playerDivider} text-ink ${i === 0 ? '@2xl:col-start-3' : ''} ${group.layout}`}
                  >
                    {t(group.title)}
                  </div>
                ))}
              </div>
              <div role="row" className={`grid ${playerGrid} text-center`}>
                <span role="columnheader" className={`${caption} text-left text-mute`}>
                  {t('Player')}
                </span>
                <span
                  role="columnheader"
                  className={`${caption} no-underline text-mute`}
                  aria-describedby="quick-action-balance"
                >
                  W–L
                </span>
                {groups.map((group) =>
                  group.columns.map((label, index) => (
                    <span
                      role="columnheader"
                      key={`${group.title}-${label}`}
                      className={`${caption} ${columnTone(label)} [overflow-wrap:anywhere] ${index === 0 ? playerDivider : ''}`}
                      title={label === 'N' ? t('N = in play + recycle. TOT = all attacks.') : undefined}
                    >
                      {t(label)}
                    </span>
                  )),
                )}
              </div>
            </div>
            <div role="rowgroup">
              {players.map(({ id, name, number, a, p, s }) => (
                <div
                  role="row"
                  key={id}
                  className={`grid grid-cols-2 items-start gap-y-2 py-2 ${tableRow} @2xl:items-stretch @2xl:gap-y-0 @2xl:py-1 ${playerGrid}`}
                >
                  <span role="rowheader" className="min-w-0 font-display text-lg font-bold uppercase">
                    <PlayerIdentity number={number} name={name} id={id} onPlayer={onPlayer} />
                  </span>
                  <div role="cell" className="text-right @2xl:text-center" aria-describedby="quick-action-balance">
                    <span className={`${caption} mr-2 text-mute @2xl:hidden`}>W–L</span>
                    <span
                      data-wl={balance[id] ?? 0}
                      className={`${compactMetric} ${tone(balance[id] ?? null) || 'text-mute'}`}
                    >
                      {balance[id] > 0 ? `+${balance[id]}` : balance[id] < 0 ? `−${-balance[id]}` : '±0'}
                    </span>
                  </div>
                  <div role="presentation" className="col-span-2 grid gap-2 @2xl:contents">
                    <PlayerCells
                      group={groups[0]}
                      cells={[
                        { value: pct(a?.line.eff ?? null), color: attackTone(a?.line) },
                        { value: a?.line.kills ?? '–', color: a?.line.kills ? 'text-good' : 'text-mute' },
                        { value: a?.line.neg ?? '–', color: a?.line.neg ? 'text-bad' : 'text-mute' },
                        { value: a ? a.counts.play + a.counts.rec : '–', color: 'text-mute' },
                        { value: a?.line.att ?? '–' },
                      ]}
                    />
                    <div role="presentation" className="grid grid-cols-2 gap-2 @2xl:contents">
                      <PlayerCells
                        group={groups[1]}
                        cells={[
                          {
                            ...receptionCell(p ? p.counts['#'] + p.counts['+'] : 0, p?.n ?? 0, 'text-good'),
                            sample: p?.n,
                          },
                          receptionCell(p ? p.counts['='] + p.counts['/'] + p.counts['-'] : 0, p?.n ?? 0, 'text-bad'),
                        ]}
                      />
                      <PlayerCells
                        group={groups[2]}
                        cells={[
                          {
                            value: pct(s ? (s.counts['#'] + s.counts['/'] + s.counts['+']) / s.n : null),
                            sample: s?.n,
                            color: s ? 'text-good' : 'text-mute',
                          },
                          {
                            value: pct(s ? (s.counts['='] + s.counts['-']) / s.n : null),
                            color: s ? 'text-bad' : 'text-mute',
                          },
                        ]}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-mute">–</p>
      )}
      <div className={notes ? 'space-y-1 text-sm text-mute' : 'sr-only'}>
        <p id="quick-action-balance">
          W–L · {t('Action balance: kills and aces minus direct errors and blocked attacks.')}
        </p>
        <p>
          {t('N = in play + recycle. TOT = all attacks.')} {t('Attack errors include blocks.')}
        </p>
      </div>
    </>
  );
}
