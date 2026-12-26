import { useState } from 'react';
import { t } from './i18n';
import { buttonClass, inputClass, primaryClass, RosterEditor } from './RosterEditor';
import { newId } from './storage';
import type { Team } from './types';
import { FullscreenButton } from './FullscreenButton';
import { SetupActionBar, SetupCancelButton } from './SetupActionBar';

export function TeamManagement({
  teams,
  onSave,
  onClose,
  confirmDefault,
}: {
  teams: Team[];
  onSave: (teams: Team[]) => void;
  onClose: () => void;
  confirmDefault: (name: string, change: () => void) => void;
}) {
  const [draft, setDraft] = useState(teams);
  const [selected, setSelected] = useState(teams.find((t) => t.isDefault)?.id ?? teams[0]?.id);
  const team = draft.find((t) => t.id === selected);
  const updateTeam = (patch: Partial<Team>) =>
    setDraft((prev) => prev.map((x) => (x.id === selected ? { ...x, ...patch } : x)));
  const addTeam = () => {
    const next: Team = { id: newId('t'), name: t('Team {n}', { n: draft.length + 1 }), players: [], subLimit: 8 };
    setDraft((prev) => [...prev, next]);
    setSelected(next.id);
  };
  const toggleDefault = () => {
    if (!team) return;
    const old = draft.find((x) => x.isDefault);
    const change = () =>
      setDraft((prev) => prev.map((x) => ({ ...x, isDefault: x.id === team.id && !team.isDefault })));
    if (old && old.id !== team.id) confirmDefault(old.name || t('Team'), change);
    else change();
  };

  return (
    <div className="h-full flex flex-col bg-background text-ink" data-team-management>
      <header className="shrink-0 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-2 sm:px-8">
        <h1 className="font-display text-3xl font-bold uppercase">{t('Teams')}</h1>
        <div className="flex items-center gap-2">
          <FullscreenButton />
          <SetupCancelButton onClose={onClose} />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto space-y-5 p-5 sm:px-8">
          <div className="flex flex-wrap gap-2">
            {draft.map((x) => (
              <button
                key={x.id}
                aria-pressed={x.id === selected}
                onClick={() => setSelected(x.id)}
                className={`${buttonClass} ${x.id === selected ? 'border-primary text-primary' : ''}`}
              >
                {x.name || t('Team')}
                {x.isDefault && ` · ${t('Default team')}`}
              </button>
            ))}
            <button onClick={addTeam} className={buttonClass}>
              + {t('Team')}
            </button>
          </div>
          {team && (
            <>
              <div data-team-context className="sticky top-0 z-20 -mx-5 bg-background px-5 py-2 sm:-mx-8 sm:px-8">
                <input
                  aria-label={t('Team name')}
                  value={team.name}
                  onChange={(e) => updateTeam({ name: e.target.value })}
                  className={`${inputClass} w-full max-w-lg`}
                />
              </div>
              <div className="flex flex-wrap gap-3 py-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!team.isDefault}
                    onChange={toggleDefault}
                    className="size-5 accent-primary"
                  />
                  {t('Default team')}
                </label>
                <div className="flex items-center gap-2">
                  <span>{t('Subs per set')}</span>
                  <button
                    onClick={() => updateTeam({ subLimit: Math.max(0, team.subLimit - 1) })}
                    className={buttonClass}
                    aria-label="−"
                  >
                    −
                  </button>
                  <output>{team.subLimit}</output>
                  <button
                    onClick={() => updateTeam({ subLimit: team.subLimit + 1 })}
                    className={buttonClass}
                    aria-label="+"
                  >
                    +
                  </button>
                </div>
              </div>
              <RosterEditor
                key={team.id}
                players={team.players}
                addBelowList
                onChange={(player) =>
                  updateTeam({ players: team.players.map((p) => (p.id === player.id ? player : p)) })
                }
                onAdd={(player) => updateTeam({ players: [...team.players, player] })}
              />
            </>
          )}
        </div>
      </div>
      <SetupActionBar navigation={{}}>
        <button onClick={() => onSave(draft)} className={primaryClass}>
          {t('Save')}
        </button>
      </SetupActionBar>
    </div>
  );
}
