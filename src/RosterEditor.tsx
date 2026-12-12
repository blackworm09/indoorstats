import { ChartNoAxesColumn, Plus, Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { t } from './i18n';
import { Player, ROLES, ROLE_SHORT } from './types';
import { useRosterSort } from './rosterSort';
import { MAX_MATCH_PLAYERS, validateRoster } from './roster';
import { countRosterPlayers, playerLabel } from './utils';
import { newId } from './storage';

export function newRosterPlayer(players: Player[]): Player {
  return { id: newId('p'), name: '', number: '', role: 'outside', onCourt: false,
    slot: Math.max(0, ...players.map(p => p.slot ?? 0)) + 1 };
}

export const inputClass = 'min-w-0 bg-card border border-line rounded-lg h-11 px-3 outline-none focus-visible:border-primary';
export const buttonClass = 'min-h-11 px-4 rounded-lg border border-line font-display font-bold uppercase disabled:opacity-40';
export const primaryClass = `${buttonClass} bg-ink text-background`;

interface RosterEditorProps {
  players: Player[];
  onChange: (player: Player) => void;
  onAdd?: (player: Player) => void;
  onRemove?: (id: string) => void;
  opponent?: boolean;
  validationRoster?: Player[];
  selected?: string[];
  onToggle?: (id: string) => void;
  locked?: ReadonlySet<string>;
  checkboxList?: boolean;
  statisticIds?: ReadonlySet<string>;
  allowReferencedNumberEdit?: boolean;
}

export function RosterEditor({ players, onChange, onAdd, selected, onToggle, locked, onRemove, opponent = false, validationRoster, checkboxList = false, statisticIds, allowReferencedNumberEdit = false }: RosterEditorProps) {
  const active = selected === undefined ? players : players.filter(p => selected.includes(p.id));
  const fullList = checkboxList && selected !== undefined && !!onToggle;
  const sort = useRosterSort(fullList ? players : active, true, '');
  const validation = selected === undefined && !opponent ? null : validateRoster(validationRoster ?? active);
  // IDS-125 / IDS-129: selection changes must not reorder or shift the roster rows.
  const potentialValidation = fullList ? validateRoster(players) : null;
  const roles = opponent ? ROLES.slice(3, 4).concat(ROLES.slice(0, 3), ROLES.slice(4)) : ROLES;
  const fieldClass = opponent ? inputClass.replace('focus-visible:border-primary', 'focus-visible:border-secondary') : inputClass;
  const available = fullList || selected === undefined ? [] : players.filter(p => !selected.includes(p.id));
  const editor = useRef<HTMLDivElement>(null);
  const entryHelpId = useId();
  const pendingFocus = useRef<string | null>(null);
  const entryPaused = useRef(false);
  const canAdd = !!onAdd && ((selected === undefined && !opponent) || active.length < MAX_MATCH_PLAYERS);

  function addPlayer() {
    if (!canAdd || !onAdd) return;
    const player = newRosterPlayer(players);
    pendingFocus.current = player.id;
    onAdd(player);
  }

  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    const row = Array.from(editor.current?.querySelectorAll<HTMLElement>('[data-roster-row]') ?? [])
      .find(element => element.dataset.rosterRow === pendingFocus.current);
    if (!row) return;
    pendingFocus.current = null;
    row.querySelector<HTMLInputElement>('[data-roster-number]')?.focus();
    row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [players]);

  // IDS-128: keep a keyboard entry path through editable fields in displayed order.
  // Escape restores ordinary Tab order for checkboxes, roles and editor actions.
  function handleEntryKey(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLElement) || event.nativeEvent.isComposing
      || event.altKey || event.ctrlKey || event.metaKey || entryPaused.current) return;
    const fields = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>(
      'input:is([data-roster-number],[data-roster-name]):not(:disabled):not([readonly])',
    ));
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
      const player = active.find(p => p.id === id);
      const checked = validation ?? validateRoster(active);
      if (canAdd && player && !checked.missing.has(player.id) && !checked.duplicate.has(player.id)
        && (opponent || player.name.trim()) && !active.some(p => !p.number.trim() && !p.name.trim())) {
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

  return (
    <div ref={editor} className="space-y-3" onKeyDown={handleEntryKey}
      onBlur={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) entryPaused.current = false;
      }}
      onPointerDown={() => { entryPaused.current = false; }}>
      {onAdd && <div className="flex items-center justify-between gap-2">
        <button type="button" data-roster-add onClick={addPlayer} disabled={!canAdd}
          className={`${buttonClass} inline-flex items-center gap-2 border-dashed`}>
          <Plus className="w-4 h-4" /> {t('Add player')}
        </button>
        <span data-roster-count className={`font-display text-lg font-bold tabular-nums ${validation?.tooMany ? 'text-bad' : opponent ? 'text-secondary' : 'text-primary'}`}>
          {selected === undefined && !opponent ? countRosterPlayers(players) : `${active.length}/${MAX_MATCH_PLAYERS}`}
        </span>
      </div>}
      <p className="text-sm text-mute" id={entryHelpId}>{t('Press Escape in a player field to reach other controls with Tab.')}</p>
      {(validation?.tooMany || potentialValidation?.tooMany) && (
        <p role="status" aria-hidden={!validation?.tooMany}
          className={`text-bad ${validation?.tooMany ? '' : 'invisible'}`}>{t('Select at most 14 players.')}</p>
      )}
      <div className={fullList ? 'grid gap-2' : opponent ? 'grid gap-2 overflow-x-auto' : 'grid gap-2 lg:grid-cols-2'}>
        {sort.rows.map(({ player: p, originalIndex }) => {
          const issue = validation?.duplicate.has(p.id) ? 'Duplicate jersey number' : validation?.missing.has(p.id) ? 'Jersey number required' : null;
          const potentialIssue = potentialValidation?.duplicate.has(p.id) ? 'Duplicate jersey number'
            : potentialValidation?.missing.has(p.id) ? 'Jersey number required' : null;
          const fixed = locked?.has(p.id);
          const included = !fullList || !!selected?.includes(p.id);
          const issueId = `jersey-${p.id}`;
          const referenceHintId = `roster-reference-${p.id}`;
          const numberFixed = fixed && !allowReferencedNumberEdit;
          return (
            <div key={p.id} data-roster-row={p.id} className={fullList ? 'grid grid-cols-[2.75rem_minmax(0,1fr)_1.5rem] items-start gap-2 border-b border-line pb-2' : 'space-y-1'}>
              {fullList && <label className="flex size-11 items-center justify-center cursor-pointer">
                <input type="checkbox" checked={included} onChange={() => onToggle?.(p.id)}
                  aria-label={t('Include {player} in match roster', { player: playerLabel(p, originalIndex) })}
                  className={`size-5 cursor-pointer ${opponent ? 'accent-secondary' : 'accent-primary'}`} />
              </label>}
              <div className={included ? 'min-w-0 space-y-1' : 'min-w-0 space-y-1 opacity-60'}>
                <div className={opponent && !fullList ? 'flex min-w-[325px] gap-1 items-center' : 'flex flex-wrap gap-2 items-center'}>
                  <input data-roster-number type="text" inputMode="numeric" value={p.number} readOnly={numberFixed} disabled={!included}
                    onFocus={() => { if (!numberFixed) sort.beginNumberEdit(p.id, p.number); }}
                    onBlur={e => { if (opponent || fixed) sort.endNumberEdit(p.id, e.currentTarget); }}
                    onChange={e => onChange({ ...p, number: e.target.value.replace(/[^0-9]/g, '') })}
                    placeholder="#" aria-label={t('Jersey number')} aria-invalid={!!issue} aria-describedby={issue ? `${issueId} ${entryHelpId}` : entryHelpId}
                    className={`${fieldClass} w-14 text-center px-1 ${issue ? 'border-bad' : ''}`} />
                  <input data-roster-name value={p.name} readOnly={fixed} disabled={!included}
                    onBlur={e => { if (!opponent) sort.endNumberEdit(p.id, e.currentTarget); }}
                    aria-describedby={fixed && allowReferencedNumberEdit ? referenceHintId : entryHelpId}
                    title={fixed && allowReferencedNumberEdit ? t('Player details are used in match history.') : undefined} onChange={e => onChange({ ...p, name: e.target.value })}
                    placeholder={opponent ? '' : t('Player {n}', { n: p.slot ?? originalIndex + 1 })} aria-label={t('Player name')}
                    className={`${fieldClass} flex-1 min-w-20`} />
                  <div className="flex gap-2 items-center">
                    <div className="flex rounded-lg border border-line overflow-hidden" role="group" aria-label={t('Role')}
                      aria-describedby={fixed && allowReferencedNumberEdit ? referenceHintId : undefined}
                      title={fixed && allowReferencedNumberEdit ? t('Player details are used in match history.') : undefined}>
                      {roles.map(role => (
                        <button key={role} disabled={fixed || !included} aria-pressed={p.role === role} onClick={() => onChange({ ...p, role })}
                          className={`h-11 ${opponent ? "w-8 shrink-0" : "w-9"} font-display text-xs font-bold ${p.role === role && opponent ? "bg-secondary text-background" : p.role === role ? 'bg-ink text-background' : 'text-mute'}`}>
                          {t(ROLE_SHORT[role])}
                        </button>
                      ))}
                    </div>
                    {onToggle && !fullList && <button className={buttonClass} onClick={() => onToggle(p.id)}>{t('Deselect')}</button>}
                    {onRemove && <button className="size-11 shrink-0 rounded-lg border border-line" aria-label={t('Remove player')}
                      onClick={() => onRemove(p.id)}><Trash2 className="w-4 h-4 mx-auto" /></button>}
                  </div>
                </div>
                {(issue || potentialIssue) && <p id={issueId} aria-hidden={!issue}
                  className={`text-sm text-bad ${issue ? '' : 'invisible'}`}>{t(issue || potentialIssue!)}</p>}
                {fixed && allowReferencedNumberEdit && <span id={referenceHintId} className="sr-only">{t('Player details are used in match history.')}</span>}
                {fixed && !allowReferencedNumberEdit && (fullList ? <details className="text-xs text-mute">
                  <summary className="cursor-pointer">{t('Player details locked')}</summary>
                  <p>{t('Player details are used in match history.')}</p>
                </details> : <p className="text-xs text-mute">{t('Player details are used in match history.')}</p>)}
              </div>
              {fullList && statisticIds?.has(p.id) && (
                <span role="img" aria-label={t('Individual statistics available')} title={t('Individual statistics available')}
                  className="flex h-11 items-center justify-center text-primary">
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
              <button key={p.id} onClick={() => onToggle?.(p.id)} className={buttonClass}>+ {playerLabel(p, index)}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
