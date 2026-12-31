import { useMemo } from 'react';
import { attackBreakdown, passRows, serveRows, setterRows, winLoss } from '../../application/analysis/analysis';
import { t } from '../../shared/i18n/i18n';
import { opponentStartRotation, ROTATIONS } from '../../domain/lineup/opponentRotation';
import { quickPoints, type QuickRotation, type RotationPhase } from '../../domain/analysis/quickAnalysis';
import { PlayerTable, SetterEfficiency, groupHeading } from '../analysis/QuickPlayerTable';
import { inOwnRotation, rotationMarks } from '../../domain/analysis/ownRotationFilter';
import { formatPercent as pct } from '../../shared/ui/formatPercent';
import type { GameState } from '../../contracts/match';

export type TacticsFilter = { set: number | null; rotation: number | null };
const ratio = (won: number, total: number) => `${won}:${total - won}`;

function Phase({ label, title, phase }: { label: string; title: string; phase?: RotationPhase }) {
  const opponents = [...(phase?.opponents ?? [])].sort(([a], [b]) => (a ?? 7) - (b ?? 7));
  return (
    <div className="min-w-0 font-display text-sm tabular-nums">
      <div className="font-bold">
        <abbr title={t(title)} className="no-underline text-mute">
          {label}
        </abbr>{' '}
        {phase?.total ? (
          <>
            {ratio(phase.won, phase.total)} <span className="text-mute">{pct(phase.won / phase.total)}</span>
          </>
        ) : (
          '–'
        )}
      </div>
      {opponents.map(([rotation, line]) => (
        <div key={rotation ?? 'unknown'} className={rotation === null ? 'text-mute' : 'text-secondary'}>
          {rotation === null ? 'vs R?' : `vs R${rotation}`} {ratio(line.won, line.total)}
        </div>
      ))}
    </div>
  );
}

export function SetChips({
  state,
  set,
  onSet,
}: {
  state: GameState;
  set: number | null;
  onSet: (set: number | null) => void;
}) {
  const chip = (on: boolean) =>
    `h-control rounded-control px-3 font-display font-bold ${on ? 'bg-ink text-background' : 'border border-line text-ink'}`;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('Statistics')}>
      {state.setHistory
        .map((score, index) => ({ ...score, number: index + 1 }))
        .map(({ own, opponent, number }) => (
          <button
            key={number}
            type="button"
            aria-pressed={set === number}
            data-tactics-set={number}
            onClick={() => onSet(number)}
            className={chip(set === number)}
          >
            {t('Set {n}', { n: number })}{' '}
            <span className="font-semibold tabular-nums opacity-70">
              {own}:{opponent}
            </span>
          </button>
        ))}
      <button
        type="button"
        aria-pressed={set === null}
        data-tactics-set="all"
        onClick={() => onSet(null)}
        className={chip(set === null)}
      >
        {t('Whole match')}
      </button>
    </div>
  );
}

// IDS-162: what happened so far, next to the lineup for the coming set. Statistics never change lineup or history.
export function SetTactics({
  state,
  filter,
  onFilter,
}: {
  state: GameState;
  filter: TacticsFilter;
  onFilter: (filter: TacticsFilter) => void;
}) {
  const { set, rotation } = filter;
  const points = useMemo(() => quickPoints(state, set), [state, set]);
  const data = useMemo(() => {
    // The full point replay is needed to place every action, so it always comes before the filter.
    const scoped = inOwnRotation(state, points, rotation);
    return {
      attacks: attackBreakdown(scoped, set),
      passes: passRows(scoped, set),
      serves: serveRows(scoped, set),
      setters: setterRows(scoped, set),
      balance: winLoss(scoped, set),
    };
  }, [state, points, set, rotation]);
  const rows = new Map<number, QuickRotation>(points.rotations.map((row) => [row.rotation, row]));
  const marks = rotationMarks(points.rotations);
  const completed = state.setHistory.map((_, index) => index + 1);

  return (
    <section data-set-tactics className="@container min-w-0 flex flex-col gap-4" aria-label={t('Statistics')}>
      <SetChips state={state} set={set} onSet={(next) => onFilter({ ...filter, set: next })} />

      <div className="flex flex-col gap-2">
        <h2 className="sr-only">{t('Own rotations')}</h2>
        <div className="grid grid-cols-3 gap-2 @md:grid-cols-6">
          {ROTATIONS.map((number) => {
            const row = rows.get(number);
            const on = rotation === number;
            const color = marks.best.has(number) ? 'text-good' : marks.weakest.has(number) ? 'text-bad' : '';
            return (
              <button
                key={number}
                type="button"
                aria-pressed={on}
                data-tactics-rotation={number}
                onClick={() => onFilter({ ...filter, rotation: on ? null : number })}
                className={`min-w-0 rounded-lg border-2 bg-card p-2 text-left flex flex-col gap-1.5 ${on ? 'border-primary' : 'border-line'}`}
              >
                <span className={`font-display font-bold leading-none ${on ? 'text-primary' : 'text-mute'}`}>
                  R{number}
                </span>
                <span className={`font-display text-xl font-bold leading-none tabular-nums ${color}`}>
                  {row ? pct(row.won / row.total) : '–'}
                  {color && <span className="sr-only"> {t(marks.best.has(number) ? 'Strongest' : 'Weakest')}</span>}
                </span>
                <span className="font-display text-sm leading-none tabular-nums">
                  {row ? ratio(row.won, row.total) : '–'}
                </span>
                {rotation !== null && (
                  <span className="mt-1 flex flex-col gap-1.5 border-t border-line pt-1.5">
                    <Phase label="SO" title="Side-out" phase={row?.so} />
                    <Phase label="BP" title="Break points" phase={row?.bp} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {(points.unknownRotation > 0 || (rotation !== null && points.unknownOpponent > 0)) && (
          <p className="text-sm text-mute">
            {[
              points.unknownRotation > 0 && t('Own rotation unknown: {n}', { n: points.unknownRotation }),
              rotation !== null &&
                points.unknownOpponent > 0 &&
                t('Opponent rotation unknown: {n}', { n: points.unknownOpponent }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        <p className="font-display text-sm tabular-nums" data-opponent-starts>
          <span className="text-mute">{t('Start')}</span>{' '}
          {completed.map((number) => {
            const start = opponentStartRotation(state, number);
            return (
              <span key={number} className="mr-3 whitespace-nowrap">
                S{number}{' '}
                <span className={start ? 'font-bold text-secondary' : 'text-mute'}>{start ? `R${start}` : '–'}</span>
              </span>
            );
          })}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className={groupHeading}>
          {t('Players')}
          {rotation !== null && <span className="text-primary"> R{rotation}</span>}
        </h2>
        <PlayerTable gameState={state} {...data} />
      </div>
      <div className="flex flex-col gap-3">
        <h2 className={groupHeading}>{t('Net setting efficiency')}</h2>
        <SetterEfficiency gameState={state} setters={data.setters} />
      </div>
    </section>
  );
}
