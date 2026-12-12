import { useMemo, type ReactNode } from 'react';
import { attackBreakdown, attackByPhase, passRows, serveRows, setterRows, winLoss } from './analysis';
import { N_MIN, type EffLine } from './alerts';
import { t } from './i18n';
import AnalysisHeader from './AnalysisHeader';
import { LayoutControls, LayoutSlot, useAnalysisLayout } from './AnalysisLayout';
import PointHistory from './PointHistory';
import PointsDistribution from './PointsDistribution';
import { analysisSets, quickPoints, rotationExtremes, type QuickRotation, type RotationPhase } from './quickAnalysis';
import type { GameState, Player } from './types';

type Props = {
  gameState: GameState;
  setFilter: number | null;
  onSetFilter: (set: number | null) => void;
  selector?: ReactNode;
  completedSet: number | null;
};

const pct = (value: number | null) => value === null ? '–' : `${Math.round(value * 100)}%`.replace('-', '−');
const share = (count: number, total: number) => total ? count / total : null;
const tone = (value: number | null) => value === null || value === 0 ? '' : value < 0 ? 'text-bad' : 'text-good';
const attackTone = (line?: EffLine) => {
  if (!line || line.eff === null) return 'text-mute';
  const value = line.eff;
  return `${value >= 0.25 ? 'text-good' : value < 0 ? 'text-bad' : ''} ${line.att < N_MIN ? 'opacity-55' : ''}`;
};
const caption = 'font-display text-sm font-bold tracking-[0.08em] uppercase';
const groupHeading = 'font-display text-base font-bold tracking-[0.08em] uppercase';
const playerGrid = '@2xl:grid-cols-[minmax(7rem,2fr)_repeat(10,minmax(0,1fr))] @2xl:gap-x-3';
const playerDivider = '@2xl:relative @2xl:before:absolute @2xl:before:inset-y-0 @2xl:before:-left-1.5 @2xl:before:w-0.5 @2xl:before:-translate-x-1/2 @2xl:before:bg-ink/25 @2xl:before:pointer-events-none';
const teamDivider = 'relative before:absolute before:inset-y-0 before:-left-3 before:w-0.5 before:-translate-x-1/2 before:bg-ink/25 before:pointer-events-none';
const columnTone = (label: string) => label === 'K' || label === 'Pos' ? 'text-good'
  : label === 'Err' || label === 'Neg' ? 'text-bad' : 'text-mute';
const defaultOrder = ['history', 'team', 'rotation', 'points', 'first', 'setter', 'players'] as const;
const defaultWide = { history: true, team: true, players: true };
const defaultPlacement: Record<typeof defaultOrder[number], string> = {
  history: 'col-span-full',
  team: 'col-span-full',
  rotation: 'md:col-start-1 md:row-start-3 md:row-span-2',
  points: 'self-start md:col-span-2 md:row-start-5 lg:col-start-2 lg:col-span-1 lg:row-start-3 lg:row-span-2',
  first: 'md:col-start-2 md:row-start-3 lg:col-start-3',
  setter: 'md:col-start-2 md:row-start-4 lg:col-start-3',
  players: 'col-span-full',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 flex flex-col gap-4">
      <h2 className="font-display text-lg font-bold tracking-[0.14em] uppercase [overflow-wrap:anywhere]">{t(title)}</h2>
      {children}
    </section>
  );
}

function Rate({ label, shortLabel, value, sample, color = '', labelColor = 'text-mute' }: {
  label: string; shortLabel?: string; value: string; sample?: string; color?: string; labelColor?: string;
}) {
  return (
    <div className="min-w-0">
      <div className={`${caption} ${labelColor} [overflow-wrap:break-word]`}>{shortLabel
        ? <abbr className="no-underline" title={t(label)} aria-label={t(label)}>{t(shortLabel)}</abbr>
        : t(label)}</div>
      <span className={`font-display text-xl font-bold tabular-nums ${color}`}>{value}</span>
      {sample && <span className="ml-1 inline-block font-display text-sm text-mute tabular-nums">{sample}</span>}
    </div>
  );
}

function RateCount({ label, shortLabel, count, total, labelColor, muteZero = false }: {
  label: string; shortLabel?: string; count: number; total: number; labelColor?: string; muteZero?: boolean;
}) {
  const value = pct(share(count, total));
  return <Rate label={label} shortLabel={shortLabel} value={value} color={muteZero && value === '0%' ? 'text-mute' : undefined}
    sample={total ? `${count}/${total}` : undefined} labelColor={labelColor} />;
}

function Efficiency({ line, showSample = true }: { line?: EffLine; showSample?: boolean }) {
  return <Rate label="Eff" value={pct(line?.eff ?? null)} color={attackTone(line)}
    sample={showSample && line?.att ? `(${line.kills}−${line.neg})/${line.att}` : undefined} />;
}

function PhaseContext({ phase, shortLabel, label }: { phase: RotationPhase; shortLabel: string; label: string }) {
  const opponents = Array.from(phase.opponents).sort(([a], [b]) => (a ?? 7) - (b ?? 7));
  return (
    <div className="font-display text-sm tabular-nums">
      <div className="font-bold text-mute">
        <abbr title={t(label)} className="no-underline">{shortLabel}</abbr>{' '}
        {phase.total ? `${pct(phase.won / phase.total)} · ${phase.won}/${phase.total}` : '–'}
      </div>
      {opponents.length > 0 && (
        <div className="flex flex-wrap gap-x-2">
          {opponents.map(([rotation, line]) => (
            <span key={rotation ?? 'unknown'}>
              <span className={rotation === null ? 'text-mute' : 'text-secondary'}>{rotation === null ? t('Not recorded') : `vs R${rotation}`}</span>
              {' '}{line.won}/{line.total}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function RotationLine({ row, tied, detailed }: { row: QuickRotation; tied: boolean; detailed: boolean }) {
  const lost = row.total - row.won;
  const difference = row.won - lost;
  const phases = (
    <div className="space-y-1">
      <PhaseContext phase={row.so} shortLabel="SO" label="Side-out" />
      <PhaseContext phase={row.bp} shortLabel="BP" label="Break points" />
    </div>
  );
  return (
    <div className="space-y-1 border-t border-ink/25 py-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2 font-display text-lg font-bold tabular-nums">
        <span className="text-primary" aria-label={t('Own rotation {n}', { n: row.rotation })}>R{row.rotation}</span>
        <span>{pct(row.won / row.total)}</span>
        <span aria-label={t('{w} won, {l} lost', { w: row.won, l: lost })}>{row.won}:{lost}</span>
        <span aria-label={t('Point difference {n}', { n: difference })}>{difference > 0 ? '+' : ''}{difference}</span>
        <span className="text-sm font-normal text-mute">N={row.total}</span>
        {tied && <span className="text-sm font-normal text-mute">{t('Tied')}</span>}
      </div>
      {detailed ? phases : (
        <details>
          <summary className="cursor-pointer font-display text-sm font-bold text-mute">{t('Opponent rotation')}</summary>
          {phases}
        </details>
      )}
      {row.unknownPhase > 0 && <p className="text-sm text-mute">{t('Unknown serve: {n}', { n: row.unknownPhase })}</p>}
    </div>
  );
}

function RotationSection({ points }: { points: ReturnType<typeof quickPoints> }) {
  const { strongest, weakest, observations, tied } = rotationExtremes(points.rotations);
  return (
    <Section title="Own rotations">
      {strongest.length ? (
        <div className="grid grid-cols-2 gap-x-5 gap-y-3">
          {[
            { title: 'Strongest', rows: strongest, color: 'text-good' },
            { title: 'Weakest', rows: weakest, color: 'text-bad' },
          ].map(({ title, rows, color }) => (
            <div key={title} className="min-w-0">
              <h3 className={`mb-1 ${groupHeading} ${color}`}>{t(title)}</h3>
              {rows.map((row, i) => <RotationLine key={row.rotation} row={row} tied={tied.has(row.rotation)} detailed={i === 0} />)}
            </div>
          ))}
        </div>
      ) : observations.length ? (
        <>
          <p className="text-sm text-mute">{t(observations.length > 1 ? 'Equal point win rates' : 'One observed rotation')}</p>
          <div className="grid grid-cols-2 gap-x-5 gap-y-3">
            {observations.map(row => <RotationLine key={row.rotation} row={row} tied={tied.has(row.rotation)} detailed={observations.length === 1} />)}
          </div>
        </>
      ) : <p className="text-sm text-mute">–</p>}
      {(points.unknownRotation > 0 || points.unknownOpponent > 0) && (
        <p className="text-sm text-mute">
          {points.unknownRotation > 0 && t('Own rotation unknown: {n}', { n: points.unknownRotation })}
          {points.unknownRotation > 0 && points.unknownOpponent > 0 && ' · '}
          {points.unknownOpponent > 0 && t('Opponent rotation unknown: {n}', { n: points.unknownOpponent })}
        </p>
      )}
    </Section>
  );
}

const groups = [
  { title: 'Attack', columns: ['Eff', 'K', 'Err', 'N', 'TOT'], layout: 'grid-cols-5 @2xl:col-span-5' },
  { title: 'Reception', columns: ['Pos', 'Neg'], layout: 'grid-cols-2 @2xl:col-span-2' },
  { title: 'Serve', columns: ['Pos', 'Neg'], layout: 'grid-cols-2 @2xl:col-span-2' },
] as const;
type Cell = { value: ReactNode; sample?: number; color?: string };

function PlayerCells({ group, cells }: { group: typeof groups[number]; cells: Cell[] }) {
  return (
    <div role="presentation" className={`grid content-start gap-x-1 border-t border-ink/25 pt-1 @2xl:contents ${group.layout}`}>
      <span className={`${groupHeading} col-span-full mb-1 @2xl:hidden`}>{t(group.title)}</span>
      {cells.map(({ value, sample, color }, i) => (
        <div role="cell" key={i} className={`min-w-0 px-1 text-center font-display text-lg tabular-nums ${i === 0 ? playerDivider : ''} ${color ?? ''}`}>
          <div className={`${caption} ${columnTone(group.columns[i])} @2xl:hidden`}>{t(group.columns[i])}</div>
          {value}
          {sample !== undefined && <span className="block text-sm leading-tight text-mute">N={sample}</span>}
        </div>
      ))}
    </div>
  );
}

function PlayerIdentity({ number, name }: { number: string; name: string }) {
  return (
    <span className="inline-grid max-w-full grid-cols-[minmax(3ch,auto)_minmax(0,1fr)] items-baseline gap-2"
      title={[number && `#${number}`, name].filter(Boolean).join(' ')}>
      <span className="font-display font-bold tabular-nums text-primary">{number && `#${number}`}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
    </span>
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

export default function QuickAnalysisView({ gameState, setFilter, onSetFilter, selector, completedSet }: Props) {
  const data = useMemo(() => ({
    points: quickPoints(gameState, setFilter),
    attacks: attackBreakdown(gameState, setFilter),
    passes: passRows(gameState, setFilter),
    serves: serveRows(gameState, setFilter),
    first: attackByPhase(gameState, setFilter, true)[0]?.byPhase,
    setters: setterRows(gameState, setFilter),
    balance: winLoss(gameState, setFilter),
  }), [gameState, setFilter]);
  const { points, first, balance } = data;
  const attack = data.attacks[0]?.line;
  const pass = data.passes[0];
  const serve = data.serves[0];
  const players = gameState.players.flatMap((player, index) => {
    const a = data.attacks.find(row => row.id === player.id);
    const p = data.passes.find(row => row.id === player.id);
    const s = data.serves.find(row => row.id === player.id);
    const setter = data.setters.find(row => row.id === player.id);
    return a || p || s || setter || balance[player.id] !== undefined
      ? [{ id: player.id, ...playerIdentity(player, index), a, p, s }]
      : [];
  });
  const sets = analysisSets(gameState);
  const historySet = setFilter ?? completedSet ?? sets[sets.length - 1];
  const layout = useAnalysisLayout('indoorstats_quick_analysis_layout', defaultOrder, defaultWide);
  const uncovered = points.distribution.find(row => row.label === 'Cause unspecified');
  const blocks = {
    history: (
      <PointHistory events={gameState.events} set={historySet} analysis
        title={setFilter === null ? t('Point history · Set {n}', { n: historySet }) : undefined} />
    ),
    team: (
      <Section title="Team performance">
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,3fr)_minmax(0,3fr)]">
          <div className="grid grid-cols-2 gap-2">
            <RateCount label="Side-out" count={points.phaseTotals.so.won} total={points.phaseTotals.so.total} />
            <RateCount label="Break points" count={points.phaseTotals.bp.won} total={points.phaseTotals.bp.total} />
          </div>
          <div className={teamDivider}>
            <h3 className={groupHeading}>{t('Attack')}</h3>
            <div className="grid grid-cols-2 gap-2">
              <Efficiency line={attack} showSample={false} />
              <RateCount label="Kill rate" shortLabel="Kill %" count={attack?.kills ?? 0} total={attack?.att ?? 0} />
            </div>
          </div>
          <div className={`col-span-2 border-t border-ink/25 pt-2 before:hidden @2xl:col-span-1 @2xl:border-t-0 @2xl:pt-0 @2xl:before:block ${teamDivider}`}>
            <h3 className={groupHeading}>{t('Reception')}</h3>
            <div className="grid grid-cols-3 gap-1">
              <RateCount label="Positive" labelColor="text-good" count={pass ? pass.counts['#'] + pass.counts['+'] : 0} total={pass?.n ?? 0} muteZero />
              <RateCount label="Perfect" labelColor="text-good" count={pass?.counts['#'] ?? 0} total={pass?.n ?? 0} muteZero />
              <RateCount label="Errors" labelColor="text-bad" count={pass?.counts['='] ?? 0} total={pass?.n ?? 0} muteZero />
            </div>
          </div>
          <div className={`col-span-2 border-t border-ink/25 pt-2 before:hidden @2xl:col-span-1 @2xl:border-t-0 @2xl:pt-0 @2xl:before:block ${teamDivider}`}>
            <h3 className={groupHeading}>{t('Serve')}</h3>
            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)] gap-1">
              <RateCount label="Pressure" count={serve ? serve.counts['#'] + serve.counts['+'] + serve.counts['/'] : 0} total={serve?.n ?? 0} />
              <Rate label="Aces" labelColor="text-good" value={String(serve?.counts['#'] ?? '–')} />
              <Rate label="Errors" labelColor="text-bad" value={String(serve?.counts['='] ?? '–')} />
            </div>
          </div>
        </div>
        {points.phaseTotals.unknown > 0 && <p className="text-sm text-mute">{t('Unknown serve: {n}', { n: points.phaseTotals.unknown })}</p>}
      </Section>
    ),
    rotation: <RotationSection points={points} />,
    points: (
      <Section title="Points distribution">
        <PointsDistribution compact rows={points.distribution.filter(row => row.label !== 'Cause unspecified').map(row => [row.label, row.own, row.opponent])} />
        {uncovered && (uncovered.own > 0 || uncovered.opponent > 0) && (
          <p className="text-sm text-mute">{t('Points with unknown cause: {own}:{opponent}', uncovered)}</p>
        )}
        {!points.scoreMatches && <p className="text-sm text-mute">{t('Recorded points differ from the score.')} ({points.totals.own}:{points.totals.opponent})</p>}
      </Section>
    ),
    first: (
      <Section title="First attack after reception">
        <div className="grid grid-cols-2 gap-3">
          {[{ label: '#/+', line: first?.in }, { label: '!/−', line: first?.out }].map(({ label, line }) => (
            <div key={label} className="min-w-0">
              <h3 className="font-display text-lg font-bold">{label}</h3>
              <div className="grid grid-cols-2 gap-1">
                <RateCount label="Kill rate" shortLabel="K%" count={line?.kills ?? 0} total={line?.att ?? 0} />
                <Efficiency line={line} />
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-mute">{t('Derived from the recorded sequence. Incomplete contexts are excluded.')}</p>
      </Section>
    ),
    setter: (
      <Section title="Net setting efficiency">
        <div className="grid items-start gap-3 @2xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
          {data.setters.length ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-baseline gap-x-2 gap-y-2 font-display tabular-nums">
              <span className={`${caption} text-mute`}>{t('Player')}</span>
              <span className={`${caption} text-right text-mute`}>{t('Eff')}</span>
              <span className={`${caption} text-right text-mute`}>{t('Att')}</span>
              <span className={`${caption} text-right text-mute`}>{t('Assists')}</span>
              {data.setters.map(row => {
                const index = gameState.players.findIndex(player => player.id === row.id);
                const identity = index >= 0 ? playerIdentity(gameState.players[index], index) : { name: row.name, number: '' };
                return <div key={row.id} className="contents">
                  <span className="min-w-0 text-lg font-bold"><PlayerIdentity {...identity} /></span>
                  <span className={`text-right text-lg font-bold ${tone(row.eff)}`}>{pct(row.eff)}</span>
                  <span className="text-right text-lg">{row.att}</span>
                  <span className="text-right text-lg">{row.assists}</span>
                </div>;
              })}
            </div>
          ) : <p className="text-mute">–</p>}
          <p className="text-sm text-mute">{t('Nominal setter · first recorded attack after #/+ reception. Assist counts kills. Eff is the net efficiency of those attacks.')}</p>
        </div>
      </Section>
    ),
    players: (
      <Section title="Players">
        {players.length ? (
          <div className="max-h-[36rem] overflow-y-auto" tabIndex={0} aria-label={t('Players')}>
            <div role="table" aria-label={t('Players')}>
              <div role="rowgroup" className="sticky top-0 z-10 hidden bg-background @2xl:block">
                <div role="row" className={`grid ${playerGrid} text-center`}>
                  {groups.map((group, i) => (
                    <div role="columnheader" aria-colspan={group.columns.length} key={group.title}
                      className={`${groupHeading} ${playerDivider} text-ink ${i === 0 ? '@2xl:col-start-3' : ''} ${group.layout}`}>{t(group.title)}</div>
                  ))}
                </div>
                <div role="row" className={`grid ${playerGrid} text-center`}>
                  <span role="columnheader" className={`${caption} text-left text-mute`}>{t('Player')}</span>
                  <abbr role="columnheader" className={`${caption} no-underline text-mute`} aria-describedby="quick-action-balance">W–L</abbr>
                  {groups.map(group => group.columns.map((label, index) => (
                    <span role="columnheader" key={`${group.title}-${label}`} className={`${caption} ${columnTone(label)} [overflow-wrap:anywhere] ${index === 0 ? playerDivider : ''}`}
                      title={label === 'N' ? t('N = in play + recycle. TOT = all attacks.') : undefined}>{t(label)}</span>
                  )))}
                </div>
              </div>
              <div role="rowgroup" className="divide-y divide-ink/25">
                {players.map(({ id, name, number, a, p, s }) => (
                  <div role="row" key={id} className={`grid grid-cols-2 items-start gap-y-2 py-2 @2xl:items-stretch @2xl:gap-y-0 @2xl:py-1 ${playerGrid}`}>
                    <span role="rowheader" className="min-w-0 font-display text-lg font-bold uppercase">
                      <PlayerIdentity number={number} name={name} />
                    </span>
                    <div role="cell" className="text-right @2xl:text-center" aria-describedby="quick-action-balance">
                      <span className={`${caption} mr-2 text-mute @2xl:hidden`}>W–L</span>
                      <span data-wl={balance[id] ?? 0} className={`font-display text-lg font-bold tabular-nums ${tone(balance[id] ?? null) || 'text-mute'}`}>
                        {balance[id] > 0 ? `+${balance[id]}` : balance[id] < 0 ? `−${-balance[id]}` : '±0'}
                      </span>
                    </div>
                    <div role="presentation" className="col-span-2 grid gap-2 @2xl:contents">
                      <PlayerCells group={groups[0]} cells={[
                        { value: pct(a?.line.eff ?? null), color: attackTone(a?.line) },
                        { value: a?.line.kills ?? '–', color: a?.line.kills ? 'text-good' : 'text-mute' },
                        { value: a?.line.neg ?? '–', color: a?.line.neg ? 'text-bad' : 'text-mute' },
                        { value: a ? a.counts.play + a.counts.rec : '–', color: 'text-mute' },
                        { value: a?.line.att ?? '–' },
                      ]} />
                      <div role="presentation" className="grid grid-cols-2 gap-2 @2xl:contents">
                        <PlayerCells group={groups[1]} cells={[
                          { ...receptionCell(p ? p.counts['#'] + p.counts['+'] : 0, p?.n ?? 0, 'text-good'), sample: p?.n },
                          receptionCell(p ? p.counts['='] + p.counts['/'] + p.counts['-'] : 0, p?.n ?? 0, 'text-bad'),
                        ]} />
                        <PlayerCells group={groups[2]} cells={[
                          { value: pct(s ? (s.counts['#'] + s.counts['/'] + s.counts['+']) / s.n : null), sample: s?.n, color: s ? 'text-good' : 'text-mute' },
                          { value: pct(s ? (s.counts['='] + s.counts['-']) / s.n : null), color: s ? 'text-bad' : 'text-mute' },
                        ]} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : <p className="text-sm text-mute">–</p>}
        <div className="space-y-1 text-sm text-mute">
          <p id="quick-action-balance">W–L · {t('Action balance: kills and aces minus direct errors and blocked attacks.')}</p>
          <p>{t('N = in play + recycle. TOT = all attacks.')} {t('Attack errors include blocks.')}</p>
        </div>
      </Section>
    ),
  };
  return (
    <div className="p-4 lg:p-7 flex flex-col gap-7 pb-16">
      <AnalysisHeader gameState={gameState} setFilter={setFilter} onSetFilter={onSetFilter}>
        <LayoutControls layout={layout} />
        {selector}
      </AnalysisHeader>
      <div className={`grid grid-cols-1 gap-5 md:grid-cols-2 ${layout.isDefault ? 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1.1fr)]' : 'items-start'}`}
        data-layout={layout.editing ? 'edit' : 'view'}>
        {layout.order.map((id, index) => (
          <LayoutSlot key={id} id={id} index={index} layout={layout}
            quickPlacement={layout.isDefault ? defaultPlacement[id] : layout.wide[id] ? 'col-span-full' : ''}>
            {blocks[id]}
          </LayoutSlot>
        ))}
      </div>
    </div>
  );
}
