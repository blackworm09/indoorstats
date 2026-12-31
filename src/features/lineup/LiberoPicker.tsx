import { useState, type ReactNode } from 'react';
import { t } from '../../shared/i18n/i18n';
import { pickPhaseLibero } from '../../domain/lineup/liberoPhase';
import { compareJerseys } from '../../domain/roster/roster';
import type { LiberoPhase } from '../../contracts/resume';
import type { Player, TeamSide } from '../../contracts/lineup';

interface LiberoChoice {
  key: string;
  number: string;
  name: string;
}
export interface LiberoSetup {
  mode: 'none' | 'one' | 'two';
  rec: string;
  def: string;
}
/** A player on court whom the libero can stand in for. */
export interface LiberoTarget {
  key: string;
  label: string;
  role: string;
}

/** Our events refer to player IDs, opponent events to jersey numbers. */
export const liberoChoices = (
  players: readonly Pick<Player, 'id' | 'number' | 'name' | 'role'>[],
  key: 'id' | 'number',
): LiberoChoice[] =>
  players
    .filter((p) => p.role === 'libero')
    .sort((a, b) => compareJerseys(a.number, b.number))
    .map((p) => ({ key: p[key], number: p.number.trim(), name: p.name.trim() }));

// Set or change the liberos during a set, in the same two taps as a sub: how many, then who.
// Below, whom she stands in for. A complete choice applies at once, an incomplete one changes nothing.
// Same three columns as court and bench: label, then two choices.
export function LiberoPicker({
  team,
  current,
  choices,
  targets,
  replaces,
  toggleTarget,
  suggest,
  rests = false,
  blocked = false,
  onApply,
}: {
  team: TeamSide;
  current: LiberoSetup;
  choices: LiberoChoice[];
  targets: LiberoTarget[];
  replaces: string[]; // target keys as played right now, or the suggestion for a first libero
  toggleTarget: (replaces: string[], key: string) => string[];
  suggest: boolean; // preselect by roster, until a libero was set or removed in this set
  rests?: boolean; // off until the next point
  blocked?: boolean;
  onApply: (next: LiberoSetup, replaces: string[]) => void;
}) {
  const [draft, setDraft] = useState<LiberoSetup | null>(null); // null = as played right now
  const [firstReplaces, setFirstReplaces] = useState<string[] | null>(null); // chosen before a first libero is set
  const playing = current.mode !== 'none';
  // No libero set yet: preselect as many as the match roster has. Nobody plays until a name is tapped.
  const suggested: LiberoSetup = {
    mode: !suggest ? 'none' : choices.length >= 2 ? 'two' : choices.length === 1 ? 'one' : 'none',
    rec: '',
    def: '',
  };
  const shown = draft ?? (playing ? current : suggested);
  const covers = (!playing && firstReplaces) || replaces;
  const on =
    team === 'own'
      ? 'border-emphasis border-primary bg-primary/10 text-primary'
      : 'border-emphasis border-secondary bg-secondary/10 text-secondary';
  const apply = (next: LiberoSetup) => {
    if (!covers.length) {
      setDraft(next);
      return;
    }
    setDraft(null);
    setFirstReplaces(null);
    if (JSON.stringify(next) !== JSON.stringify(current)) onApply(next, covers);
  };

  const chooseMode = (mode: 'one' | 'two') => {
    if (mode === shown.mode) {
      // tapped again: no libero
      if (playing && !draft) onApply({ mode: 'none', rec: '', def: '' }, covers);
      else setDraft(playing ? null : { mode: 'none', rec: '', def: '' });
    } else if (mode === current.mode) setDraft(null);
    else if (mode === 'one' && choices.length === 1) apply({ mode, rec: choices[0].key, def: '' });
    else setDraft({ mode, rec: '', def: '' });
  };
  const choose = (phase: LiberoPhase, key: string) => {
    if (shown.mode === 'one') return apply({ mode: 'one', rec: key, def: '' });
    // With exactly two liberos the other one takes the other phase. Picking her there swaps them.
    const pair =
      pickPhaseLibero(
        choices.map((c) => c.key),
        shown.rec || null,
        shown.def || null,
        phase,
        key,
      ) ?? (phase === 'rec' ? { rec: key, def: null } : { rec: null, def: key });
    if (pair.rec && pair.def) apply({ mode: 'two', rec: pair.rec, def: pair.def });
    else setDraft({ mode: 'two', rec: pair.rec ?? '', def: pair.def ?? '' });
  };
  const chooseTarget = (key: string) => {
    const next = toggleTarget(covers, key);
    if (!next.length) return; // a libero always stands in for someone
    if (playing) onApply(current, next);
    else setFirstReplaces(next);
  };

  const choice = 'min-h-control min-w-0 truncate rounded-control px-2 disabled:opacity-40';
  const modeButton = (mode: 'one' | 'two', label: string) => (
    <button
      type="button"
      data-libmode={mode}
      aria-pressed={shown.mode === mode}
      onClick={() => chooseMode(mode)}
      disabled={blocked || choices.length < (mode === 'two' ? 2 : 1)}
      className={`${choice} ${shown.mode === mode ? on : 'border border-line'}`}
    >
      {t(label)}
    </button>
  );
  const row = (phase: LiberoPhase, label?: string) => (
    <Row key={phase} label={label && t(label)} phase={phase}>
      {choices.map((c) => (
        <button
          key={c.key}
          type="button"
          disabled={blocked}
          data-libero-choice={c.key}
          aria-pressed={shown[phase] === c.key}
          onClick={() => choose(phase, c.key)}
          className={`${choice} ${shown[phase] === c.key ? on : 'border border-line'}`}
        >
          #{c.number}
          {c.name && ` ${c.name}`}
        </button>
      ))}
    </Row>
  );

  return (
    <section className="space-y-2.5 border-t border-line pt-4" data-team-libero>
      {choices.length === 0 ? (
        <Row label={t('Libero')}>
          <p className="col-span-2 flex items-center text-sm text-mute">{t('No libero in roster.')}</p>
        </Row>
      ) : (
        <>
          <Row label={t('Libero')}>
            {modeButton('one', 'One')}
            {modeButton('two', 'Two')}
          </Row>
          {shown.mode === 'one' && row('rec')}
          {shown.mode === 'two' && (
            <>
              {row('rec', 'Reception')}
              {row('def', 'Defence')}
            </>
          )}
          {shown.mode !== 'none' && (
            <>
              <div className="flex items-baseline justify-between gap-3 pt-1.5">
                <Label>{t('Replaces')}</Label>
                {rests && (
                  <span role="status" data-libero-rests className="text-sm text-mute">
                    {t('back after the next rally')}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-6 gap-2.5" data-libero-targets>
                {targets.map((x) => (
                  <button
                    key={x.key}
                    type="button"
                    disabled={blocked}
                    data-libero-target={x.key}
                    aria-pressed={covers.includes(x.key)}
                    onClick={() => chooseTarget(x.key)}
                    className={`flex min-h-control min-w-0 flex-col items-center justify-center rounded-control leading-tight disabled:opacity-40 ${covers.includes(x.key) ? on : 'border border-line'}`}
                  >
                    <span>{x.label}</span>
                    <span className="text-xs text-mute">{x.role}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

const Label = ({ children }: { children?: ReactNode }) => (
  <span className="font-display text-xs font-bold uppercase tracking-display text-mute">{children}</span>
);

function Row({ label, phase, children }: { label?: string; phase?: LiberoPhase; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2.5" data-libero-phase={phase}>
      <div className="flex items-center">
        <Label>{label}</Label>
      </div>
      <div className="col-span-2 grid grid-cols-2 gap-2.5">{children}</div>
    </div>
  );
}

/** The two phase buttons are shared by own and opponent lineup setup. */
export function LiberoPhaseButtons({
  team,
  phase,
  onPick,
}: {
  team: TeamSide;
  phase: LiberoPhase | null;
  onPick: (phase: LiberoPhase) => void;
}) {
  const active = team === 'own' ? 'border-primary bg-primary/10' : 'border-secondary bg-secondary/10';
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['def', 'rec'] as const).map((role) => (
        <button
          key={role}
          type="button"
          onClick={() => onPick(role)}
          data-libero-role={role}
          aria-pressed={phase === role}
          className={
            'h-14 rounded-lg border font-display text-lg font-bold uppercase ' +
            (phase === role ? active : 'border-line')
          }
        >
          {t(role === 'rec' ? 'Receive' : 'Defence')}
        </button>
      ))}
    </div>
  );
}
