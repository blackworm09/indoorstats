import { Plus, Trash2 } from 'lucide-react';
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
  onAdd?: () => void;
  onRemove?: (id: string) => void;
  opponent?: boolean;
  validationRoster?: Player[];
  selected?: string[];
  onToggle?: (id: string) => void;
  locked?: ReadonlySet<string>;
}

export function RosterEditor({ players, onChange, onAdd, selected, onToggle, locked, onRemove, opponent = false, validationRoster }: RosterEditorProps) {
  const active = selected === undefined ? players : players.filter(p => selected.includes(p.id));
  const sort = useRosterSort(active, true, '');
  const validation = selected === undefined && !opponent ? null : validateRoster(validationRoster ?? active);
  const roles = opponent ? ROLES.slice(3, 4).concat(ROLES.slice(0, 3), ROLES.slice(4)) : ROLES;
  const available = selected === undefined ? [] : players.filter(p => !selected.includes(p.id));

  return (
    <div className="space-y-3">
      {onAdd && <div className="flex items-center justify-between gap-2">
        <button onClick={onAdd} className={`${buttonClass} inline-flex items-center gap-2 border-dashed`}>
          <Plus className="w-4 h-4" /> {t('Add player')}
        </button>
        <span data-roster-count className={`font-display text-lg font-bold tabular-nums ${validation?.tooMany ? 'text-bad' : 'text-primary'}`}>
          {selected === undefined && !opponent ? countRosterPlayers(players) : `${active.length}/${MAX_MATCH_PLAYERS}`}
        </span>
      </div>}
      {validation?.tooMany && <p role="status" className="text-bad">{t('Select at most 14 players.')}</p>}
      <div className={opponent ? "grid gap-2 overflow-x-auto" : "grid gap-2 lg:grid-cols-2"}>
        {sort.rows.map(({ player: p, originalIndex }) => {
          const issue = validation?.duplicate.has(p.id) ? 'Duplicate jersey number' : validation?.missing.has(p.id) ? 'Jersey number required' : null;
          const fixed = locked?.has(p.id);
          const issueId = `jersey-${p.id}`;
          return (
            <div key={p.id} data-roster-row={p.id} className="space-y-1">
              <div className={opponent ? "flex min-w-[325px] gap-1 items-center" : "flex flex-wrap gap-2 items-center"}>
                <input type="text" inputMode="numeric" value={p.number} readOnly={fixed}
                  onFocus={() => sort.beginNumberEdit(p.id, p.number)}
                  onKeyDown={e => {
                    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey
                      && !e.nativeEvent.isComposing && sort.advanceToName(p.id, e.currentTarget)) e.preventDefault();
                  }}
                  onBlur={e => sort.endNumberEdit(p.id, e.currentTarget)}
                  onChange={e => onChange({ ...p, number: e.target.value.replace(/[^0-9]/g, '') })}
                  placeholder="#" aria-label={t('Jersey number')} aria-invalid={!!issue} aria-describedby={issue ? issueId : undefined}
                  className={`${inputClass} w-14 text-center px-1 ${issue ? 'border-bad' : ''}`} />
                <input data-roster-name value={p.name} readOnly={fixed} onChange={e => onChange({ ...p, name: e.target.value })}
                  placeholder={opponent ? '' : t('Player {n}', { n: p.slot ?? originalIndex + 1 })} aria-label={t('Player name')}
                  className={`${inputClass} flex-1 min-w-20`} />
                <div className="flex gap-2 items-center">
                  <div className="flex rounded-lg border border-line overflow-hidden" role="group" aria-label={t('Role')}>
                    {roles.map(role => (
                      <button key={role} disabled={fixed} aria-pressed={p.role === role} onClick={() => onChange({ ...p, role })}
                        className={`h-11 ${opponent ? "w-8 shrink-0" : "w-9"} font-display text-xs font-bold ${p.role === role && opponent ? "bg-secondary text-background" : p.role === role ? 'bg-ink text-background' : 'text-mute'}`}>
                        {t(ROLE_SHORT[role])}
                      </button>
                    ))}
                  </div>
                  {onToggle && <button className={buttonClass} onClick={() => onToggle(p.id)}>{t('Deselect')}</button>}
                  {onRemove && <button className="size-11 shrink-0 rounded-lg border border-line" aria-label={t('Remove player')}
                    onClick={() => onRemove(p.id)}><Trash2 className="w-4 h-4 mx-auto" /></button>}
                </div>
              </div>
              {issue && <p id={issueId} className="text-sm text-bad">{t(issue)}</p>}
              {fixed && <p className="text-xs text-mute">{t('Player details are used in match history.')}</p>}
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
