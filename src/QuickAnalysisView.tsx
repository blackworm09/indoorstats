import { formatPercent as pct } from './shared/ui/formatPercent';
import { useMemo, type ReactNode } from 'react';
import { attackBreakdown, attackByPhase, passRows, serveRows, setterRows, winLoss } from './analysis';
import type { EffLine } from './alerts';
import { t } from './i18n';
import AnalysisHeader from './AnalysisHeader';
import { LayoutControls, LayoutSlot, useAnalysisLayout } from './AnalysisLayout';
import PointHistory from './PointHistory';
import PointsDistribution from './PointsDistribution';
import { pointDistribution } from './pointDistribution';
import { analysisSets, quickPoints, rotationExtremes, type QuickRotation, type RotationPhase } from './quickAnalysis';
import { PlayerTable, SetterEfficiency, attackTone, caption, groupHeading, share } from './QuickPlayerTable';
import type { GameState } from './types';

type Props = {
  gameState: GameState;
  setFilter: number | null;
  onSetFilter: (set: number | null) => void;
  selector?: ReactNode;
  completedSet: number | null;
};

const teamDivider =
  'relative before:absolute before:inset-y-0 before:-left-3 before:w-0.5 before:-translate-x-1/2 before:bg-ink/25 before:pointer-events-none';
const defaultOrder = ['history', 'team', 'rotation', 'points', 'first', 'setter', 'players'] as const;
const defaultWide = { history: true, team: true, players: true };
const defaultPlacement: Record<(typeof defaultOrder)[number], string> = {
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
      <h2 className="font-display text-lg font-bold tracking-display-wide uppercase [overflow-wrap:anywhere]">
        {t(title)}
      </h2>
      {children}
    </section>
  );
}

function Rate({
  label,
  shortLabel,
  value,
  sample,
  color = '',
  labelColor = 'text-mute',
}: {
  label: string;
  shortLabel?: string;
  value: string;
  sample?: string;
  color?: string;
  labelColor?: string;
}) {
  return (
    <div className="min-w-0">
      <div className={`${caption} ${labelColor} [overflow-wrap:break-word]`}>
        {shortLabel ? (
          <abbr className="no-underline" title={t(label)} aria-label={t(label)}>
            {t(shortLabel)}
          </abbr>
        ) : (
          t(label)
        )}
      </div>
      <span className={`font-display text-xl font-bold tabular-nums ${color}`}>{value}</span>
      {sample && <span className="ml-1 inline-block font-display text-sm text-mute tabular-nums">{sample}</span>}
    </div>
  );
}

function RateCount({
  label,
  shortLabel,
  count,
  total,
  labelColor,
  muteZero = false,
}: {
  label: string;
  shortLabel?: string;
  count: number;
  total: number;
  labelColor?: string;
  muteZero?: boolean;
}) {
  const value = pct(share(count, total));
  return (
    <Rate
      label={label}
      shortLabel={shortLabel}
      value={value}
      color={muteZero && value === '0%' ? 'text-mute' : undefined}
      sample={total ? `${count}/${total}` : undefined}
      labelColor={labelColor}
    />
  );
}

function Efficiency({ line, showSample = true }: { line?: EffLine; showSample?: boolean }) {
  return (
    <Rate
      label="Eff"
      value={pct(line?.eff ?? null)}
      color={attackTone(line)}
      sample={showSample && line?.att ? `(${line.kills}−${line.neg})/${line.att}` : undefined}
    />
  );
}

function PhaseContext({ phase, shortLabel, label }: { phase: RotationPhase; shortLabel: string; label: string }) {
  const opponents = Array.from(phase.opponents).sort(([a], [b]) => (a ?? 7) - (b ?? 7));
  return (
    <div className="font-display text-sm tabular-nums">
      <div className="font-bold text-mute">
        <abbr title={t(label)} className="no-underline">
          {shortLabel}
        </abbr>{' '}
        {phase.total ? `${pct(phase.won / phase.total)} · ${phase.won}/${phase.total}` : '–'}
      </div>
      {opponents.length > 0 && (
        <div className="flex flex-wrap gap-x-2">
          {opponents.map(([rotation, line]) => (
            <span key={rotation ?? 'unknown'}>
              <span className={rotation === null ? 'text-mute' : 'text-secondary'}>
                {rotation === null ? t('Not recorded') : `vs R${rotation}`}
              </span>{' '}
              {line.won}/{line.total}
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
        <span className="text-primary" aria-label={t('Own rotation {n}', { n: row.rotation })}>
          R{row.rotation}
        </span>
        <span>{pct(row.won / row.total)}</span>
        <span aria-label={t('{w} won, {l} lost', { w: row.won, l: lost })}>
          {row.won}:{lost}
        </span>
        <span aria-label={t('Point difference {n}', { n: difference })}>
          {difference > 0 ? '+' : ''}
          {difference}
        </span>
        <span className="text-sm font-normal text-mute">N={row.total}</span>
        {tied && <span className="text-sm font-normal text-mute">{t('Tied')}</span>}
      </div>
      {detailed ? (
        phases
      ) : (
        <details>
          <summary className="cursor-pointer font-display text-sm font-bold text-mute">
            {t('Opponent rotation')}
          </summary>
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
              {rows.map((row, i) => (
                <RotationLine key={row.rotation} row={row} tied={tied.has(row.rotation)} detailed={i === 0} />
              ))}
            </div>
          ))}
        </div>
      ) : observations.length ? (
        <>
          <p className="text-sm text-mute">
            {t(observations.length > 1 ? 'Equal point win rates' : 'One observed rotation')}
          </p>
          <div className="grid grid-cols-2 gap-x-5 gap-y-3">
            {observations.map((row) => (
              <RotationLine
                key={row.rotation}
                row={row}
                tied={tied.has(row.rotation)}
                detailed={observations.length === 1}
              />
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm text-mute">–</p>
      )}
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

export default function QuickAnalysisView({ gameState, setFilter, onSetFilter, selector, completedSet }: Props) {
  const data = useMemo(
    () => ({
      points: quickPoints(gameState, setFilter),
      distribution: pointDistribution(gameState, setFilter),
      attacks: attackBreakdown(gameState, setFilter),
      passes: passRows(gameState, setFilter),
      serves: serveRows(gameState, setFilter),
      first: attackByPhase(gameState, setFilter, true)[0]?.byPhase,
      setters: setterRows(gameState, setFilter),
      balance: winLoss(gameState, setFilter),
    }),
    [gameState, setFilter],
  );
  const { points, first } = data;
  const attack = data.attacks[0]?.line;
  const pass = data.passes[0];
  const serve = data.serves[0];
  const sets = analysisSets(gameState);
  const historySet = setFilter ?? completedSet ?? sets[sets.length - 1];
  const layout = useAnalysisLayout('indoorstats_quick_analysis_layout', defaultOrder, defaultWide);
  const blocks = {
    history: (
      <PointHistory
        events={gameState.events}
        set={historySet}
        analysis
        title={setFilter === null ? t('Point history · Set {n}', { n: historySet }) : undefined}
      />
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
          <div
            className={`col-span-2 border-t border-ink/25 pt-2 before:hidden @2xl:col-span-1 @2xl:border-t-0 @2xl:pt-0 @2xl:before:block ${teamDivider}`}
          >
            <h3 className={groupHeading}>{t('Reception')}</h3>
            <div className="grid grid-cols-3 gap-1">
              <RateCount
                label="Positive"
                labelColor="text-good"
                count={pass ? pass.counts['#'] + pass.counts['+'] : 0}
                total={pass?.n ?? 0}
                muteZero
              />
              <RateCount
                label="Perfect"
                labelColor="text-good"
                count={pass?.counts['#'] ?? 0}
                total={pass?.n ?? 0}
                muteZero
              />
              <RateCount
                label="Errors"
                labelColor="text-bad"
                count={pass?.counts['='] ?? 0}
                total={pass?.n ?? 0}
                muteZero
              />
            </div>
          </div>
          <div
            className={`col-span-2 border-t border-ink/25 pt-2 before:hidden @2xl:col-span-1 @2xl:border-t-0 @2xl:pt-0 @2xl:before:block ${teamDivider}`}
          >
            <h3 className={groupHeading}>{t('Serve')}</h3>
            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)] gap-1">
              <RateCount
                label="Pressure"
                count={serve ? serve.counts['#'] + serve.counts['+'] + serve.counts['/'] : 0}
                total={serve?.n ?? 0}
              />
              <Rate label="Aces" labelColor="text-good" value={String(serve?.counts['#'] ?? '–')} />
              <Rate label="Errors" labelColor="text-bad" value={String(serve?.counts['='] ?? '–')} />
            </div>
          </div>
        </div>
        {points.phaseTotals.unknown > 0 && (
          <p className="text-sm text-mute">{t('Unknown serve: {n}', { n: points.phaseTotals.unknown })}</p>
        )}
      </Section>
    ),
    rotation: <RotationSection points={points} />,
    points: (
      <Section title="Points distribution">
        <PointsDistribution compact result={data.distribution} />
      </Section>
    ),
    first: (
      <Section title="First attack after reception">
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: '#/+', line: first?.in },
            { label: '!/−', line: first?.out },
          ].map(({ label, line }) => (
            <div key={label} className="min-w-0">
              <h3 className="font-display text-lg font-bold">{label}</h3>
              <div className="grid grid-cols-2 gap-1">
                <RateCount label="Kill rate" shortLabel="K%" count={line?.kills ?? 0} total={line?.att ?? 0} />
                <Efficiency line={line} />
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-mute">
          {t('Derived from the recorded sequence. Incomplete contexts are excluded.')}
        </p>
      </Section>
    ),
    setter: (
      <Section title="Net setting efficiency">
        <div className="grid items-start gap-3 @2xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
          <SetterEfficiency gameState={gameState} setters={data.setters} />
          <p className="text-sm text-mute">
            {t(
              'Nominal setter · first recorded attack after #/+ reception. Assist counts kills. Eff is the net efficiency of those attacks.',
            )}
          </p>
        </div>
      </Section>
    ),
    players: (
      <Section title="Players">
        <PlayerTable
          gameState={gameState}
          attacks={data.attacks}
          passes={data.passes}
          serves={data.serves}
          setters={data.setters}
          balance={data.balance}
        />
      </Section>
    ),
  };
  return (
    <div className="p-4 lg:p-7 flex flex-col gap-7 pb-16">
      <AnalysisHeader gameState={gameState} setFilter={setFilter} onSetFilter={onSetFilter}>
        <LayoutControls layout={layout} />
        {selector}
      </AnalysisHeader>
      <div
        className={`grid grid-cols-1 gap-5 md:grid-cols-2 ${layout.isDefault ? 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1.1fr)]' : 'items-start'}`}
        data-layout={layout.editing ? 'edit' : 'view'}
      >
        {layout.order.map((id, index) => (
          <LayoutSlot
            key={id}
            id={id}
            index={index}
            layout={layout}
            quickPlacement={layout.isDefault ? defaultPlacement[id] : layout.wide[id] ? 'col-span-full' : ''}
          >
            {blocks[id]}
          </LayoutSlot>
        ))}
      </div>
    </div>
  );
}
