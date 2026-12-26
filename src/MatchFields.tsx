import { t } from './i18n';
import { inputClass } from './RosterEditor';
import { MatchDateField } from './MatchDateField';

export const opponentInputClass = inputClass.replace('focus-visible:border-primary', 'focus-visible:border-secondary');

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
