import { t } from './i18n';
import type { pointDistribution } from './pointDistribution';

type Props = {
  result: ReturnType<typeof pointDistribution>;
  compact?: boolean;
};

export default function PointsDistribution({ result, compact }: Props) {
  const { rows, unknown, totals, scoreMatches, conflicts } = result;
  const max = Math.max(1, ...rows.flatMap(([, own, opponent]) => [own, opponent]));
  return (
    <>
      <div
        className={`grid items-center ${compact ? 'grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_2rem] gap-x-2 gap-y-1' : 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_2.5rem] gap-x-3 gap-y-2.5'}`}
        data-points
      >
        <span className="font-display text-[13px] font-bold tracking-[0.12em] uppercase text-right text-primary">
          {t('Us')}
        </span>
        <span />
        <span className="font-display text-[13px] font-bold tracking-[0.12em] uppercase text-secondary">
          {t('Them')}
        </span>
        <span />
        {rows.map(([label, own, opponent]) => {
          const error = label === 'Attack errors' || label === 'Service errors' || label === 'Other faults';
          const difference = own - opponent;
          return (
            <div key={label} className="contents" data-point-row={label}>
              <div className="flex items-center justify-end gap-2">
                <span className={`font-display text-lg font-bold tabular-nums ${own >= opponent ? '' : 'text-mute'}`}>
                  {own}
                </span>
                <div
                  className={`h-5 rounded-l ${error ? 'bg-secondary' : 'bg-primary'}`}
                  style={{ width: `${(own / max) * 82}%`, opacity: own >= opponent ? 1 : 0.38 }}
                />
              </div>
              <span
                className={`font-display text-sm lg:text-[15px] font-bold tracking-[0.06em] uppercase text-center px-1 ${compact ? '[overflow-wrap:anywhere]' : 'whitespace-nowrap'}`}
              >
                {t(label)}
              </span>
              <div className="flex items-center gap-2">
                <div
                  className={`h-5 rounded-r ${error ? 'bg-primary' : 'bg-secondary'}`}
                  style={{ width: `${(opponent / max) * 82}%`, opacity: opponent >= own ? 1 : 0.38 }}
                />
                <span className={`font-display text-lg font-bold tabular-nums ${opponent >= own ? '' : 'text-mute'}`}>
                  {opponent}
                </span>
              </div>
              <span
                className={`font-display text-base font-bold tabular-nums text-right ${difference > 0 ? 'text-good' : difference < 0 ? 'text-bad' : 'text-mute'}`}
              >
                {difference > 0 ? `+${difference}` : difference < 0 ? `−${-difference}` : '±0'}
              </span>
            </div>
          );
        })}
      </div>
      {(unknown.own > 0 || unknown.opponent > 0) && (
        <p className="text-sm text-mute">{t('Points with unknown cause: {own}:{opponent}', unknown)}</p>
      )}
      {conflicts > 0 && (
        <p className="text-sm text-mute">{t('Rallies with conflicting point records: {n}', { n: conflicts })}</p>
      )}
      {!scoreMatches && (
        <p className="text-sm text-mute">
          {t('Recorded points differ from the score.')} ({totals.own}:{totals.opponent})
        </p>
      )}
    </>
  );
}
