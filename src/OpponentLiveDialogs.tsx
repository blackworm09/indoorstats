import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { t } from './i18n';
import { Keypad, OppPlayerCards, RoleChips } from './OpponentEditorControls';
import type { OppCourt } from './opp';
import { validOpponentLibero } from './opponentRoster';
import { compareJerseys } from './roster';
import type { OppLibero, OpponentRosterPlayer, OppRole } from './types';

type OppLiberoDraft = { libero: OppLibero; field: 'rec' | 'def'; number: string };

function OppLiberoPanel({
  libero,
  onChange,
  slots,
  roster,
  field,
  setField,
  draft,
  setDraft,
}: {
  libero: OppLibero;
  onChange: (l: OppLibero) => void;
  slots: { slot: number; label: string }[];
  roster?: OpponentRosterPlayer[];
  field: OppLiberoDraft['field'];
  setField: (field: OppLiberoDraft['field']) => void;
  draft: string;
  setDraft: (draft: string) => void;
}) {
  const liberos = roster?.filter((p) => p.role === 'libero').sort((a, b) => compareJerseys(a.number, b.number));
  const selectNumber = (number: string) => {
    onChange({ ...libero, [field]: number });
    setDraft('');
    if (libero.mode === 'two' && field === 'rec') setField('def');
  };
  const choice = (mode: OppLibero['mode'], label: string, value: string) => (
    <button
      onClick={() => {
        onChange({ ...libero, mode });
        setField('rec');
        setDraft('');
      }}
      disabled={liberos !== undefined && liberos.length < (mode === 'two' ? 2 : mode === 'one' ? 1 : 0)}
      data-libmode={mode}
      className={`flex-1 rounded-lg p-3 text-left flex flex-col gap-0.5 disabled:opacity-40 ${libero.mode === mode ? 'border-emphasis border-secondary' : 'border border-line'}`}
    >
      <span className="font-display text-caption font-bold tracking-display-wide uppercase text-mute">{t(label)}</span>
      <span className="font-display text-lg font-bold uppercase leading-tight">{t(value)}</span>
    </button>
  );
  const numBtn = (f: 'rec' | 'def', label: string) => (
    <div className="flex items-center gap-2">
      {label && (
        <span className="font-display text-xs font-bold tracking-display-wide uppercase text-mute">{t(label)}</span>
      )}
      <button
        onClick={() => {
          setField(f);
          setDraft('');
        }}
        data-libfield={f}
        className={`h-12 min-w-[88px] px-4 rounded-lg font-display text-xl font-bold text-secondary ${field === f ? 'border-2 border-secondary' : 'border-emphasis border-secondary/50'}`}
      >
        {libero[f] ? `#${libero[f]}` : '+'}
      </button>
    </div>
  );
  const toggle = (slot: number) => {
    const has = libero.replaces.includes(slot);
    onChange({
      ...libero,
      replaces: has ? libero.replaces.filter((x) => x !== slot) : [...libero.replaces, slot].slice(-2),
    });
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {choice('none', 'None', 'Libero')}
        {choice('one', 'One libero', 'All set')}
        {choice('two', 'Two liberos', 'By phase')}
      </div>
      {libero.mode !== 'none' && (
        <>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {libero.mode === 'two' ? (
              <>
                {numBtn('rec', 'Reception')}
                {numBtn('def', 'Defence')}
              </>
            ) : (
              numBtn('rec', '')
            )}
          </div>
          <div className="flex flex-wrap gap-2" data-lib-replaces>
            {slots.map((s) => (
              <button
                key={s.slot}
                onClick={() => toggle(s.slot)}
                data-replace={s.slot}
                className={`h-10 px-3 rounded-lg font-display text-sm font-bold ${libero.replaces.includes(s.slot) ? 'border-emphasis border-secondary text-secondary' : 'border border-line text-mute'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {liberos ? (
            <OppPlayerCards
              players={liberos.filter(
                (p) => libero.mode !== 'two' || p.number !== libero[field === 'rec' ? 'def' : 'rec'],
              )}
              current={libero[field]}
              onPick={(p) => selectNumber(p.number)}
            />
          ) : (
            <div className="max-w-[300px]">
              <Keypad
                value={draft}
                onChange={setDraft}
                okLabel="OK"
                onOk={() => selectNumber(draft)}
                unknown={() => {
                  onChange({ ...libero, [field]: '?' });
                  setDraft('');
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------- Their sub (or a number that was unknown) ----------
export function OppSubSheet({
  c,
  slot,
  onDone,
  onClose,
  initial,
}: {
  c: OppCourt;
  slot: number;
  onDone: (num: string, role: OppRole, fix: boolean) => void;
  onClose: () => void;
  initial?: { number: string; role: OppRole };
}) {
  const fix = c.nums[slot] === '?';
  const [role, setRole] = useState<OppRole>(initial?.role ?? c.roles[slot]);
  const [num, setNum] = useState(initial?.number ?? '');
  const pos = c.posSlot.indexOf(slot) + 1;
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    openedAt.current = Date.now();
  }, []);
  return (
    <div
      role="presentation"
      className="fixed inset-0 z-150 flex items-end justify-center bg-black/70"
      onClick={() => {
        if (Date.now() - openedAt.current > 500) onClose();
      }}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.15 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line border-b-0 rounded-t-2xl w-full max-w-4xl p-5 lg:p-6 grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6"
        data-opp-sub
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-2xl font-bold tracking-label-compact uppercase text-secondary">
              {fix ? t('Number') : t('Opponent sub')}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                aria-label={t('Close')}
                className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3 px-3.5 py-3 rounded-lg bg-card">
            <span className="font-display text-xs font-bold tracking-display uppercase text-mute">
              {fix ? `P${pos}` : t('Out')}
            </span>
            <span className="font-display text-3xl font-bold">#{c.nums[slot]}</span>
            <span className="font-display text-sm font-bold tracking-label-wide text-mute">
              P{pos} · {t(c.roles[slot])}
            </span>
          </div>
          <span className="block font-display text-xs font-bold tracking-display-wide uppercase text-mute">
            {t('Role')}
          </span>
          <RoleChips value={role} onPick={setRole} />
        </div>
        <div className="space-y-2">
          <span className="block font-display text-xs font-bold tracking-display-wide uppercase text-mute">
            {t('Number')}
          </span>
          <Keypad value={num} onChange={setNum} okLabel="OK" onOk={() => onDone(num, role, fix)} />
        </div>
      </motion.div>
    </div>
  );
}

export function OppLiberoSheet({
  c,
  onDone,
  onClose,
  roster,
  initial,
}: {
  c: OppCourt;
  onDone: (l: OppLibero) => void;
  onClose: () => void;
  roster?: OpponentRosterPlayer[];
  initial?: OppLiberoDraft;
}) {
  const [lib, setLib] = useState<OppLibero>(initial?.libero ?? c.libero);
  const [field, setField] = useState<OppLiberoDraft['field']>(initial?.field ?? 'rec');
  const [draft, setDraft] = useState(initial?.number ?? '');
  const slots = c.nums.map((n, i) => ({ slot: i, label: `#${n} ${t(c.roles[i])}` }));
  return (
    <div
      role="presentation"
      className="fixed inset-0 z-150 flex items-end justify-center bg-black/70"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.15 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-line border-b-0 rounded-t-2xl w-full max-w-4xl p-5 lg:p-6 space-y-4 max-h-[92dvh] overflow-y-auto"
        data-opp-libero
      >
        <div className="flex items-center justify-between">
          <span className="font-display text-2xl font-bold tracking-label-compact uppercase">{t('Libero')}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              aria-label={t('Close')}
              className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <OppLiberoPanel
          libero={lib}
          onChange={setLib}
          slots={slots}
          roster={roster}
          field={field}
          setField={setField}
          draft={draft}
          setDraft={setDraft}
        />
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="w-36 h-14 rounded-lg border border-line font-display font-bold tracking-display uppercase"
          >
            {t('Cancel')}
          </button>
          <button
            onClick={() => onDone(lib)}
            disabled={roster !== undefined && !validOpponentLibero(lib, roster)}
            data-opp-libero-ok
            className="flex-1 h-14 rounded-lg bg-secondary text-background font-display text-lg font-bold tracking-display uppercase disabled:opacity-35"
          >
            {t('Apply')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
