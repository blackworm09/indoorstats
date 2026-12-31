import { t } from '../../shared/i18n/i18n';
import { analysisScore } from '../../domain/analysis/quickAnalysis';
import { pointHistoryCauses, recentSetHistory } from '../../domain/analysis/recentSetHistory';
import type { GameState } from '../../contracts/match';

// One letter per rally so a whole set fits. Err = E in the color of the team that made the mistake.
const LETTER = { ace: 'A', attack: 'K', block: 'B' } as const;

/** Every rally of the given sets. The row shows who got the point, the color who caused it. */
export function SetHistory({
  state,
  sets,
  marked,
}: {
  state: GameState;
  sets: readonly number[];
  marked?: (pointId: string) => boolean; // the others step back
}) {
  return (
    <div className="flex flex-col gap-4 pt-1.5">
      {sets.map((set) => {
        const score = analysisScore(state, set);
        const points = recentSetHistory(state.events, set, Infinity).flatMap((e) => (e.kind === 'point' ? [e] : []));
        return (
          <section
            key={set}
            aria-label={t('Point history · Set {n}', { n: set })}
            className="flex items-start gap-2 font-display font-bold"
          >
            <div className="w-13 shrink-0">
              <div className="text-detail text-mute">{t('Set {n}', { n: set })}</div>
              <div className="text-lg leading-tight tabular-nums">
                {score.own}:{score.opponent}
              </div>
            </div>
            <div aria-hidden="true" className="w-12 shrink-0 text-caption leading-6">
              <div className="mb-0.5 text-primary">{t('US')}</div>
              <div className="text-secondary">{t('THEM')}</div>
            </div>
            <ol className="flex min-w-0 flex-wrap gap-x-0.5 gap-y-2">
              {points.map(({ id, team, cause }) => {
                const own = team === 'own';
                const info = cause && pointHistoryCauses[cause];
                const byUs = own !== !!info?.directError;
                const letter = !cause ? '' : cause in LETTER ? LETTER[cause as keyof typeof LETTER] : 'E';
                return (
                  <li
                    key={id}
                    data-dimmed={marked && !marked(id) ? '' : undefined}
                    className="flex w-3 flex-col gap-0.5 text-center text-detail leading-6 text-background data-dimmed:opacity-20"
                  >
                    <span className="sr-only">
                      {t('{team} won the point · {cause}', {
                        team: t(own ? 'Own team' : 'Opponent'),
                        cause: t(info?.label ?? 'Cause unspecified'),
                      })}
                    </span>
                    {[true, false].map((row) => (
                      <span
                        key={String(row)}
                        aria-hidden="true"
                        className={`h-6 rounded-sm ${row !== own ? 'bg-card' : byUs ? 'bg-primary' : 'bg-secondary'}`}
                      >
                        {row === own && letter}
                      </span>
                    ))}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
