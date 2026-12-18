import { t } from './i18n';

/** Yellow from two subs left, red when none is left. */
export function subTone(used: number, limit: number): 'normal' | 'low' | 'full' {
  return used >= limit ? 'full' : limit - used <= 2 ? 'low' : 'normal';
}

const CLASS = {
  normal: 'border-transparent text-mute',
  low: 'px-2 border-yellow-300 bg-yellow-300/10 text-yellow-300',
  full: 'px-2 border-bad bg-bad/10 text-bad',
};

export function SubCount({ used, limit }: { used: number; limit: number }) {
  const tone = subTone(used, limit);
  return (
    <span data-subs data-sub-tone={tone}
      className={`inline-flex items-center whitespace-nowrap rounded-md border-[1.5px] py-1 font-display text-xs font-bold uppercase leading-none tracking-[0.1em] ${CLASS[tone]}`}>
      {t('Subs')} {used}/{limit}
    </span>
  );
}
