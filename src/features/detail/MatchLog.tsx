import { AlertTriangle } from 'lucide-react';
import type { LogEntry } from '../../application/analysis/analysis';
import { t } from '../../shared/i18n/i18n';
import { withOccurrenceKeys } from '../../shared/ui/listKeys';

const DOT = { own: 'bg-primary', opponent: 'bg-secondary', none: 'bg-transparent' } as const;
const STYLE: Record<LogEntry['kind'], { row: string; score: string | null; text: string }> = {
  point: { row: '', score: 'text-xl font-bold', text: 'truncate' },
  correction: { row: 'text-mute', score: 'text-xl font-bold', text: 'truncate' },
  alert: { row: 'text-mute', score: 'text-base', text: 'text-ink/80' },
  sub: { row: 'text-mute', score: null, text: 'truncate' },
  timeout: { row: 'text-mute', score: null, text: 'truncate' },
};

function LogRow({ entry, set, dimmed }: { entry: LogEntry; set: string; dimmed: boolean }) {
  const { row, score, text } = STYLE[entry.kind];
  return (
    <div
      data-history
      data-dimmed={dimmed ? '' : undefined}
      className={`flex items-center gap-3 border-t border-line py-2 text-base data-dimmed:opacity-25 lg:text-lg ${row}`}
    >
      <span className="w-12 shrink-0 font-display text-xs font-bold tracking-display text-mute">{set}</span>
      <span className="w-18 shrink-0 font-display text-sm whitespace-nowrap text-mute tabular-nums">
        {new Date(entry.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </span>
      {entry.kind === 'alert' ? (
        <AlertTriangle className="-mx-0.75 size-3.5 shrink-0 text-bad/80" />
      ) : (
        <span className={`size-2 shrink-0 rounded-full ${DOT[entry.winner ?? 'none']}`} />
      )}
      <span className={`w-16 shrink-0 font-display tabular-nums ${score ?? ''}`}>
        {score && `${entry.own}:${entry.opponent}`}
      </span>
      <span className={text} data-kind={entry.kind}>
        {entry.text}
      </span>
    </div>
  );
}

/** Every point in order, plus subs, timeouts and alerts. While someone is marked, the other entries step back. */
export function MatchLog({
  entries,
  allSets,
  isDecisive,
}: {
  entries: LogEntry[];
  allSets: boolean;
  isDecisive?: (eventId: string) => boolean;
}) {
  return (
    <div className="flex max-h-160 flex-col overflow-y-auto pr-1">
      {withOccurrenceKeys(entries, (entry) => entry.sourceId).map(({ key, item }, i) => (
        <LogRow
          key={key}
          entry={item}
          set={allSets && entries[i - 1]?.set !== item.set ? `${t('SET')} ${item.set}` : ''}
          dimmed={!!isDecisive && !isDecisive(item.sourceId.replace(/^event:\d+:/, ''))}
        />
      ))}
    </div>
  );
}
