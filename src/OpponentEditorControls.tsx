import { Delete } from 'lucide-react';
import { t } from './i18n';
import { ROLE_SHORT, type OpponentRosterPlayer, type OppRole } from './types';

const ROLES: OppRole[] = ['S', 'OH', 'MB', 'OPP'];

// ---------- Keypad ----------
export function Keypad({
  value,
  onChange,
  onOk,
  okLabel,
  unknown,
}: {
  value: string;
  onChange: (v: string) => void;
  onOk: () => void;
  okLabel: string;
  unknown?: () => void;
}) {
  const key = 'h-14 lg:h-[60px] rounded-lg border font-display font-bold';
  return (
    <div className="space-y-2" data-keypad>
      <div
        className="h-14 lg:h-[60px] rounded-lg border-2 border-secondary flex items-center justify-center font-display text-4xl font-bold text-secondary"
        data-keypad-value
      >
        {value}
        <span className="w-0.5 h-8 bg-secondary ml-1" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
          <button
            key={k}
            onClick={() => onChange((value === '?' ? '' : value).slice(0, 2) + k)}
            data-key={k}
            className={`${key} border-line text-2xl`}
          >
            {k}
          </button>
        ))}
        <button
          onClick={() => onChange(value.slice(0, -1))}
          aria-label={t('Delete')}
          className={`${key} border-line flex items-center justify-center`}
        >
          <Delete className="w-6 h-6" />
        </button>
        <button
          onClick={() => onChange((value === '?' ? '' : value).slice(0, 2) + '0')}
          data-key="0"
          className={`${key} border-line text-2xl`}
        >
          0
        </button>
        <button
          onClick={onOk}
          disabled={!value}
          data-key="ok"
          className={`${key} border-secondary bg-secondary text-background text-lg disabled:opacity-35`}
        >
          {okLabel}
        </button>
      </div>
      {unknown && (
        <button
          onClick={unknown}
          data-key="unknown"
          className="w-full h-12 rounded-lg border border-line font-display text-sm font-bold tracking-widest uppercase"
        >
          ? {t('Unknown')}
        </button>
      )}
    </div>
  );
}

export const RoleChips = ({ value, onPick }: { value: OppRole; onPick: (r: OppRole) => void }) => (
  <div className="grid grid-cols-4 gap-2">
    {ROLES.map((r) => (
      <button
        key={r}
        onClick={() => onPick(r)}
        data-role={r}
        className={`h-12 rounded-lg font-display text-base font-bold tracking-label-wide ${value === r ? 'border-emphasis border-secondary text-secondary' : 'border border-line'}`}
      >
        {t(r)}
      </button>
    ))}
  </div>
);

export function OppPlayerCards({
  players,
  onPick,
  current,
  suggested = false,
}: {
  players: OpponentRosterPlayer[];
  onPick: (player: OpponentRosterPlayer) => void;
  current?: string;
  suggested?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {players.map((p) => (
        <button
          key={p.id}
          onClick={() => onPick(p)}
          aria-pressed={p.number === current}
          data-lineup-suggested={suggested ? '1' : undefined}
          className={`min-h-11 px-4 rounded-lg min-w-0 text-left font-display font-bold uppercase ${
            p.number === current
              ? 'border-2 border-secondary bg-secondary/10 text-secondary'
              : suggested
                ? 'border-emphasis border-secondary'
                : 'border border-line'
          }`}
        >
          #{p.number} {t(ROLE_SHORT[p.role])}
          {p.name.trim() ? ' - ' + p.name.trim() : ''}
        </button>
      ))}
    </div>
  );
}
