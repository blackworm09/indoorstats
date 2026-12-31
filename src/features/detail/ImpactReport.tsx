import { metric, tableRow } from '../../shared/ui/statisticsStyles';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { impactReport, Rating } from '../../application/analysis/analysis';
import { t } from '../../shared/i18n/i18n';
import { InfoDot } from '../../shared/ui/InfoDot';
import { type Cell, DetailTable } from './DetailTable';

type Impact = ReturnType<typeof impactReport>;
const th = 'font-display text-detail font-bold tracking-display uppercase text-mute';

function RatingBadge({ r }: { r: Rating }) {
  if (!r) return <span className="font-display text-mute">–</span>;
  const cls = r === 'pos' ? 'bg-good/15 text-good' : r === 'neg' ? 'bg-bad/15 text-bad' : 'bg-card text-mute';
  return (
    <span
      className={`inline-block px-2.5 py-1 rounded-full font-display text-sm font-bold uppercase tracking-label-compact ${cls}`}
    >
      {r === 'pos' ? t('Positive') : r === 'neg' ? t('Negative') : t('Neutral')}
    </span>
  );
}

const RESULT = { match: { won: 'Match won', lost: 'Match lost' }, set: { won: 'Set won', lost: 'Set lost' } } as const;

function Factors({ factors }: Pick<Impact, 'factors'>) {
  if (!factors.length) return null;
  return (
    <div className="flex flex-col gap-4">
      <span className={th}>{t('What decided it')}</span>
      {factors.map((fct) => (
        <div key={fct.key} className="flex gap-3" data-factor={fct.key}>
          {fct.tone === 'bad' ? (
            <TrendingDown className="w-6 h-6 text-bad shrink-0 mt-0.5" />
          ) : (
            <TrendingUp className="w-6 h-6 text-good shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-display text-xl font-bold uppercase tracking-wide">{fct.title}</div>
            <div className="text-base text-ink/75 leading-snug">{fct.text}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

const COLUMNS = ['Attack', 'Pass', 'Serve', 'W-L'].map((label) => ({ id: label, label }));
const signed = (net: number): Cell => ({
  value: net > 0 ? `+${net}` : net < 0 ? `−${-net}` : '0',
  tone: net > 0 ? 'good' : net < 0 ? 'bad' : 'mute',
});

function Players({ players, isMarked }: Pick<Impact, 'players'> & { isMarked: (id: string) => boolean }) {
  if (!players.length) return null;
  return (
    <DetailTable
      team="own"
      head="Player"
      columns={COLUMNS}
      rows={players.map(({ id, name, attack, pass, serve, net }) => ({
        id,
        label: name,
        cells: [...[attack, pass, serve].map((rating) => ({ value: <RatingBadge r={rating} /> })), signed(net)],
        marked: isMarked(id),
      }))}
    />
  );
}

function Ideas({ factors }: Pick<Impact, 'factors'>) {
  if (!factors.some((factor) => factor.idea)) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className={th}>{t('Starting points')}</span>
        <InfoDot light text={t('Generated from the problems above. A prompt for the bench, not a verdict.')} />
      </div>
      <ul className="list-disc pl-5 text-base lg:text-lg space-y-1">
        {factors
          .filter((x) => x.idea)
          .map((x) => (
            <li key={x.key}>{x.idea}</li>
          ))}
      </ul>
    </div>
  );
}

/** What decided the match or the set. */
export function ImpactReport({
  impact,
  set,
  isMarked,
}: {
  impact: Impact;
  set: number | null;
  isMarked: (id: string) => boolean;
}) {
  return (
    <div className="flex flex-col gap-6" data-impact>
      <div className="flex items-center justify-between gap-3">
        <span className="font-display text-5xl font-bold tabular-nums">
          {impact.own} : {impact.opponent}
        </span>
        {impact.result !== 'open' && (
          <span
            className={`px-3 py-1.5 rounded-full font-display text-sm font-bold uppercase tracking-label-wide ${impact.result === 'won' ? 'bg-good/15 text-good' : 'bg-bad/15 text-bad'}`}
          >
            {t(RESULT[set === null ? 'match' : 'set'][impact.result])}
          </span>
        )}
      </div>
      <div className="flex flex-col">
        {impact.figures.map(([k, v]) => (
          <div key={k} className={`flex justify-between gap-2 py-2 ${tableRow} text-base lg:text-lg`}>
            <span>{k}</span>
            <span className={metric}>{v}</span>
          </div>
        ))}
      </div>
      <Factors factors={impact.factors} />
      <Players players={impact.players} isMarked={isMarked} />
      <Ideas factors={impact.factors} />
    </div>
  );
}
