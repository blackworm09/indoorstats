import { t } from './i18n';
import { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Delete, X } from 'lucide-react';
import { COURT_LAYOUT, GameState, OppCat as OppCatT, OppLibero, OppLineup, OpponentRosterPlayer, OppRole, ROLE_SHORT } from './types';
import { catAt, effOf, Line, numsOf, OPP_CATS, oppAtRotation, OppCourt, OppSelection, oppDistribution, oppPassRows, OppPhase, oppSlotShares } from './opp';
import { compareJerseys } from './roster';
import { opponentCourtRole, opponentStartingOrdinals, validOpponentLibero, validOpponentLineup, placeOpponentStarter } from './opponentRoster';
import { buttonClass, MatchRosterLimitNotice } from './RosterEditor';
import { PASS_SCALE, TONE_CLASS } from './shared/ui/ratingScales';
import { isExpectedReceiver } from './receptionGuidance';
import { toggleReplacedSlotByRow } from './liberoSelection';
import { LineupPlayerCard } from './LineupPlayerCard';
import { pickPhaseLibero, nextLiberoPhase, type LiberoPhase } from './liberoPhase';
import { LineupHeader, MatchHomeButton, SetupActionBar, SetupLink } from './SetupActionBar';
import { suggestStartingRoles } from './lineupSuggestions';
import type { OppLineupDraft } from './resumeContext';

const ROLES: OppRole[] = ['S', 'OH', 'MB', 'OPP'];
const pct = (v: number | null) => (v === null ? '–' : `${v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100))}%`);
const effTone = (v: number | null) => (v === null ? 'text-mute' : v >= 0.3 ? 'text-good' : v < 0 ? 'text-bad' : 'text-ink');
export const heat = (p: number) => `rgba(178,123,255,${(0.05 + 0.85 * Math.min(p, 1)).toFixed(2)})`;

// ---------- Keypad ----------
export function Keypad({ value, onChange, onOk, okLabel, unknown }: {
  value: string; onChange: (v: string) => void; onOk: () => void; okLabel: string; unknown?: () => void;
}) {
  const key = 'h-14 lg:h-[60px] rounded-lg border font-display font-bold';
  return (
    <div className="space-y-2" data-keypad>
      <div className="h-14 lg:h-[60px] rounded-lg border-2 border-secondary flex items-center justify-center font-display text-4xl font-bold text-secondary" data-keypad-value>
        {value}<span className="w-0.5 h-8 bg-secondary ml-1" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => (
          <button key={k} onClick={() => onChange((value === '?' ? '' : value).slice(0, 2) + k)} data-key={k} className={`${key} border-line text-2xl`}>{k}</button>
        ))}
        <button onClick={() => onChange(value.slice(0, -1))} aria-label={t('Delete')} className={`${key} border-line flex items-center justify-center`}><Delete className="w-6 h-6" /></button>
        <button onClick={() => onChange((value === '?' ? '' : value).slice(0, 2) + '0')} data-key="0" className={`${key} border-line text-2xl`}>0</button>
        <button onClick={onOk} disabled={!value} data-key="ok" className={`${key} border-secondary bg-secondary text-[#0D0F12] text-lg disabled:opacity-35`}>{okLabel}</button>
      </div>
      {unknown && <button onClick={unknown} data-key="unknown" className="w-full h-12 rounded-lg border border-line font-display text-sm font-bold tracking-[0.1em] uppercase">? {t('Unknown')}</button>}
    </div>
  );
}

const RoleChips = ({ value, onPick }: { value: OppRole; onPick: (r: OppRole) => void }) => (
  <div className="grid grid-cols-4 gap-2">
    {ROLES.map(r => (
      <button key={r} onClick={() => onPick(r)} data-role={r}
        className={`h-12 rounded-lg font-display text-base font-bold tracking-[0.08em] ${value === r ? 'border-[1.5px] border-secondary text-secondary' : 'border border-line'}`}>{t(r)}</button>
    ))}
  </div>
);

export function OppPlayerCards({ players, onPick, current, suggested = false }: {
  players: OpponentRosterPlayer[];
  onPick: (player: OpponentRosterPlayer) => void;
  current?: string;
  suggested?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {players.map(p => (
        <button key={p.id} onClick={() => onPick(p)} aria-pressed={p.number === current}
          data-lineup-suggested={suggested ? '1' : undefined}
          className={`min-h-11 px-4 rounded-lg min-w-0 text-left font-display font-bold uppercase ${
            p.number === current
              ? 'border-2 border-secondary bg-secondary/10 text-secondary'
              : suggested
                ? 'border-[1.5px] border-secondary'
                : 'border border-line'
          }`}>
          #{p.number} {t(ROLE_SHORT[p.role])}{p.name.trim() ? ' - ' + p.name.trim() : ''}
        </button>
      ))}
    </div>
  );
}

type OppLiberoDraft = { libero: OppLibero; field: 'rec' | 'def'; number: string };

function OppLiberoPanel({ libero, onChange, slots, roster, field, setField, draft, setDraft }: {
  libero: OppLibero; onChange: (l: OppLibero) => void;
  slots: { slot: number; label: string }[]; roster?: OpponentRosterPlayer[];
  field: OppLiberoDraft['field']; setField: (field: OppLiberoDraft['field']) => void;
  draft: string; setDraft: (draft: string) => void;
}) {
  const liberos = roster?.filter(p => p.role === 'libero').sort((a, b) => compareJerseys(a.number, b.number));
  const selectNumber = (number: string) => {
    onChange({ ...libero, [field]: number });
    setDraft('');
    if (libero.mode === 'two' && field === 'rec') setField('def');
  };
  const choice = (mode: OppLibero['mode'], label: string, value: string) => (
    <button onClick={() => { onChange({ ...libero, mode }); setField('rec'); setDraft(''); }} disabled={liberos !== undefined && liberos.length < (mode === 'two' ? 2 : mode === 'one' ? 1 : 0)} data-libmode={mode}
      className={`flex-1 rounded-lg p-3 text-left flex flex-col gap-0.5 disabled:opacity-40 ${libero.mode === mode ? 'border-[1.5px] border-secondary' : 'border border-line'}`}>
      <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-mute">{t(label)}</span>
      <span className="font-display text-lg font-bold uppercase leading-tight">{t(value)}</span>
    </button>
  );
  const numBtn = (f: 'rec' | 'def', label: string) => (
    <div className="flex items-center gap-2">
      {label && <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t(label)}</span>}
      <button onClick={() => { setField(f); setDraft(''); }} data-libfield={f}
        className={`h-12 min-w-[88px] px-4 rounded-lg font-display text-xl font-bold text-secondary ${field === f ? 'border-2 border-secondary' : 'border-[1.5px] border-secondary/50'}`}>
        {libero[f] ? `#${libero[f]}` : '+'}
      </button>
    </div>
  );
  const toggle = (slot: number) => {
    const has = libero.replaces.includes(slot);
    onChange({ ...libero, replaces: has ? libero.replaces.filter(x => x !== slot) : [...libero.replaces, slot].slice(-2) });
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {choice('none', 'None', 'Libero')}{choice('one', 'One libero', 'All set')}{choice('two', 'Two liberos', 'By phase')}
      </div>
      {libero.mode !== 'none' && (
        <>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {libero.mode === 'two' ? <>{numBtn('rec', 'Reception')}{numBtn('def', 'Defence')}</> : numBtn('rec', '')}
          </div>
          <div className="flex flex-wrap gap-2" data-lib-replaces>
            {slots.map(s => (
              <button key={s.slot} onClick={() => toggle(s.slot)} data-replace={s.slot}
                className={`h-10 px-3 rounded-lg font-display text-sm font-bold ${libero.replaces.includes(s.slot) ? 'border-[1.5px] border-secondary text-secondary' : 'border border-line text-mute'}`}>{s.label}</button>
            ))}
          </div>
          {liberos ? (
            <OppPlayerCards players={liberos.filter(p => libero.mode !== 'two' || p.number !== libero[field === 'rec' ? 'def' : 'rec'])}
              current={libero[field]} onPick={p => selectNumber(p.number)} />
          ) : (
            <div className="max-w-[300px]">
              <Keypad value={draft} onChange={setDraft} okLabel="OK" onOk={() => selectNumber(draft)}
                unknown={() => { onChange({ ...libero, [field]: '?' }); setDraft(''); }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------- Their lineup: one page, libero chosen below the court (IDS-130) ----------
const defaultOppReplaces = (roles: OppRole[]) => {
  const middles = roles.map((r, i) => (r === 'MB' ? i : -1)).filter(i => i >= 0).slice(0, 2);
  return middles.length ? middles : [2, 5];
};

export function OppLineupSheet({ setNum, initial, onSave, onClose, roster, onBackToRoster, current, setupTitle, backLabel, initialPendingLibero, editor, onPause }: {
  current?: boolean;
  setNum: number; initial: OppLineup; onSave: (l: OppLineup) => void; onClose: (dirty?: boolean) => void;
  roster?: OpponentRosterPlayer[]; onBackToRoster?: (draft: OppLineupDraft) => void;
  editor?: OppLineupDraft;
  onPause?: (draft: OppLineupDraft) => void;
  setupTitle?: string;
  backLabel?: string;
  initialPendingLibero?: string;
}) {
  const reapplyLiberoDefaults = useRef(editor?.reapplyReplacements ?? (!!setupTitle && initial.libero.mode !== 'none'
    && initial.libero.replaces.length === 0 && initial.nums.some(n => !n)));
  const [lu, setLu] = useState<OppLineup>(() => editor?.lineup ?? (
    initial.libero.mode !== 'none' && initial.libero.replaces.length === 0 && !reapplyLiberoDefaults.current
      ? { ...initial, libero: { ...initial.libero, replaces: defaultOppReplaces(initial.roles) } }
      : initial
  ));
  const firstEmpty = lu.nums.findIndex(n => !n);
  const [slot, setSlot] = useState<number | null>(editor ? editor.slot : firstEmpty >= 0 ? firstEmpty : null);
  const [draft, setDraft] = useState(editor?.number ?? '');
  const [libDraft, setLibDraft] = useState(editor?.liberoNumber ?? '');
  const [pending, setPending] = useState<string | null>(() => editor ? editor.pending
    : initial.libero.mode === 'two' ? initialPendingLibero ?? null : null);
  const [selectedPhase, setSelectedPhase] = useState<LiberoPhase | null>(editor?.phase ?? null);
  const phaseFirst = roster !== undefined && !current;
  const phase = selectedPhase ?? nextLiberoPhase(lu.libero.rec, lu.libero.def);
  // IDS-134 RV-B01: include unfinished lineup and libero choices when cancelling setup.
  const draftSnapshot = JSON.stringify({ lu, draft, libDraft, pending, selectedPhase });
  const [initialDraftSnapshot] = useState(draftSnapshot);
  const editorSnapshot: OppLineupDraft = { lineup: lu, slot, number: draft, liberoNumber: libDraft, pending,
    phase: selectedPhase, reapplyReplacements: reapplyLiberoDefaults.current };
  const filled = lu.nums.filter(Boolean).length;
  const lib = lu.libero;
  const ordinals = setupTitle ? opponentStartingOrdinals(lu) : [];
  // IDS-146 RV-B05: occupied starters remain visible, like own players.
  // Keep the existing current-court candidate restrictions.
  const allowStarterSwap = roster !== undefined && !current;
  const candidates = slot === null ? [] : roster?.filter(p =>
    opponentCourtRole(p) && (allowStarterSwap
      || p.number === lu.nums[slot] || !lu.nums.includes(p.number)))
    .sort((a, b) => compareJerseys(a.number, b.number));
  const liberoCards = roster?.filter(p => p.role === 'libero').sort((a, b) => compareJerseys(a.number, b.number));
  const suggestedRoles = slot === null || roster === undefined ? []
    : suggestStartingRoles(lu.nums.map((number, i) => number && number !== '?' ? lu.roles[i] : undefined), slot);
  const suggested = candidates?.filter(p => {
    const role = opponentCourtRole(p);
    return role !== undefined && suggestedRoles.includes(role);
  }) ?? [];
  const others = candidates?.filter(p => !suggested.includes(p)) ?? [];
  const put = (num: string, role = slot === null ? 'S' as OppRole : lu.roles[slot]) => {
    if (slot === null) return;
    const next = allowStarterSwap
      ? placeOpponentStarter(lu, slot, num, role)
      : {
        ...lu,
        nums: lu.nums.map((n, i) => i === slot ? num : n),
        roles: lu.roles.map((r, i) => i === slot ? role : r),
      };

    if (!next) return;

    const { nums, roles } = next;
    const restoreReplacements = reapplyLiberoDefaults.current && nums.every(Boolean);
    if (restoreReplacements) reapplyLiberoDefaults.current = false;

    setLu({
      ...next,
      libero: restoreReplacements
        ? { ...next.libero, replaces: defaultOppReplaces(roles) }
        : next.libero,
    });
    setDraft('');
    for (let k = 1; k <= 6; k++) { const i = (slot + k) % 6; if (!nums[i]) { setSlot(i); return; } }
    setSlot(null);
  };
  const clearAll = () => {
    reapplyLiberoDefaults.current = lib.mode !== 'none';
    setLu({ ...lu, nums: lu.nums.map(() => ''), libero: { ...lib, replaces: [] } });
    setDraft('');
    setSlot(0);
  };
  const setLib = (next: Partial<OppLibero>) => setLu({ ...lu, libero: { ...lib, ...next } });
  const chooseMode = (mode: OppLibero['mode']) => {
    reapplyLiberoDefaults.current = false;
    setPending(null); setSelectedPhase(null); setLibDraft('');
    setLu({ ...lu, libero: { mode, rec: '', def: '', replaces: mode === 'none' ? [] : defaultOppReplaces(lu.roles) } });
  };
  const tapNumber = (num: string) => {
    setLibDraft('');
    if (!num) return;
    if (lib.mode === 'one') return setLib({ rec: lib.rec === num ? '' : num });
    if (phaseFirst && !pending) {
      if (!phase) {
        if (lib.rec === num) setLib({ rec: '' });
        else if (lib.def === num) setLib({ def: '' });
        return;
      }
      const next = pickPhaseLibero(liberoCards?.map(p => p.number) ?? [], lib.rec, lib.def, phase, num);
      if (next) { setLib({ rec: next.rec ?? '', def: next.def ?? '' }); setSelectedPhase(null); }
      return;
    }
    if (lib.rec === num) return setLib({ rec: '' });
    if (lib.def === num) return setLib({ def: '' });
    if (pending === num) return setPending(null);
    if (lib.rec && lib.def) return;
    if (lib.rec) return setLib({ def: num }); // second libero gets the other role
    if (lib.def) return setLib({ rec: num });
    setPending(num);
  };
  const pickRole = (role: 'rec' | 'def') => {
    if (!pending) return;
    if (phaseFirst) {
      const next = pickPhaseLibero(liberoCards?.map(p => p.number) ?? [], lib.rec, lib.def, role, pending);
      if (next) setLib({ rec: next.rec ?? '', def: next.def ?? '' });
    } else setLib({ [role]: pending });
    setPending(null);
    setSelectedPhase(null);
  };
  const anyLibero = lib.mode !== 'none' && !!(lib.rec || lib.def);
  const liberoComplete = lib.mode === 'none'
    || (!pending && !!lib.rec && lib.replaces.length > 0 && (lib.mode === 'one' || (!!lib.def && lib.def !== lib.rec)));
  const canGo = filled === 6 && liberoComplete && (roster === undefined || validOpponentLineup(lu, roster));
  const pickBtn = (p: OpponentRosterPlayer, suggested: boolean) => {
    const at = lu.nums.indexOf(p.number);
    const here = slot !== null && at === slot;

    return <LineupPlayerCard key={p.id} number={p.number} name={p.name} role={p.role} side="opponent"
      suggested={suggested} selected={here}
      occupiedPosition={allowStarterSwap && at >= 0 && !here ? at + 1 : undefined}
      onPick={() => put(p.number, opponentCourtRole(p))} />;
  };
  const replaceMode = filled === 6 && slot === null && anyLibero && !pending;
  const label = (text: string, accent = false) => (
    <span className={`font-display text-xs font-bold tracking-[0.14em] uppercase ${accent ? 'text-secondary' : 'text-mute'}`}>{text}</span>
  );
  const choice = (mode: OppLibero['mode'], title: string, value: string, disabled: boolean) => (
    <button onClick={() => chooseMode(mode)} disabled={disabled} data-libmode={mode}
      className={`flex-1 rounded-lg p-3 text-left flex flex-col gap-0.5 disabled:opacity-40 ${lib.mode === mode ? 'border-[1.5px] border-secondary' : 'border border-line'}`}>
      <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-mute">{t(title)}</span>
      <span className="font-display text-lg font-bold uppercase leading-tight">{t(value)}</span>
    </button>
  );
  const tagFor = (num: string) => pending === num ? t('Choose role')
    : lib.rec === num ? t(lib.mode === 'one' ? 'All set' : 'Receive') : lib.def === num ? t('Defence') : '';
  const replacedText = lib.replaces.map(s => `${lu.nums[s] ? `#${lu.nums[s]}` : `P${s + 1}`} (${t(lu.roles[s])})`).join(` ${t('and')} `);
  return (
    <div className="fixed inset-0 z-[125] bg-background flex flex-col" data-opp-lineup>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }}
        className="flex-1 min-h-0 flex flex-col">
        <LineupHeader onHome={onPause && (() => onPause(editorSnapshot))}
          onClose={setupTitle ? () => onClose(draftSnapshot !== initialDraftSnapshot) : onClose} clear={setupTitle ? { run: clearAll, disabled: filled === 0 } : undefined}>
          {setupTitle ? <span className="text-secondary">{setupTitle}</span> : <>{t('Set {n}', { n: setNum })} · <span className="text-secondary">{t('Opponent')}</span></>}
        </LineupHeader>
        <div className="min-h-0 flex-1 flex flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" data-lineup-content>
        <section className="shrink-0 lg:w-[46%] lg:overflow-y-auto p-4 lg:p-7 flex flex-col gap-4 lg:gap-5 border-b lg:border-b-0 lg:border-r border-line">
          {current && <p className="text-sm text-mute">{t('Enter the current court positions.')}</p>}
          <div className="border-t-[3px] border-secondary pt-4">
            {COURT_LAYOUT.map((row, r) => (
              <div key={r} className={`grid grid-cols-3 gap-2 ${r === 1 ? 'mt-4 pt-4 border-t border-dashed border-line' : ''}`}>
                {row.map(pos => {
                  const i = pos - 1;
                  const n = lu.nums[i];
                  const name = !current ? roster?.find(p => p.number === n)?.name.trim() : undefined;
                  const active = slot === i;
                  const isLib = anyLibero && lib.replaces.includes(i);
                  const onClick = replaceMode
                    ? () => setLib({ replaces: toggleReplacedSlotByRow(lib.replaces, i) })
                    : () => { setSlot(i); setDraft(''); };
                  return (
                    <button key={pos} onClick={onClick} data-opp-pos={pos} data-libero-replaced={isLib ? '1' : '0'}
                      className={`h-20 lg:h-24 rounded-lg flex flex-col items-center justify-center gap-0.5 ${active ? 'border-2 border-secondary' : isLib ? 'border-[1.5px] border-secondary bg-secondary/10' : n ? 'border border-line' : 'border border-dashed border-mute'}`}>
                      <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                      {n ? <span title={name ? `#${n} ${name}` : undefined} className={`font-display font-bold leading-none truncate max-w-full px-1 ${name ? 'text-xl uppercase' : 'text-3xl'}`}>{name ? `#${n} ${name}` : n}</span>
                        : <span className={`font-display text-2xl font-medium ${active ? 'text-secondary' : 'text-mute'}`}>+</span>}
                      {n && <span data-opp-starting-role className={`font-display text-[11px] font-bold tracking-[0.1em] ${isLib ? 'text-secondary' : 'text-mute'}`}>{t(lu.roles[i])}{ordinals[i] ?? ''}{isLib ? ' · L ✓' : ''}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
        <section className="min-w-0 flex-none p-4 lg:p-6 flex flex-col gap-3 lg:flex-1 lg:overflow-y-auto">
          {slot !== null ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">P{slot + 1}</span>
                {filled === 6 && <button className={buttonClass} data-picker-done onClick={() => { setSlot(null); }}>{t('Done')}</button>}
              </div>
              {candidates ? (
                <>
                  {suggested.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-secondary">{t('Suggested')} · {suggestedRoles.map(role => t(role)).join(' / ')}</span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{suggested.map(p => pickBtn(p, true))}</div>
                    </div>
                  )}
                  {others.length > 0 && (
                    <div className="space-y-2">
                      {suggested.length > 0 && (
                        <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Others')}</span>
                      )}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{others.map(p => pickBtn(p, false))}</div>
                    </div>
                  )}
                  {!!lu.nums[slot] && <button className={buttonClass} onClick={() =>
                    setLu({ ...lu, nums: lu.nums.map((n, i) => i === slot ? '' : n) })}>{t('Clear')}</button>}
                </>
              ) : (<>
                <RoleChips value={lu.roles[slot]} onPick={r => { const roles = [...lu.roles]; roles[slot] = r; setLu({ ...lu, roles }); }} />
                <div className="max-w-[420px] w-full"><Keypad value={draft} onChange={setDraft} onOk={() => put(draft)} okLabel="OK →" unknown={() => put('?')} /></div>
              </>)}
            </>
          ) : filled === 6 ? (
            <div className="flex flex-col gap-3" data-libero-panel>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">{t('Libero')}</span>
                {lib.mode !== 'none' && <button className={buttonClass} data-libero-reset onClick={() => chooseMode('none')}>{t('Reset')}</button>}
              </div>
              <div className="flex gap-2">
                {choice('one', 'One libero', 'All set', liberoCards !== undefined && liberoCards.length < 1)}
                {choice('two', 'Two liberos', 'By phase', liberoCards !== undefined && liberoCards.length < 2)}
              </div>
              {phaseFirst && lib.mode === 'two' && !pending && (
                <>
                  {label(t('Choose role'), true)}
                  <div className="grid grid-cols-2 gap-2">
                    {(['def', 'rec'] as const).map(role => (
                      <button key={role} type="button" onClick={() => setSelectedPhase(role)} data-libero-role={role}
                        aria-pressed={phase === role} className={`h-14 rounded-lg border font-display text-lg font-bold uppercase ${phase === role ? 'border-secondary bg-secondary/10' : 'border-line'}`}>
                        {t(role === 'rec' ? 'Receive' : 'Defence')}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {lib.mode !== 'none' && (!phaseFirst || lib.mode === 'one' || phase || anyLibero || pending) && (
                <>
                  {label(lib.mode === 'one' ? t('Which libero?') : phaseFirst && phase ? t(phase === 'rec' ? 'Receive' : 'Defence') : lib.rec && lib.def ? t('Two liberos') : (lib.rec || lib.def) ? t('Second libero · gets the other role') : t('First libero'))}
                  {liberoCards ? (
                    <div className="flex flex-wrap gap-2">
                      {liberoCards.filter(p => !phaseFirst || lib.mode === 'one' || phase || pending || lib.rec === p.number || lib.def === p.number).map(p => {
                        const on = lib.rec === p.number || lib.def === p.number || pending === p.number;
                        const tag = tagFor(p.number);
                        return (
                          <button key={p.id} onClick={() => tapNumber(p.number)} data-libero-pick={p.number} aria-pressed={on}
                            disabled={phaseFirst && lib.mode === 'two' && !!phase && liberoCards.length > 2 && (phase === 'rec' ? lib.def : lib.rec) === p.number}
                            className={`min-w-[120px] max-w-full h-14 px-4 rounded-lg flex flex-col items-start justify-center disabled:opacity-40 ${on ? 'border-[1.5px] border-secondary bg-secondary/10' : 'border border-line'}`}>
                            <span title={`#${p.number} ${p.name.trim()}`.trim()} className="font-display text-xl font-bold leading-tight truncate max-w-full">#{p.number}{p.name.trim() ? <span className="text-mute text-xs ml-1.5 uppercase">{p.name.trim()}</span> : null}</span>
                            {tag && <span className="font-display text-[11px] font-bold tracking-[0.1em] uppercase text-secondary">{tag}</span>}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {[lib.rec, lib.def, pending].filter((n): n is string => !!n).map(n => (
                          <button key={n} onClick={() => tapNumber(n)} data-libero-pick={n}
                            className="min-w-[120px] h-14 px-4 rounded-lg flex flex-col items-start justify-center border-[1.5px] border-secondary bg-secondary/10">
                            <span className="font-display text-xl font-bold leading-tight">#{n}</span>
                            <span className="font-display text-[11px] font-bold tracking-[0.1em] uppercase text-secondary">{tagFor(n)}</span>
                          </button>
                        ))}
                      </div>
                      {!pending && !(lib.mode === 'one' ? lib.rec : lib.rec && lib.def) && (
                        <div className="max-w-[300px]">
                          <Keypad value={libDraft} onChange={setLibDraft} okLabel="OK" onOk={() => tapNumber(libDraft)} unknown={() => tapNumber('?')} />
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
              {pending && (
                <>
                  {label(t('Does {name} play reception or defence?', { name: `#${pending}` }), true)}
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => pickRole('rec')} data-libero-role="rec" className="h-14 rounded-lg border-[1.5px] border-secondary font-display text-lg font-bold tracking-[0.08em] uppercase">{t('Receive')}</button>
                    <button onClick={() => pickRole('def')} data-libero-role="def" className="h-14 rounded-lg border-[1.5px] border-secondary font-display text-lg font-bold tracking-[0.08em] uppercase">{t('Defence')}</button>
                  </div>
                </>
              )}
              {lib.mode === 'two' && lib.rec && lib.def && (
                <button onClick={() => { setLib({ rec: lib.def, def: lib.rec }); setSelectedPhase(null); }} data-libero-swap className={`${buttonClass} self-start`}>⇄ {t('Swap')}</button>
              )}
              {anyLibero && !pending && (
                <div className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
                  {label(`${t('Replaces')} · ${lib.replaces.length}/2`)}
                  <span className="text-sm">{replacedText ? t('Comes in for {names}.', { names: replacedText }) : t('Tap a player on the court.')}</span>
                </div>
              )}
            </div>
          ) : <p className="text-mute">{t('Tap a position on the court.')}</p>}
        </section>
        </div>
        <SetupActionBar notice={roster && <MatchRosterLimitNotice count={roster.length} />}
          navigation={setupTitle ? { back: onBackToRoster && <SetupLink target={backLabel ?? 'Opponent match roster'} direction="back"
            className={buttonClass} onClick={() => onBackToRoster(editorSnapshot)} /> } : undefined}>
          {!setupTitle && onBackToRoster && <button className={buttonClass} onClick={() => onBackToRoster(editorSnapshot)}>{t('Opponent match roster')}</button>}
          <button onClick={() => canGo && onSave(lu)} disabled={!canGo} data-opp-go
            className={`${setupTitle ? 'min-w-24 px-4' : 'flex-1'} h-14 rounded-lg bg-ink text-[#0D0F12] font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-35`}>{filled < 6 ? `${t('Go')} · ${filled}/6` : t('Go')}</button>
        </SetupActionBar>
      </motion.div>
    </div>
  );
}

// ---------- Live: their court on the Their attack step ----------
export function OppCourtTiles({ state, setNum, c, selected, onSelect, onLong, receiving = false }: {
  state: GameState; setNum: number; c: OppCourt; receiving?: boolean; selected: OppSelection; onSelect: (slot: number | "libero") => void; onLong: (target: number | 'libero') => void;
}) {
  const shares = useMemo(() => oppSlotShares(state, setNum, c.rotation, c), [state, setNum, c]);
  return (
    <div className="space-y-2.5" data-opp-court>
      {COURT_LAYOUT.map((row, r) => (
        <div key={r} className={`grid grid-cols-3 gap-2.5 ${r === 1 ? 'pt-2.5 border-t border-dashed border-line' : ''}`}>
          {row.map(pos => {
            const idx = pos - 1;
            const slot = c.posSlot[idx];
            const isLib = c.liberoPos === pos;
            const role = c.roles[slot];
            const cat = catAt(role, idx);
            const l: Line | undefined = shares.by[slot];
            const share = shares.total ? (l?.n ?? 0) / shares.total : 0;
            const sel = isLib ? receiving && selected === 'libero' : selected === slot;
            const num = isLib ? c.liberoNum : c.nums[slot];
            const expected = isExpectedReceiver(
              receiving, isLib ? 'libero' : role,
              !!num?.trim() && num.trim() !== '?'
            );
            const showStats = !isLib && role !== 'S' && shares.total > 0;
            return (
              <OppTile key={pos}
                onTap={() => { if (!isLib) onSelect(slot); else if (receiving) onSelect("libero"); }} onLong={() => onLong(isLib ? 'libero' : slot)}
                className={`h-[68px] xl:h-[84px] rounded-lg flex flex-col items-center justify-center gap-0 px-1 select-none ${sel ? 'border-2 border-[#D9C2FF]' : 'border border-line'} ${expected ? 'bg-secondary/25' : ''} ${isLib && !receiving ? 'opacity-40' : ''}`}
                style={{ background: !receiving && showStats ? heat(share / 0.7) : undefined }}
                data={{ 'data-expected-receiver': expected ? '1' : '0', 'data-opp-slot': String(slot), 'data-opp-lib': isLib ? '1' : '0', 'data-opp-num': isLib ? c.liberoNum : c.nums[slot], 'data-share': String(Math.round(share * 100)) }}>
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                <span className="font-display text-[28px] xl:text-[34px] font-bold leading-none">{isLib ? c.liberoNum || 'L' : c.nums[slot]}</span>
                <span className="font-display text-[11px] font-bold tracking-[0.1em] text-[#C9CBCF]">{isLib ? 'L' : t(cat === 'PIPE' ? 'PIPE' : role)}</span>
                {expected && <span className="sr-only">{t("Expected receiver")}</span>}{showStats && (
                  <span className="font-display text-[11px] font-bold tracking-[0.04em] flex gap-2">
                    <span>{Math.round(share * 100)}%</span>
                    {l && l.n > 0 && <span className={effTone(effOf(l))}>{t('EFF')} {pct(effOf(l))}</span>}
                  </span>
                )}
              </OppTile>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function OppTile({ children, className, style, onTap, onLong, disabled, data }: {
  children: React.ReactNode; className: string; style?: React.CSSProperties; onTap: () => void; onLong: () => void; disabled?: boolean; data: Record<string, string>;
}) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fire = () => { if (fired.current) return; fired.current = true; window.clearTimeout(timer.current); onLong(); };
  return (
    <button {...data} disabled={disabled} className={className} style={{ ...style, WebkitTouchCallout: 'none', touchAction: 'manipulation' }}
      onPointerDown={e => { fired.current = false; origin.current = { x: e.clientX, y: e.clientY }; window.clearTimeout(timer.current); timer.current = window.setTimeout(fire, 450); }}
      onPointerMove={e => { const o = origin.current; if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) { window.clearTimeout(timer.current); origin.current = null; } }}
      onPointerUp={() => { window.clearTimeout(timer.current); origin.current = null; }}
      onContextMenu={e => { e.preventDefault(); fire(); }}
      onClick={() => { if (!fired.current) onTap(); fired.current = false; }}>
      {children}
    </button>
  );
}

// ---------- Their sub (or a number that was unknown) ----------
export function OppSubSheet({ c, slot, onDone, onClose, initial, onPause }: {
  c: OppCourt; slot: number; onDone: (num: string, role: OppRole, fix: boolean) => void; onClose: () => void;
  initial?: { number: string; role: OppRole }; onPause?: (number: string, role: OppRole) => void;
}) {
  const fix = c.nums[slot] === '?';
  const [role, setRole] = useState<OppRole>(initial?.role ?? c.roles[slot]);
  const [num, setNum] = useState(initial?.number ?? '');
  const pos = c.posSlot.indexOf(slot) + 1;
  const openedAt = useRef(Date.now());
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-black/70" onClick={() => { if (Date.now() - openedAt.current > 500) onClose(); }}>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.15 }} onClick={e => e.stopPropagation()}
        className="bg-surface border border-line border-b-0 rounded-t-2xl w-full max-w-4xl p-5 lg:p-6 grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6" data-opp-sub>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-2xl font-bold tracking-[0.04em] uppercase text-secondary">{fix ? t('Number') : t('Opponent sub')}</span>
            <div className="flex items-center gap-2">
              {onPause && <MatchHomeButton onHome={() => onPause(num, role)} />}
              <button onClick={onClose} aria-label={t('Close')} className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>
            </div>
          </div>
          <div className="flex items-center gap-3 px-3.5 py-3 rounded-lg bg-card">
            <span className="font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">{fix ? `P${pos}` : t('Out')}</span>
            <span className="font-display text-3xl font-bold">#{c.nums[slot]}</span>
            <span className="font-display text-sm font-bold tracking-[0.08em] text-mute">P{pos} · {t(c.roles[slot])}</span>
          </div>
          <span className="block font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Role')}</span>
          <RoleChips value={role} onPick={setRole} />
        </div>
        <div className="space-y-2">
          <span className="block font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Number')}</span>
          <Keypad value={num} onChange={setNum} okLabel="OK" onOk={() => onDone(num, role, fix)} />
        </div>
      </motion.div>
    </div>
  );
}

export function OppLiberoSheet({ c, onDone, onClose, roster, initial, onPause }: {
  c: OppCourt; onDone: (l: OppLibero) => void; onClose: () => void; roster?: OpponentRosterPlayer[];
  initial?: OppLiberoDraft; onPause?: (draft: OppLiberoDraft) => void;
}) {
  const [lib, setLib] = useState<OppLibero>(initial?.libero ?? c.libero);
  const [field, setField] = useState<OppLiberoDraft['field']>(initial?.field ?? 'rec');
  const [draft, setDraft] = useState(initial?.number ?? '');
  const slots = c.nums.map((n, i) => ({ slot: i, label: `#${n} ${t(c.roles[i])}` }));
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-black/70" onClick={onClose}>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.15 }} onClick={e => e.stopPropagation()}
        className="bg-surface border border-line border-b-0 rounded-t-2xl w-full max-w-4xl p-5 lg:p-6 space-y-4 max-h-[92dvh] overflow-y-auto" data-opp-libero>
        <div className="flex items-center justify-between">
          <span className="font-display text-2xl font-bold tracking-[0.04em] uppercase">{t('Libero')}</span>
          <div className="flex items-center gap-2">
            {onPause && <MatchHomeButton onHome={() => onPause({ libero: lib, field, number: draft })} />}
            <button onClick={onClose} aria-label={t('Close')} className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>
          </div>
        </div>
        <OppLiberoPanel libero={lib} onChange={setLib} slots={slots} roster={roster}
          field={field} setField={setField} draft={draft} setDraft={setDraft} />
        <div className="flex gap-2">
          <button onClick={onClose} className="w-36 h-14 rounded-lg border border-line font-display font-bold tracking-[0.12em] uppercase">{t('Cancel')}</button>
          <button onClick={() => onDone(lib)} disabled={roster !== undefined && !validOpponentLibero(lib, roster)} data-opp-libero-ok className="flex-1 h-14 rounded-lg bg-secondary text-[#0D0F12] font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-35">{t('Apply')}</button>
        </div>
      </motion.div>
    </div>
  );
}

// ---------- Left panel: their set distribution ----------
export function OppPanel({ state, setNum, c }: { state: GameState; setNum: number; c: OppCourt }) {
  const [ph, setPh] = useState<OppPhase>('all');
  const [scope, setScope] = useState<'set' | 'match'>('set');
  const dist = useMemo(() => oppDistribution(state, scope === 'set' ? setNum : null, ph, c), [state, setNum, scope, ph, c]);
  const rot = c.rotation ?? 1;
  // Numbers = who attacked in that cell (from the attacks). No attacks yet: who plays there now, greyed
  const now = (cat: string, r: number) => {
    const at = oppAtRotation(c, r);
    const idx = at.findIndex((s, i) => catAt(c.roles[s], i) === cat);
    return idx >= 0 ? c.nums[at[idx]] : '';
  };
  const numLabel = (cat: OppCatT, r: number) => {
    const hit = numsOf(dist[r].cats[cat]).filter(n => n !== '?');
    if (hit.length) return <span className="text-secondary">{hit.map(n => `#${n}`).join(' · ')}</span>;
    const n = now(cat, r);
    return n ? <span className="text-mute">#{n}</span> : null;
  };
  const seg = <T extends string,>(opts: [T, string][], v: T, set: (x: T) => void) => (
    <div className="flex rounded-lg border border-line overflow-hidden shrink-0">
      {opts.map(([k, label]) => (
        <button key={k} onClick={() => set(k)} data-opp-filter={k}
          className={`h-8 px-2.5 font-display font-bold text-[11px] tracking-[0.08em] uppercase whitespace-nowrap ${v === k ? 'bg-ink text-[#0D0F12]' : 'text-mute'}`}>{t(label)}</button>
      ))}
    </div>
  );
  const cur = dist[rot];
  const passes = useMemo(() => oppPassRows(state, scope === 'set' ? setNum : null, c), [state, setNum, scope, c]);
  const share = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '–');
  return (
    <div className="flex-1 min-h-0 overflow-y-auto" data-opp-panel>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        {seg<OppPhase>([['all', 'All'], ['good', 'Pass #/+'], ['bad', 'Pass −/!']], ph, setPh)}
        {seg<'set' | 'match'>([['set', 'Set'], ['match', 'Match']], scope, setScope)}
      </div>
      <div className="font-display text-sm font-bold tracking-[0.12em] uppercase text-secondary mb-1">{t('Their sets')} · R{rot}</div>
      {OPP_CATS.map(cat => {
        const l = cur.cats[cat];
        const share = cur.total ? l.n / cur.total : 0;
        const e = effOf(l);
        return (
          <div key={cat} data-opp-bar={cat} className="grid grid-cols-[96px_minmax(0,1fr)_52px_64px] items-center gap-2.5 py-1.5 border-t border-line">
            <span className="font-display text-base font-bold truncate">{t(cat)} {numLabel(cat, rot)}</span>
            <div className="h-4 bg-card rounded-sm"><div className="h-full rounded-sm bg-secondary" style={{ width: `${share * 100}%`, opacity: 0.35 + share }} /></div>
            <span className="font-display text-lg font-bold text-right tabular-nums">{cur.total ? `${Math.round(share * 100)}%` : '–'}</span>
            <span className="font-display text-xs font-bold text-right text-mute tabular-nums">{l.n} · <span className={effTone(e)}>{pct(e)}</span></span>
          </div>
        );
      })}
      <div className="font-display text-xs font-bold tracking-[0.12em] uppercase text-mute mt-4 mb-1">{t('All rotations')}</div>
      <div className="grid grid-cols-[30px_repeat(4,minmax(0,1fr))] gap-x-3 px-1 pb-1">
        <span />{OPP_CATS.map(cat => <span key={cat} className="font-display text-[11px] font-bold tracking-[0.1em] text-mute">{t(cat)}</span>)}
      </div>
      {[1, 2, 3, 4, 5, 6].map(r => {
        const b = dist[r];
        const shares = OPP_CATS.map(cat => (b.total ? b.cats[cat].n / b.total : 0));
        const mx = Math.max(...shares);
        return (
          <div key={r} data-opp-rot={r} className={`grid grid-cols-[30px_repeat(4,minmax(0,1fr))] gap-x-3 items-center px-1 py-1 border-t border-line ${r === rot ? 'outline outline-[1.5px] outline-secondary rounded' : ''}`}>
            <span className={`font-display text-sm font-bold ${r === rot ? 'text-secondary' : ''}`}>R{r}</span>
            {OPP_CATS.map((cat, i) => (
              <div key={cat} className="flex flex-col gap-0.5">
                <div className="flex justify-between gap-1 font-display text-[11px] font-bold"><span className="truncate">{numLabel(cat, r)}</span><span className={shares[i] === mx && b.total ? '' : 'text-mute'}>{b.total ? `${Math.round(shares[i] * 100)}%` : ''}</span></div>
                <div className="h-1.5 bg-card rounded-sm"><div className="h-full rounded-sm bg-secondary" style={{ width: `${shares[i] * 100}%`, opacity: shares[i] === mx && b.total ? 1 : 0.45 }} /></div>
              </div>
            ))}
          </div>
        );
      })}
      {/* Their passing: same table as Passing in Analysis, team in purple */}
      <div className="font-display text-xs font-bold tracking-[0.12em] uppercase text-mute mt-5 mb-1.5">{t('Their passing')}</div>
      {passes.length === 0 ? <div className="text-sm text-mute">–</div> : (
        <div className="grid grid-cols-[52px_30px_repeat(3,44px)_repeat(6,minmax(22px,1fr))] gap-x-1.5 gap-y-2 items-center" data-opp-pass>
          <span /><span className="font-display text-[11px] font-bold tracking-[0.08em] text-mute text-right">N</span>
          {['Pos', 'Perf', 'Err'].map(h => <span key={h} className="font-display text-[11px] font-bold tracking-[0.08em] text-mute text-right">{t(h)}</span>)}
          {PASS_SCALE.map(sc => <span key={sc.code} className={`h-5 rounded-sm flex items-center justify-center font-display text-xs font-bold ${TONE_CLASS[sc.tone]}`} title={t(sc.label)}>{sc.sym}</span>)}
          {passes.map(r => (
            <div key={r.id} className="contents" data-opp-pass-row={r.name}>
              <span className={`font-display text-base font-bold truncate ${r.id === 'team' ? 'text-secondary' : ''}`}>{r.id === 'team' ? t('Team') : r.name}</span>
              <span className="text-right font-display text-sm text-mute tabular-nums">{r.n}</span>
              <span className="text-right font-display text-base font-bold tabular-nums">{share(r.counts['#'] + r.counts['+'], r.n)}</span>
              <span className="text-right font-display text-base tabular-nums">{share(r.counts['#'], r.n)}</span>
              <span className={`text-right font-display text-base tabular-nums ${r.counts['='] ? 'text-bad' : ''}`}>{share(r.counts['='], r.n)}</span>
              {PASS_SCALE.map(sc => <span key={sc.code} className={`text-center font-display text-sm tabular-nums ${r.counts[sc.code] ? '' : 'text-mute/40'}`}>{r.counts[sc.code]}</span>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
