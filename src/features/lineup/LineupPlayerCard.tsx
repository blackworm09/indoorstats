import { t } from '../../shared/i18n/i18n';
import { ROLE_SHORT, type Role, type TeamSide } from '../../contracts/lineup';

// IDS-134 R5: court suggestions share the same typography, sizing and selection states.
export function LineupPlayerCard({
  number,
  name,
  role,
  side,
  suggested = false,
  selected = false,
  occupiedPosition,
  onPick,
}: {
  number: string;
  name: string;
  role: Role;
  side: TeamSide;
  suggested?: boolean;
  selected?: boolean;
  occupiedPosition?: number;
  onPick: () => void;
}) {
  const accent = side === 'own' ? 'text-primary' : 'text-secondary';
  const border = side === 'own' ? 'border-primary' : 'border-secondary';
  const selectedBackground = side === 'own' ? 'bg-primary/10' : 'bg-secondary/10';
  const stateClasses = selected
    ? `border-2 ${border} ${selectedBackground}`
    : suggested
      ? `border-emphasis ${border}`
      : 'border border-line';
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      data-lineup-player-card={side}
      data-lineup-suggested={suggested ? '1' : undefined}
      className={`min-h-control-large min-w-0 rounded-control px-3 py-2 text-left font-display text-lg font-bold leading-tight
        focus-visible:outline-2 focus-visible:outline-offset-2 ${side === 'own' ? 'focus-visible:outline-primary' : 'focus-visible:outline-secondary'}
        ${stateClasses} ${occupiedPosition ? 'opacity-35' : ''}`}
    >
      <span className="flex min-w-0 items-baseline gap-x-1.5">
        {number.trim() && <span className={`shrink-0 ${accent}`}>#{number.trim()}</span>}
        {name.trim() && (
          <span title={name.trim()} className="min-w-0 truncate">
            {name.trim()}
          </span>
        )}
      </span>
      <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        <span className={accent}>{t(ROLE_SHORT[role])}</span>
        {occupiedPosition && <span className="text-mute">P{occupiedPosition}</span>}
      </span>
    </button>
  );
}
