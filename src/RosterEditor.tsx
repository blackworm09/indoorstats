import { ChartNoAxesColumn, Plus, Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { t } from './i18n';
import { Player, ROLES, ROLE_SHORT } from './types';
import { useRosterSort } from './rosterSort';
import { MATCH_ROSTER_WARNING_THRESHOLD, validateRoster, countRosterPlayers } from './roster';
import { playerLabel } from './utils';
import { newId } from './storage';

function newRosterPlayer(players: Player[]): Player {
  return {
    id: newId('p'),
    name: '',
    number: '',
    role: 'outside',
    onCourt: false,
    slot: Math.max(0, ...players.map((p) => p.slot ?? 0)) + 1,
  };
}

export const inputClass =
  'min-w-0 bg-card border border-line rounded-lg h-11 px-3 outline-none focus-visible:border-primary';
export const buttonClass =
  'min-h-11 px-4 rounded-lg border border-line font-display font-bold uppercase disabled:opacity-40';
export const primaryClass = `${buttonClass} bg-ink text-background`;

// IDS-146 ROSTER-LIMIT-R1: show the same advisory for either match roster.
export function MatchRosterLimitNotice({ count, own = false }: { count: number; own?: boolean }) {
  if (count <= MATCH_ROSTER_WARNING_THRESHOLD) return null;
  return (
    <p
      role="status"
      data-roster-limit-warning
      className="min-w-0 basis-24 shrink-0 self-center wrap-anywhere rounded-lg border border-yellow-300/50 bg-yellow-300/10 px-2 py-1 text-xs text-yellow-300 sm:basis-40 sm:text-sm"
    >
      {t(own ? '{n} own players · over {max}' : '{n} opponent players · over {max}', {
        n: count,
        max: MATCH_ROSTER_WARNING_THRESHOLD,
      })}
    </p>
  );
}

type RosterEditorProps = {
  players: Player[];
  onChange: (player: Player) => void;
  onAdd?: (player: Player) => void;
  onRemove?: (id: string) => void;
  canRemove?: (id: string) => boolean;
  removeLabel?: string;
  validationRoster?: Player[];
  selected?: string[];
  onToggle?: (id: string) => void;
  locked?: ReadonlySet<string>;
  checkboxList?: boolean;
  toggleOnRowTap?: boolean;
  opponent?: boolean;
  addBelowList?: boolean;
  statisticIds?: ReadonlySet<string>;
  allowReferencedNumberEdit?: boolean;
  compact?: boolean; // during a match: no keyboard hint
};

export function RosterEditor({
  players,
  onChange,
  onAdd,
  selected,
  onToggle,
  locked,
  onRemove,
  opponent = false,
  validationRoster,
  checkboxList = false,
  toggleOnRowTap = false,
  addBelowList = false,
  statisticIds,
  allowReferencedNumberEdit = false,
  compact = false,
  canRemove,
  removeLabel = 'Remove player',
}: RosterEditorProps) {
  const active = selected === undefined ? players : players.filter((p) => selected.includes(p.id));
  const fullList = checkboxList && selected !== undefined && !!onToggle;
  const rowTap = fullList && toggleOnRowTap;
  const sort = useRosterSort(fullList ? players : active, true, '');
  const validation = selected === undefined && !opponent ? null : validateRoster(validationRoster ?? active);
  const roles = opponent ? ROLES.slice(3, 4).concat(ROLES.slice(0, 3), ROLES.slice(4)) : ROLES;
  const fieldClass = opponent
    ? inputClass.replace('focus-visible:border-primary', 'focus-visible:border-secondary')
    : inputClass;
  const available = fullList || selected === undefined ? [] : players.filter((p) => !selected.includes(p.id));
  const editor = useRef<HTMLDivElement>(null);
  const entryHelpId = useId();
  const pendingFocus = useRef<string | null>(null);
  const entryPaused = useRef(false);
  const rowPress = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  function addPlayer() {
    if (!onAdd) return;
    const player = newRosterPlayer(players);
    pendingFocus.current = player.id;
    onAdd(player);
  }

  function trackRowPress(event: PointerEvent<HTMLLabelElement>) {
    const press = rowPress.current;
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) {
      press.moved = true;
    }
  }

  const tapHandlers = rowTap
    ? {
        onPointerDown: (event: PointerEvent<HTMLLabelElement>) => {
          if (!event.isPrimary || event.button !== 0) return;
          rowPress.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        },
        onPointerMove: trackRowPress,
        onPointerUp: trackRowPress,
        onPointerCancel: (event: PointerEvent<HTMLLabelElement>) => {
          if (rowPress.current?.id === event.pointerId) rowPress.current.moved = true;
        },
        onClick: (event: MouseEvent<HTMLLabelElement>) => {
          if (event.detail > 0 && rowPress.current?.moved) event.preventDefault();
          rowPress.current = null;
        },
      }
    : undefined;

  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    const row = Array.from(editor.current?.querySelectorAll<HTMLElement>('[data-roster-row]') ?? []).find(
      (element) => element.dataset.rosterRow === pendingFocus.current,
    );
    if (!row) return;
    pendingFocus.current = null;
    row.querySelector<HTMLInputElement>('[data-roster-number]')?.focus();
    row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [players]);

  // IDS-128: keep a keyboard entry path through editable fields in displayed order.
  // Escape restores ordinary Tab order for checkboxes, roles and editor actions.
  function handleEntryKey(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      entryPaused.current
    )
      return;
    const fields = Array.from(
      event.currentTarget.querySelectorAll<HTMLInputElement>(
        'input:is([data-roster-number],[data-roster-name]):not(:disabled):not([readonly])',
      ),
    );
    const add = event.currentTarget.querySelector<HTMLButtonElement>('[data-roster-add]:not(:disabled)');
    const order: HTMLElement[] = add ? [...fields, add] : fields;
    const index = order.indexOf(target);
    if (index < 0) return;
    if (event.key === 'Escape') {
      entryPaused.current = true;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== 'Tab') return;
    const next = order[index + (event.shiftKey ? -1 : 1)];
    if (!event.shiftKey && target === fields.at(-1)) {
      const id = target.closest<HTMLElement>('[data-roster-row]')?.dataset.rosterRow;
      const player = active.find((p) => p.id === id);
      const checked = validation ?? validateRoster(active);
      if (
        onAdd &&
        player &&
        !checked.missing.has(player.id) &&
        !checked.duplicate.has(player.id) &&
        (opponent || player.name.trim()) &&
        !active.some((p) => !p.number.trim() && !p.name.trim())
      ) {
        event.preventDefault();
        target.blur();
        addPlayer();
        return;
      }
    }
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }

  const addButton = onAdd && (
    <button
      type="button"
      data-roster-add
      onClick={addPlayer}
      className={`${buttonClass} inline-flex items-center gap-2 border-dashed`}
    >
      <Plus className="w-4 h-4" /> {t('Add player')}
    </button>
  );

  return (
    <div
      role="presentation"
      ref={editor}
      className="space-y-3"
      onKeyDown={handleEntryKey}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))
          entryPaused.current = false;
      }}
      onPointerDown={() => {
        entryPaused.current = false;
      }}
    >
      {onAdd && (
        <div className={`flex items-center gap-2 ${addBelowList ? 'justify-end' : 'justify-between'}`}>
          {!addBelowList && addButton}
          <span
            data-roster-count
            className={`font-display text-lg font-bold tabular-nums ${opponent ? 'text-secondary' : 'text-primary'}`}
          >
            {selected !== undefined && !opponent ? active.length : countRosterPlayers(active)}
          </span>
        </div>
      )}
      <p className={compact ? 'sr-only' : 'text-sm text-mute'} id={entryHelpId}>
        {t('Press Escape in a player field to reach other controls with Tab.')}
      </p>
      <div className={fullList ? 'grid gap-2' : opponent ? 'grid gap-2 overflow-x-auto' : 'grid gap-2 lg:grid-cols-2'}>
        {sort.rows.map(({ player: p, originalIndex }) => {
          const issue = validation?.duplicate.has(p.id)
            ? 'Duplicate jersey number'
            : validation?.missing.has(p.id)
              ? 'Jersey number required'
              : null;
          const fixed = locked?.has(p.id);
          const included = !fullList || !!selected?.includes(p.id);
          const checkboxId = rowTap ? `${entryHelpId}-select-${p.id}` : undefined;
          const issueId = `jersey-${p.id}`;
          const referenceHintId = `roster-reference-${p.id}`;
          const numberFixed = fixed && !allowReferencedNumberEdit;
          const partlyEditable = fixed && allowReferencedNumberEdit;
          return (
            <div
              key={p.id}
              data-roster-row={p.id}
              className={
                fullList
                  ? `grid items-start gap-2 border-b border-line pb-2 ${
                      rowTap
                        ? 'relative grid-cols-[3.5rem_minmax(0,1fr)_1.5rem]'
                        : 'grid-cols-[2.75rem_minmax(0,1fr)_1.5rem]'
                    }`
                  : 'space-y-1'
              }
            >
              {/* IDS-134 R4: the free surface activates the existing checkbox. Controls sit above it. */}
              {rowTap && (
                <label
                  htmlFor={checkboxId}
                  aria-hidden="true"
                  data-roster-row-tap
                  className="absolute inset-0 cursor-pointer rounded hover:bg-card/40"
                  {...tapHandlers}
                />
              )}
              {fullList && (
                <label
                  className={`flex cursor-pointer items-center justify-center ${
                    rowTap ? 'relative min-h-14 w-full self-stretch' : 'size-11'
                  }`}
                  data-roster-checkbox-target={rowTap || undefined}
                  {...tapHandlers}
                >
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={included}
                    onChange={() => onToggle?.(p.id)}
                    aria-label={t('Include {player} in match roster', { player: playerLabel(p, originalIndex) })}
                    className={`size-5 cursor-pointer ${opponent ? 'accent-secondary' : 'accent-primary'}`}
                  />
                </label>
              )}
              <div
                className={`min-w-0 space-y-1 ${included ? '' : 'opacity-60'} ${
                  rowTap
                    ? 'relative pointer-events-none [&_input]:pointer-events-auto [&_button]:pointer-events-auto [&_[role=group]]:pointer-events-auto'
                    : ''
                }`}
              >
                <div
                  className={
                    opponent && !fullList
                      ? 'flex min-w-[325px] gap-1 items-center'
                      : 'flex flex-wrap gap-2 items-center'
                  }
                >
                  <input
                    data-roster-number
                    type="text"
                    inputMode="numeric"
                    value={p.number}
                    readOnly={numberFixed}
                    disabled={!included}
                    onFocus={() => {
                      if (!numberFixed) sort.beginNumberEdit(p.id, p.number);
                    }}
                    onBlur={(e) => {
                      if (opponent || fixed) sort.endNumberEdit(p.id, e.currentTarget);
                    }}
                    onChange={(e) => onChange({ ...p, number: e.target.value.replace(/[^0-9]/g, '') })}
                    placeholder="#"
                    aria-label={t('Jersey number')}
                    aria-invalid={!!issue}
                    aria-describedby={issue ? `${issueId} ${entryHelpId}` : entryHelpId}
                    className={`${fieldClass} w-14 text-center px-1 ${issue ? 'border-bad' : ''}`}
                  />
                  <input
                    data-roster-name
                    value={p.name}
                    readOnly={fixed}
                    disabled={!included}
                    onBlur={(e) => {
                      if (!opponent) sort.endNumberEdit(p.id, e.currentTarget);
                    }}
                    aria-describedby={partlyEditable ? referenceHintId : entryHelpId}
                    title={partlyEditable ? t('Player details are used in match history.') : undefined}
                    onChange={(e) => onChange({ ...p, name: e.target.value })}
                    placeholder={opponent ? '' : t('Player {n}', { n: p.slot ?? originalIndex + 1 })}
                    aria-label={t('Player name')}
                    className={`${fieldClass} flex-1 min-w-20`}
                  />
                  <div className="flex gap-2 items-center">
                    <div
                      className="flex rounded-lg border border-line overflow-hidden"
                      role="group"
                      aria-label={t('Role')}
                      aria-describedby={partlyEditable ? referenceHintId : undefined}
                      title={partlyEditable ? t('Player details are used in match history.') : undefined}
                    >
                      {roles.map((role) => (
                        <button
                          key={role}
                          disabled={fixed || !included}
                          aria-pressed={p.role === role}
                          onClick={() => onChange({ ...p, role })}
                          className={`h-11 ${opponent ? 'w-8 shrink-0' : 'w-9'} font-display text-xs font-bold ${p.role === role && opponent ? 'bg-secondary text-background' : p.role === role ? 'bg-ink text-background' : 'text-mute'}`}
                        >
                          {t(ROLE_SHORT[role])}
                        </button>
                      ))}
                    </div>
                    {onToggle && !fullList && (
                      <button className={buttonClass} onClick={() => onToggle(p.id)}>
                        {t('Deselect')}
                      </button>
                    )}
                    {onRemove && (!canRemove || canRemove(p.id)) && (
                      <button
                        type="button"
                        data-roster-remove
                        className="size-11 shrink-0 rounded-lg border border-line"
                        aria-label={t(removeLabel)}
                        onClick={() => onRemove(p.id)}
                      >
                        <Trash2 className="w-4 h-4 mx-auto" />
                      </button>
                    )}
                  </div>
                </div>
                {issue && (
                  <p id={issueId} className="text-xs text-bad">
                    {t(issue)}
                  </p>
                )}
                {partlyEditable && (
                  <span id={referenceHintId} className="sr-only">
                    {t('Player details are used in match history.')}
                  </span>
                )}
                {fixed &&
                  !partlyEditable &&
                  (fullList ? (
                    <details className="text-xs text-mute">
                      <summary className="cursor-pointer">{t('Player details locked')}</summary>
                      <p>{t('Player details are used in match history.')}</p>
                    </details>
                  ) : (
                    <p className="text-xs text-mute">{t('Player details are used in match history.')}</p>
                  ))}
              </div>
              {fullList && statisticIds?.has(p.id) && (
                <span
                  role="img"
                  aria-label={t('Individual statistics available')}
                  title={t('Individual statistics available')}
                  className="flex h-11 items-center justify-center text-primary"
                >
                  <ChartNoAxesColumn aria-hidden="true" className="size-5" />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {available.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3">
          <h3 className="font-display font-bold uppercase">{t('Available players')}</h3>
          <div className="flex flex-wrap gap-2">
            {available.map((p, index) => (
              <button key={p.id} onClick={() => onToggle?.(p.id)} className={buttonClass}>
                + {playerLabel(p, index)}
              </button>
            ))}
          </div>
        </div>
      )}
      {addBelowList && addButton}
    </div>
  );
}
