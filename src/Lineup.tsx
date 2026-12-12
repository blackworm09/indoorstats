import { t } from './i18n';
import { useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, RotateCw, X } from 'lucide-react';
import { COURT_LAYOUT, Player, Role, ROLE_SHORT, SetLineup } from './types';
import { playerLabel } from './utils';
import { InfoDot } from './RallyView';
import { hasCustomLiberoReplaces, reconcileLiberoReplaces, toggleLiberoReplaceByRow } from './liberoSelection';
import type { PendingLiberoReplacement } from './liberoSelection';

interface LineupSheetProps {
  players: Player[];
  setNum: number;
  initial: SetLineup;
  onSave: (lineup: SetLineup, scoutOpp: boolean) => void;
  onClose: (() => void) | null; // null = must set a lineup first
  onBackToRoster?: (lineup: SetLineup) => void;
}

// After a pick, move counterclockwise around the court (rotation order): P1 → P2 → … → P6 → P1
const nextEmpty = (positions: (string | null)[], after: number) => {
  for (let k = 1; k <= 6; k++) {
    const pos = ((after - 1 + k) % 6) + 1;
    if (!positions[pos - 1]) return pos;
  }
  return null;
};

// 5-1 order around the court, counted from the setter: S, OH, MB, OPP, OH, MB
const ORDER_FROM_SETTER: Role[] = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle'];

// Which role fits a position: the first pick is the setter, then S, OH, MB, OPP, OH, MB around the court
function roleFor(players: Player[], positions: (string | null)[], pos: number): Role | null {
  const roleAt = (i: number) => players.find(p => p.id === positions[i])?.role;
  let setterIdx = positions.findIndex((_, i) => roleAt(i) === 'setter');
  if (setterIdx < 0) {
    const opp = positions.findIndex((_, i) => roleAt(i) === 'opposite');
    if (opp >= 0) setterIdx = (opp + 3) % 6;
  }
  if (setterIdx < 0) return positions.some(Boolean) ? null : 'setter'; // first pick = the setter
  return ORDER_FROM_SETTER[(pos - 1 - setterIdx + 6) % 6];
}

const nameOf = (players: Player[], id: string | null | undefined) => {
  if (!id) return null;
  const i = players.findIndex(p => p.id === id);
  if (i < 0) return null;
  return players[i].name.trim() || playerLabel(players[i], i);
};


type LiberoMode = 0 | 1 | 2;

// Why: IDS-130 / IDS-131: a libero carried over from the previous set must be usable at once.
// Drop ids that are no longer liberos in this roster and fill the default replacements.
function initialLineup(initial: SetLineup, players: Player[]): SetLineup {
  const isLibero = (id: string | null | undefined) => !!id && players.some(p => p.id === id && p.role === 'libero');
  let liberoId = isLibero(initial.liberoId) ? initial.liberoId : null;
  let libero2Id = isLibero(initial.libero2Id) && initial.libero2Id !== liberoId ? initial.libero2Id ?? null : null;
  if (!liberoId && libero2Id) { liberoId = libero2Id; libero2Id = null; }
  const next = { ...initial, liberoId, libero2Id };
  if (!liberoId) return { ...next, liberoReplaces: [] };
  const custom = hasCustomLiberoReplaces(next, players);
  return { ...next, liberoReplaces: reconcileLiberoReplaces(next, next.positions, players, custom).replaces };
}

export function LineupSheet({ players, setNum, initial, onSave, onClose, onBackToRoster }: LineupSheetProps) {
  const [lineup, setLineup] = useState<SetLineup>(() => initialLineup(initial, players));
  const [customLiberoReplaces, setCustomLiberoReplaces] = useState(() => hasCustomLiberoReplaces(initialLineup(initial, players), players));
  const [pendingLiberoReplaces, setPendingLiberoReplaces] = useState<PendingLiberoReplacement[]>([]);
  const [slot, setSlot] = useState<number | null>(null); // tap where the setter starts
  const [libMode, setLibMode] = useState<LiberoMode>(() => {
    const l = initialLineup(initial, players);
    return l.libero2Id ? 2 : l.liberoId ? 1 : 0;
  });
  const [pendingLibero, setPendingLibero] = useState<string | null>(null); // two liberos: role not chosen yet
  const [editPlayers, setEditPlayers] = useState(false);

  const liberos = players.filter(p => p.role === 'libero');
  const courtPlayers = players.filter(p => p.role !== 'libero');
  const filled = lineup.positions.filter(Boolean).length;
  const anyLibero = !!(lineup.liberoId || lineup.libero2Id);

  const updatePositions = (positions: SetLineup['positions']) => {
    const selection = reconcileLiberoReplaces(lineup, positions, players, customLiberoReplaces, pendingLiberoReplaces);
    setLineup({ ...lineup, positions, liberoReplaces: selection.replaces });
    setPendingLiberoReplaces(selection.pending);
  };

  const assign = (playerId: string) => {
    if (slot === null) return;
    const positions = [...lineup.positions];
    const existing = positions.indexOf(playerId);
    if (existing >= 0) positions[existing] = positions[slot - 1]; // already placed: swap the two spots
    positions[slot - 1] = playerId;
    updatePositions(positions);
    const next = nextEmpty(positions, slot);
    setSlot(next); // picker stays open on the next empty spot
    if (next === null) setEditPlayers(false);
  };

  const clearSpot = () => {
    if (slot === null) return;
    const positions = [...lineup.positions];
    positions[slot - 1] = null;
    updatePositions(positions);
  };

  // Liberos: liberoId = receive (or the only one), libero2Id = defence. The middles are preselected.
  const applyLibero = (liberoId: string | null, libero2Id: string | null) => {
    const next = { ...lineup, liberoId, libero2Id };
    if (!liberoId && !libero2Id) {
      setCustomLiberoReplaces(false);
      setPendingLiberoReplaces([]);
      setLineup({ ...next, liberoReplaces: [] });
      return;
    }
    const selection = reconcileLiberoReplaces({ ...next, liberoId: liberoId ?? libero2Id }, next.positions, players, customLiberoReplaces);
    setLineup({ ...next, liberoReplaces: selection.replaces });
  };

  const chooseMode = (mode: LiberoMode) => {
    setLibMode(mode);
    setPendingLibero(null);
    applyLibero(null, null);
  };

  const tapLibero = (id: string) => {
    const rec = lineup.liberoId ?? null;
    const def = lineup.libero2Id ?? null;
    if (libMode === 1) return applyLibero(rec === id ? null : id, null);
    if (rec === id) return applyLibero(null, def);
    if (def === id) return applyLibero(rec, null);
    if (pendingLibero === id) return setPendingLibero(null);
    if (rec && def) return;
    if (rec) return applyLibero(rec, id); // second libero gets the other role
    if (def) return applyLibero(id, def);
    setPendingLibero(id);
  };

  const pickRole = (role: 'rec' | 'def') => {
    if (!pendingLibero) return;
    if (role === 'rec') applyLibero(pendingLibero, lineup.libero2Id ?? null);
    else applyLibero(lineup.liberoId ?? null, pendingLibero);
    setPendingLibero(null);
  };

  const toggleReplace = (id: string) => {
    setCustomLiberoReplaces(true);
    setLineup({ ...lineup, liberoReplaces: toggleLiberoReplaceByRow(lineup.liberoReplaces, lineup.positions, id) });
  };

  const liberoComplete = libMode === 0
    || (!pendingLibero && !!lineup.liberoId && lineup.liberoReplaces.length > 0
      && (libMode === 1 ? !lineup.libero2Id : !!lineup.libero2Id && lineup.libero2Id !== lineup.liberoId));
  const canGo = filled === 6 && liberoComplete;
  const replaceMode = filled === 6 && slot === null && !editPlayers && anyLibero && !pendingLibero;

  // Same six, different starting rotation (+1 = everyone moves one spot, P2 → P1)
  const rotateLineup = (delta: number) => {
    const n = ((delta % 6) + 6) % 6;
    const positions = lineup.positions.map((_, i) => lineup.positions[(i + n) % 6]);
    setLineup({ ...lineup, positions });
    setSlot(null);
  };

  const slotRole = slot !== null ? roleFor(players, lineup.positions, slot) : null;
  // Sorted by jersey number (players without a number last)
  const byNumber = (a: Player, b: Player) => (parseInt(a.number, 10) || 999) - (parseInt(b.number, 10) || 999);
  const suggested = slotRole ? courtPlayers.filter(p => p.role === slotRole).sort(byNumber) : [];
  const others = courtPlayers.filter(p => !suggested.includes(p)).sort(byNumber);

  const pickBtn = (p: Player, primary: boolean) => {
    const i = players.findIndex(pp => pp.id === p.id);
    const at = lineup.positions.indexOf(p.id);
    const here = slot !== null && at === slot - 1;
    return (
      <button key={p.id} onClick={() => assign(p.id)}
        className={`h-14 rounded-lg px-3.5 flex flex-col items-start justify-center transition-all active:scale-95 ${
          here ? 'border-[1.5px] border-primary bg-primary/10' : primary ? 'border-[1.5px] border-primary' : 'border border-line'
        } ${at >= 0 && !here ? 'opacity-35' : ''}`}>
        <span className="font-display text-lg font-bold uppercase leading-tight truncate max-w-full">{p.name.trim() || playerLabel(p, i)}</span>
        <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">
          {p.number.trim() ? `#${p.number.trim()} · ` : ''}{t(ROLE_SHORT[p.role])}{at >= 0 && !here ? ` · P${at + 1}` : ''}
        </span>
      </button>
    );
  };

  const label = (text: string, accent = false) => (
    <span className={`font-display text-xs font-bold tracking-[0.14em] uppercase ${accent ? 'text-primary' : 'text-mute'}`}>{text}</span>
  );

  const choice = (title: string, value: string, on: boolean, onClick: () => void, disabled = false, info?: string) => (
    <div className="relative">
      <button onClick={onClick} disabled={disabled} data-libmode={value}
        className={`w-full rounded-lg p-3.5 text-left flex flex-col gap-1 disabled:opacity-35 ${on ? 'border-[1.5px] border-primary' : 'border border-line'}`}>
        <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t(title)}</span>
        <span className="font-display text-xl font-bold uppercase">{t(value)}</span>
      </button>
      {info && <span className="absolute top-3 right-3"><InfoDot light text={t(info)} /></span>}
    </div>
  );

  const liberoTag = (id: string) => {
    if (pendingLibero === id) return t('Choose role');
    if (lineup.liberoId === id) return t(libMode === 1 ? 'All set' : 'Receive');
    if (lineup.libero2Id === id) return t('Defence');
    return '';
  };

  const replacedNames = lineup.liberoReplaces.map(id => {
    const p = players.find(pp => pp.id === id);
    return p ? `${nameOf(players, id)}${p.number.trim() ? ` #${p.number.trim()}` : ''}` : null;
  }).filter(Boolean).join(` ${t('and')} `);

  return (
    <div className="fixed inset-0 z-[120] bg-background flex flex-col">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
        className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">

        {/* COURT */}
        <section className="lg:w-[46%] p-4 lg:p-7 flex flex-col gap-4 lg:gap-5 border-b lg:border-b-0 lg:border-r border-line">
          <div className="flex items-center justify-between">
            <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">{onBackToRoster ? `3/3 · ${t('Lineup')}` : t('Set {n}', { n: setNum })}</span>
            {onClose && <button onClick={onClose} aria-label={t('Cancel')} className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>}
          </div>
          <div className="border-t-[3px] border-ink pt-4">
            {COURT_LAYOUT.map((row, r) => (
              <div key={r} className={`grid grid-cols-3 gap-2 ${r === 1 ? 'mt-4 pt-4 border-t border-dashed border-line' : ''}`}>
                {row.map(pos => {
                  const id = lineup.positions[pos - 1];
                  const p = players.find(pp => pp.id === id);
                  const active = slot === pos;
                  const lib = !!id && anyLibero && lineup.liberoReplaces.includes(id);
                  const onClick = replaceMode ? (id ? () => toggleReplace(id) : undefined) : () => setSlot(pos);
                  return (
                    <button key={pos} onClick={onClick} disabled={!onClick} data-pos={pos} data-libero-replaced={lib ? '1' : '0'}
                      className={`h-20 lg:h-24 rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 transition-all ${
                        active ? 'border-2 border-primary' : lib ? 'border-[1.5px] border-primary bg-primary/10' : id ? 'border border-line' : 'border border-dashed border-mute'
                      }`}>
                      <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                      {p ? (
                        <>
                          <span className="font-display text-xl font-bold uppercase leading-none truncate max-w-full">{nameOf(players, id)}</span>
                          <span className={`font-display text-[11px] font-bold tracking-[0.1em] ${lib ? 'text-primary' : 'text-mute'}`}>{t(ROLE_SHORT[p.role])}{lib ? ' · L ✓' : ''}</span>
                        </>
                      ) : <span className={`font-display text-2xl font-medium ${active ? 'text-primary' : 'text-mute'}`}>+</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {filled === 6 && slot === null && (
            <div className="flex items-center gap-2">
              <button onClick={() => rotateLineup(-1)} aria-label="Rotate back" className="h-10 px-3 rounded-lg border border-line font-display font-bold text-sm flex items-center gap-1.5"><RotateCcw className="w-4 h-4" /> −1</button>
              <button onClick={() => rotateLineup(1)} aria-label="Rotate forward" className="h-10 px-3 rounded-lg border border-line font-display font-bold text-sm flex items-center gap-1.5"><RotateCw className="w-4 h-4" /> +1</button>
              <span className="font-display text-xs font-bold tracking-[0.12em] uppercase text-mute ml-1">{t("Rotation")}</span>
            </div>
          )}
          {replaceMode && <p className="text-sm text-mute">{t('Tap a player: the libero comes in for her. The selection in the same row is replaced.')}</p>}
          {filled > 0 && slot !== null && (
            <button onClick={() => { setLineup({ ...lineup, positions: [null, null, null, null, null, null], liberoReplaces: [] }); setCustomLiberoReplaces(false); setPendingLiberoReplaces([]); setSlot(null); }}
              className="self-start h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">{t("Clear all")}</button>
          )}
        </section>

        {/* PANEL */}
        <section className="flex-1 p-4 lg:p-6 flex flex-col gap-3 lg:overflow-y-auto">
          {slot !== null && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">P{slot}</span>
                <div className="flex gap-2">
                  {lineup.positions[slot - 1] && (
                    <button onClick={clearSpot} className="h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">{t('Clear')} P{slot}</button>
                  )}
                  {filled === 6 && (
                    <button onClick={() => { setSlot(null); setEditPlayers(false); }} data-picker-done className="h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase">{t('Done')}</button>
                  )}
                </div>
              </div>
              {suggested.length > 0 && (
                <>
                  {label(t('Suggested'), true)}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{suggested.map(p => pickBtn(p, true))}</div>
                  <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mt-2">{t("Others")}</span>
                </>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{others.map(p => pickBtn(p, false))}</div>
            </>
          )}

          {slot === null && filled < 6 && <p className="text-mute">{t('Tap a position on the court.')}</p>}

          {slot === null && filled === 6 && (
            <div className="flex flex-col gap-3" data-libero-panel>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">{t('Libero')}</span>
                {libMode > 0 && (
                  <button onClick={() => chooseMode(0)} data-libero-reset className="h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">{t('Reset')}</button>
                )}
              </div>
              {liberos.length === 0 ? <p className="text-mute">{t("No libero in roster.")}</p> : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {choice('One libero', 'All set', libMode === 1, () => chooseMode(1))}
                    {choice('Two liberos', 'By phase', libMode === 2, () => chooseMode(2), liberos.length < 2, 'Receive libero when they serve, defence libero when we serve. The app swaps them.')}
                  </div>
                  {libMode > 0 && (
                    <>
                      {label(libMode === 1 ? t('Which libero?') : lineup.liberoId && lineup.libero2Id ? t('Two liberos') : anyLibero ? t('Second libero · gets the other role') : t('First libero'))}
                      <div className="flex flex-wrap gap-2">
                        {liberos.map(l => {
                          const on = lineup.liberoId === l.id || lineup.libero2Id === l.id || pendingLibero === l.id;
                          const tag = liberoTag(l.id);
                          return (
                            <button key={l.id} onClick={() => tapLibero(l.id)} data-libero-pick={l.id}
                              className={`min-w-[140px] h-14 px-4 rounded-lg flex flex-col items-start justify-center ${on ? 'border-[1.5px] border-primary bg-primary/10' : 'border border-line'}`}>
                              <span className="font-display text-lg font-bold uppercase leading-tight">{nameOf(players, l.id)}{l.number.trim() ? <span className="text-mute text-xs ml-1.5">#{l.number.trim()}</span> : null}</span>
                              {tag && <span className="font-display text-[11px] font-bold tracking-[0.1em] uppercase text-primary">{tag}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {pendingLibero && (
                    <>
                      {label(t('Does {name} play reception or defence?', { name: nameOf(players, pendingLibero) ?? '' }), true)}
                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => pickRole('rec')} data-libero-role="rec" className="h-14 rounded-lg border-[1.5px] border-primary font-display text-lg font-bold tracking-[0.08em] uppercase">{t('Receive')}</button>
                        <button onClick={() => pickRole('def')} data-libero-role="def" className="h-14 rounded-lg border-[1.5px] border-primary font-display text-lg font-bold tracking-[0.08em] uppercase">{t('Defence')}</button>
                      </div>
                    </>
                  )}
                  {libMode === 2 && lineup.liberoId && lineup.libero2Id && (
                    <button onClick={() => applyLibero(lineup.libero2Id ?? null, lineup.liberoId)} data-libero-swap
                      className="self-start h-11 px-4 rounded-lg border border-line font-display text-sm font-bold tracking-[0.1em] uppercase text-mute">⇄ {t('Swap')}</button>
                  )}
                  {anyLibero && !pendingLibero && (
                    <div className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
                      {label(`${t('Replaces')} · ${lineup.liberoReplaces.length}/2`)}
                      <span className="text-sm">{replacedNames ? t('Comes in for {names}.', { names: replacedNames }) : t('Tap a player on the court.')}</span>
                      <span className="text-sm text-mute">{t('Middle blockers are preselected. Tap a player on the court to replace the selection in her row.')}</span>
                      <button onClick={() => setEditPlayers(true)} data-change-player
                        className="self-start mt-1 h-10 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute">{t('Change player')}</button>
                    </div>
                  )}
                </>
              )}
              {editPlayers && <p className="text-sm text-primary">{t('Tap a position on the court.')}</p>}
            </div>
          )}

          <div className="mt-auto pt-4 flex gap-2">
            {onBackToRoster && (
              <button onClick={() => onBackToRoster(lineup)} className="px-3 h-14 rounded-lg border border-line font-display font-bold uppercase">{t('Match roster')}</button>
            )}
            <button onClick={() => canGo && onSave(lineup, true)} disabled={!canGo} data-scout-opp
              className="flex-1 h-14 rounded-lg border-[1.5px] border-secondary text-secondary font-display text-base font-bold tracking-[0.1em] uppercase disabled:opacity-35">{t('Scout opponent')}</button>
            <button onClick={() => canGo && onSave(lineup, false)} disabled={!canGo} data-lineup-go
              className="flex-1 h-14 rounded-lg bg-ink text-[#0D0F12] font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-35">{filled < 6 ? `${t('Go')} · ${filled}/6` : t('Go')}</button>
          </div>
        </section>
      </motion.div>
    </div>
  );
}
