import { sectionTitle, compactTitle, section } from '../../shared/ui/statisticsStyles';
import { getLang, t } from '../../shared/i18n/i18n';
import { pointHistoryCauses, recentSetHistory } from '../../domain/analysis/recentSetHistory';
import type { MatchEvent } from '../../contracts/events';

const PHONE_POINT_COUNT = 6;

function visibility(visible: boolean, analysis: boolean, layout: 'flex' | 'grid') {
  if (visible) return layout;
  if (layout === 'flex') return analysis ? 'hidden @2xl:flex' : 'hidden lg:flex';
  return analysis ? 'hidden @2xl:grid' : 'hidden lg:grid';
}
function historyItem(
  entry: ReturnType<typeof recentSetHistory>[number],
  own: boolean,
  showOnPhone: boolean,
  analysis: boolean,
  lang: ReturnType<typeof getLang>,
) {
  if (entry.kind === 'timeout') {
    return (
      <li
        key={entry.id}
        className={`${visibility(showOnPhone, analysis, 'flex')} h-12 w-[13px] shrink-0 justify-center`}
      >
        <span className="sr-only">{t(own ? 'Timeout us' : 'Timeout them')}</span>
        <span
          aria-hidden="true"
          className={`${own ? 'flex-col text-primary' : 'flex-col-reverse text-secondary'} flex items-center gap-0.5 font-display text-[10px] leading-none font-bold uppercase`}
        >
          <span>{t('TO')}</span>
          <span className="w-px flex-1 bg-current" />
        </span>
      </li>
    );
  }
  const cause = entry.cause && pointHistoryCauses[entry.cause];
  const label = cause?.[lang];
  const textSize = label && label.length > 4 ? 'text-[clamp(9px,30cqi,11px)]' : 'text-caption';
  const winnerColor = own ? 'var(--color-primary)' : 'var(--color-secondary)';
  const errorColor = own ? 'var(--color-secondary)' : 'var(--color-primary)';
  const background = cause?.directError
    ? `linear-gradient(to bottom, ${winnerColor} 50%, ${errorColor} 50%)`
    : winnerColor;
  return (
    <li
      key={entry.id}
      className={`${visibility(showOnPhone, analysis, 'grid')} min-w-0 flex-1 max-w-[calc((100%_-_0.625rem)/6)] grid-rows-[1.375rem_1.375rem] gap-y-1 [container-type:inline-size] ${analysis ? '@2xl:max-w-[calc((100%_-_2.25rem)/10)]' : 'lg:max-w-[calc((100%_-_2.25rem)/10)]'}`}
    >
      <span className="sr-only">
        {t('{team} won the point · {cause}', {
          team: t(own ? 'Own team' : 'Opponent'),
          cause: t(cause?.label ?? 'Cause unspecified'),
        })}
      </span>
      <span
        aria-hidden="true"
        className={`${own ? 'row-start-1' : 'row-start-2'} ${textSize} flex items-center justify-center whitespace-nowrap rounded font-display leading-none font-bold uppercase text-background`}
        style={{ background }}
      >
        {label}
      </span>
    </li>
  );
}
export default function PointHistory({
  events,
  set,
  title,
  analysis = false,
}: {
  events: readonly MatchEvent[];
  set: number;
  title?: string;
  analysis?: boolean;
}) {
  const entries = recentSetHistory(events, set);
  const pointIndices = entries.flatMap((entry, index) => (entry.kind === 'point' ? [index] : []));
  const phoneHiddenThrough = pointIndices.at(-(PHONE_POINT_COUNT + 1)) ?? -1;
  const lang = getLang() === 'de' ? 'de' : 'en';

  return (
    <section aria-label={title ?? t('Point history')} className={analysis ? section : 'shrink-0 px-4 py-2 lg:px-5'}>
      <h2 className={analysis ? sectionTitle : compactTitle}>{title ?? t('Point history')}</h2>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-x-2">
        <div
          aria-hidden="true"
          className={`grid grid-rows-[1.375rem_1.375rem] items-center gap-y-1 font-display font-bold uppercase ${analysis ? 'text-detail tracking-display' : 'text-caption'}`}
        >
          <span className="text-primary">{t('US')}</span>
          <span className="text-secondary">{t('THEM')}</span>
        </div>
        <ol role="list" className="flex min-w-0 gap-x-0.5 lg:gap-x-1">
          {entries.map((entry, index) => {
            const own = entry.team === 'own';
            const showOnPhone = index > phoneHiddenThrough;
            return historyItem(entry, own, showOnPhone, analysis, lang);
          })}
        </ol>
      </div>
    </section>
  );
}
