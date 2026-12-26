import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { getLang, t } from './i18n';
import { buttonClass, inputClass } from './RosterEditor';
import { localDate, parseMatchDate, validMatchDate } from './matchDate';

function calendarDate(year: number, month: number, day: number): Date {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
}

function moveToMonth(cursor: Date, year: number, month: number): Date {
  const first = calendarDate(year, month, 1);
  if (first.getFullYear() < 1 || first.getFullYear() > 9999) return cursor;
  const lastDay = calendarDate(year, month + 1, 0).getDate();
  return calendarDate(year, month, Math.min(cursor.getDate(), lastDay));
}

function normalizeInput(value: string): string {
  const trimmed = value.trim();
  const local = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(trimmed);
  const candidate = local ? `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')}` : trimmed;
  return validMatchDate(candidate) ? candidate : value;
}

export function MatchDateField({
  value,
  onChange,
  calendarOnly = false,
}: {
  value: string;
  onChange: (value: string, complete: boolean) => void;
  calendarOnly?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const invalid = touched && !validMatchDate(value);
  const dateLabel = t('Match date');
  const openLabel = t('Open calendar');
  const displayedDate =
    calendarOnly && validMatchDate(value)
      ? new Intl.DateTimeFormat(getLang() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'long' }).format(
          parseMatchDate(value),
        )
      : '';
  return (
    <div className="min-w-0 space-y-1">
      {calendarOnly ? (
        <span className="block">{dateLabel}</span>
      ) : (
        <label htmlFor={id} className="block">
          {dateLabel}
        </label>
      )}
      <div className="flex gap-2">
        {!calendarOnly && (
          <input
            id={id}
            type="text"
            data-match-date
            value={value}
            onChange={(event) => onChange(normalizeInput(event.currentTarget.value), false)}
            onBlur={() => setTouched(true)}
            placeholder={t('YYYY-MM-DD')}
            autoComplete="off"
            required
            aria-invalid={invalid}
            aria-describedby={`${id}-format`}
            className={`${inputClass} flex-1 ${invalid ? 'border-bad' : ''}`}
          />
        )}
        <button
          ref={trigger}
          type="button"
          data-match-date-trigger={calendarOnly || undefined}
          className={
            calendarOnly
              ? `${inputClass} flex min-h-11 w-full items-center justify-between gap-2 bg-card text-left focus-visible:ring-2 focus-visible:ring-primary`
              : `${buttonClass} shrink-0 px-3`
          }
          aria-haspopup="dialog"
          aria-label={calendarOnly ? [dateLabel, displayedDate, openLabel].filter(Boolean).join(' · ') : openLabel}
          onClick={() => setOpen(true)}
        >
          {calendarOnly && (
            <span className="min-w-0 truncate font-display font-semibold">{displayedDate || openLabel}</span>
          )}
          <CalendarDays aria-hidden="true" className="size-5 shrink-0" />
        </button>
      </div>
      {!calendarOnly && (
        <p id={`${id}-format`} className={`text-xs ${invalid ? 'text-bad' : 'text-mute'}`}>
          {t(invalid ? 'Enter a valid date (YYYY-MM-DD).' : 'YYYY-MM-DD or DD.MM.YYYY')}
        </p>
      )}
      {open && (
        <Calendar
          value={value}
          onPick={(date) => onChange(date, true)}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function Calendar({ value, onPick, onClose }: { value: string; onPick: (value: string) => void; onClose: () => void }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const focusedDay = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(true);
  const [cursor, setCursor] = useState(() => parseMatchDate(validMatchDate(value) ? value : localDate()));
  const locale = getLang() === 'de' ? 'de-DE' : 'en-GB';
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long' });
  const headingFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = calendarDate(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const lastDay = calendarDate(year, month + 1, 0).getDate();
  const today = localDate();

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  useLayoutEffect(() => {
    if (moveFocus.current) focusedDay.current?.focus();
    moveFocus.current = false;
  }, [cursor]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  function choose(date: string) {
    onPick(date);
    close();
  }

  function dayKey(event: KeyboardEvent<HTMLButtonElement>) {
    let next: Date;
    switch (event.key) {
      case 'ArrowLeft':
        next = calendarDate(year, month, cursor.getDate() - 1);
        break;
      case 'ArrowRight':
        next = calendarDate(year, month, cursor.getDate() + 1);
        break;
      case 'ArrowUp':
        next = calendarDate(year, month, cursor.getDate() - 7);
        break;
      case 'ArrowDown':
        next = calendarDate(year, month, cursor.getDate() + 7);
        break;
      case 'Home':
        next = calendarDate(year, month, cursor.getDate() - ((cursor.getDay() + 6) % 7));
        break;
      case 'End':
        next = calendarDate(year, month, cursor.getDate() + 6 - ((cursor.getDay() + 6) % 7));
        break;
      case 'PageUp':
        next = moveToMonth(cursor, event.shiftKey ? year - 1 : year, event.shiftKey ? month : month - 1);
        break;
      case 'PageDown':
        next = moveToMonth(cursor, event.shiftKey ? year + 1 : year, event.shiftKey ? month : month + 1);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next.getFullYear() < 1 || next.getFullYear() > 9999) return;
    moveFocus.current = true;
    setCursor(next);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl border border-line bg-surface p-4 text-ink backdrop:bg-black/70"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id={id} className="font-display text-xl font-bold">
            {t('Match date')}
          </h2>
          <button type="button" className={`${buttonClass} px-3`} aria-label={t('Close calendar')} onClick={close}>
            <X className="size-5" />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={`${buttonClass} px-2`}
            aria-label={t('Previous month')}
            disabled={year === 1 && month === 0}
            onClick={() => setCursor(moveToMonth(cursor, year, month - 1))}
          >
            <ChevronLeft className="size-5" />
          </button>
          <select
            className={`${inputClass} flex-1 px-2`}
            aria-label={t('Month')}
            value={month}
            onChange={(event) => setCursor(moveToMonth(cursor, year, Number(event.currentTarget.value)))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i}>
                {monthFormat.format(calendarDate(2000, i, 1))}
              </option>
            ))}
          </select>
          <input
            key={year}
            type="number"
            inputMode="numeric"
            min={1}
            max={9999}
            defaultValue={year}
            aria-label={t('Year')}
            className={`${inputClass} w-20 px-2`}
            onBlur={(event) => {
              const input = event.currentTarget;
              const nextYear = input.valueAsNumber;
              if (Number.isInteger(nextYear) && nextYear >= 1 && nextYear <= 9999)
                setCursor(moveToMonth(cursor, nextYear, month));
              else input.value = String(year);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.stopPropagation();
                event.currentTarget.blur();
              }
            }}
          />
          <button
            type="button"
            className={`${buttonClass} px-2`}
            aria-label={t('Next month')}
            disabled={year === 9999 && month === 11}
            onClick={() => setCursor(moveToMonth(cursor, year, month + 1))}
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          {headingFormat.format(cursor)}
        </p>
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="text-xs text-mute">
              {weekdayFormat.format(calendarDate(2024, 0, i + 1))}
            </span>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={`empty-${i}`} aria-hidden="true" />
          ))}
          {Array.from({ length: lastDay }, (_, i) => {
            const date = calendarDate(year, month, i + 1);
            const iso = localDate(date);
            const focused = i + 1 === cursor.getDate();
            return (
              <button
                key={iso}
                ref={focused ? focusedDay : undefined}
                type="button"
                className={`min-h-11 rounded-md border text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-primary ${
                  iso === value
                    ? 'border-primary bg-primary text-background font-bold'
                    : iso === today
                      ? 'border-line text-primary'
                      : 'border-transparent hover:bg-card'
                }`}
                aria-label={dayFormat.format(date)}
                aria-pressed={iso === value}
                aria-current={iso === today ? 'date' : undefined}
                tabIndex={focused ? 0 : -1}
                onKeyDown={dayKey}
                onClick={() => choose(iso)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <button type="button" className={buttonClass} onClick={() => choose(today)}>
          {t('Today')}
        </button>
      </div>
    </dialog>
  );
}
