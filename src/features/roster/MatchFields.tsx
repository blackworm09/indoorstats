import { inputClass, opponentInputClass } from '../../shared/ui/inputStyles';
import { t } from '../../shared/i18n/i18n';
import { MatchDateField } from './MatchDateField';

export function MatchFields({
  opponent,
  date,
  setOpponent,
  setDate,
  hideOpponent = false,
  setup = false,
}: {
  opponent: string;
  date: string;
  setOpponent: (value: string) => void;
  setDate: (value: string, complete: boolean) => void;
  hideOpponent?: boolean;
  setup?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {!hideOpponent && (
        <label className="grid gap-1">
          <span>{t('Opponent')}</span>
          <input
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
            className={setup ? opponentInputClass : inputClass}
            data-setup-opp
            required
          />
        </label>
      )}
      <MatchDateField value={date} onChange={setDate} calendarOnly={setup} />
    </div>
  );
}
