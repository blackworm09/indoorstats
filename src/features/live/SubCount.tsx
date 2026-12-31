import { t } from '../../shared/i18n/i18n';

/** Yellow from two subs left, red when none is left. */
export function subTone(used: number, limit: number): 'normal' | 'low' | 'full' {
  return used >= limit ? 'full' : limit - used <= 2 ? 'low' : 'normal';
}

const CLASS = {
  normal: 'border-transparent text-mute',
  low: 'px-2 border-yellow-300 bg-yellow-300/10 text-yellow-300',
  full: 'px-2 border-bad bg-bad/10 text-bad',
};

/** IDS-180 SUB-LIMIT-R1: the limit only warns. What really happened on court can always be recorded. */
export function SubLimitNotice({ used, limit }: { used: number; limit: number }) {
  if (used < limit) return null;
  return (
    <p role="status" data-sub-limit className="rounded-lg border border-bad/50 bg-bad/10 px-3 py-2 text-sm text-bad">
      {used > limit
        ? t('Sub limit exceeded: {n} of {max} subs.', { n: used, max: limit })
        : t('Sub limit reached. More subs can still be recorded.')}
    </p>
  );
}

export function SubCount({ used, limit }: { used: number; limit: number }) {
  const tone = subTone(used, limit);
  return (
    <span
      data-subs
      data-sub-tone={tone}
      className={`inline-flex items-center whitespace-nowrap rounded-md border-emphasis py-1 font-display text-xs font-bold uppercase leading-none tracking-widest ${CLASS[tone]}`}
    >
      {t('Subs')} {used}/{limit}
    </span>
  );
}
