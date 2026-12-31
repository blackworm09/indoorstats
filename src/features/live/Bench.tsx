import { t } from '../../shared/i18n/i18n';
import type { TeamSide } from '../../contracts/lineup';

interface BenchItem {
  key: string;
  text: string;
  role: string;
  eligible: boolean;
}

// The bench is always visible. With a court player selected, everyone who may not come in is grayed out.
// UI rule: a colored border only ever means "selected", never "available". Preselected = the one who has to come back.
export function Bench({
  team,
  active,
  note,
  items,
  preselected = null,
  onPick,
}: {
  team: TeamSide;
  active: boolean;
  preselected?: string | null;
  note: string | null;
  onPick: (key: string) => void;
  items: BenchItem[];
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <span className="font-display text-xs font-bold tracking-display-wide uppercase text-mute">{t('Bench')}</span>
        {note && (
          <span role="status" className="text-sm text-mute">
            {note}
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-mute">–</p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-team-bench>
          {items.map((i) => (
            <button
              key={i.key}
              type="button"
              disabled={!i.eligible}
              onClick={() => onPick(i.key)}
              data-bench-player={i.key}
              data-preselected={i.eligible && i.key === preselected ? '1' : undefined}
              className={`flex min-h-control min-w-0 items-center justify-between gap-1.5 rounded-control px-2.5 text-left sm:px-3 ${i.eligible && i.key === preselected ? (team === 'own' ? 'border-emphasis border-primary bg-primary/10' : 'border-emphasis border-secondary bg-secondary/10') : 'border border-line'} ${active && !i.eligible ? 'opacity-30' : ''}`}
            >
              <span className="truncate">{i.text}</span> <span className="text-sm text-mute">{i.role}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
