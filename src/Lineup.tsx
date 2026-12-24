import { t } from './i18n';
import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, RotateCw } from 'lucide-react';
import {
  COURT_LAYOUT,
  Player,
  ROLE_SHORT,
  SetLineup,
  type LiberoMode,
  type StartingLineupEditor,
  type LiberoPhase,
  type OwnLineupDraft,
} from './types';
import { playerLabel } from './utils';
import { InfoDot } from './shared/ui/InfoDot';
import { hasCustomLiberoReplaces, reconcileLiberoReplaces, toggleLiberoReplaceByRow } from './liberoSelection';
import { LineupPlayerCard } from './LineupPlayerCard';
import { pickPhaseLibero, nextLiberoPhase } from './liberoPhase';
import { LineupHeader, SetupActionBar, SetupLink } from './SetupActionBar';
import { MatchRosterLimitNotice } from './RosterEditor';
import { suggestStartingRoles } from './lineupSuggestions';
import { opponentCourtRole } from './opponentRoster';
import { rotateSlots } from './rotation';

interface LineupSheetProps {
  players: Player[];
  setNum: number;
  initial: SetLineup;
  onSave: (lineup: SetLineup, scoutOpp: boolean) => void;
  requiredOpponent?: boolean;
  preparation?: {
    onOverview: (draft: OwnLineupDraft) => void;
    nextLabel: string;
    nextTeamName?: string;
    scout: boolean;
    teamName: string;
  };
  onClose: ((dirty?: boolean) => void) | null; // null = must set a lineup first
  onBackToRoster?: (lineup: SetLineup, editor: StartingLineupEditor) => void;
  onPause?: (draft: OwnLineupDraft) => void;
  initialEditor?: StartingLineupEditor;
  stats?: ReactNode; // IDS-162: shown beside the court. Player and libero choices cover it only while in use
  setup?: { teamName: string; total: 3 | 5; nextOpponent?: string; editor?: StartingLineupEditor };
}

// After a pick, move counterclockwise around the court (rotation order): P1 → P2 → … → P6 → P1
const nextEmpty = (positions: (string | null)[], after: number) => {
  for (let k = 1; k <= 6; k++) {
    const pos = ((after - 1 + k) % 6) + 1;
    if (!positions[pos - 1]) return pos;
  }
  return null;
};

const nameOf = (players: Player[], id: string | null | undefined) => {
  if (!id) return null;
  const i = players.findIndex((p) => p.id === id);
  if (i < 0) return null;
  return players[i].name.trim() || playerLabel(players[i], i);
};

// Why: IDS-130 / IDS-131: a libero carried over from the previous set must be usable at once.
// Drop ids that are no longer liberos in this roster and fill the default replacements.
function initialLineup(initial: SetLineup, players: Player[]): SetLineup {
  const isLibero = (id: string | null | undefined) => !!id && players.some((p) => p.id === id && p.role === 'libero');
  let liberoId = isLibero(initial.liberoId) ? initial.liberoId : null;
  let libero2Id = isLibero(initial.libero2Id) && initial.libero2Id !== liberoId ? (initial.libero2Id ?? null) : null;
  if (!liberoId && libero2Id) {
    liberoId = libero2Id;
    libero2Id = null;
  }
  const next = { ...initial, liberoId, libero2Id };
  if (!liberoId) return { ...next, liberoReplaces: [] };
  const custom = hasCustomLiberoReplaces(next, players);
  return { ...next, liberoReplaces: reconcileLiberoReplaces(next, next.positions, players, custom).replaces };
}

export function LineupSheet({
  players,
  setNum,
  initial,
  onSave,
  onClose,
  onBackToRoster,
  onPause,
  initialEditor,
  setup,
  preparation,
  stats,
  requiredOpponent = false,
}: LineupSheetProps) {
  const editor = initialEditor ?? setup?.editor;
  const [lineup, setLineup] = useState<SetLineup>(() => (editor ? initial : initialLineup(initial, players)));
  const [customLiberoReplaces, setCustomLiberoReplaces] = useState(
    () => editor?.customLiberoReplaces ?? hasCustomLiberoReplaces(lineup, players),
  );
  const [pendingLiberoReplaces, setPendingLiberoReplaces] = useState(() => editor?.pendingLiberoReplaces ?? []);
  const [slot, setSlot] = useState<number | null>(editor?.slot ?? null);
  const [liberoOpen, setLiberoOpen] = useState(false);
  const liberos = players.filter((p) => p.role === 'libero');
  const [libMode, setLibMode] = useState<LiberoMode>(() => {
    if (editor && editor.libMode <= liberos.length) return editor.libMode;
    return lineup.libero2Id ? 2 : lineup.liberoId ? 1 : 0;
  });
  const [pendingLibero, setPendingLibero] = useState<string | null>(() =>
    libMode === 2 ? (liberos.find((player) => player.id === editor?.pendingLibero)?.id ?? null) : null,
  );

  const [selectedPhase, setSelectedPhase] = useState<LiberoPhase | null>(() => editor?.pendingPhase ?? null);
  const phase = selectedPhase ?? nextLiberoPhase(lineup.liberoId, lineup.libero2Id);

  // IDS-134 RV-B01: the parent has not yet received this editor's current draft.
  const draftSnapshot = JSON.stringify({
    lineup,
    libMode,
    pendingLibero,
    selectedPhase,
    customLiberoReplaces,
    pendingLiberoReplaces,
  });
  const [initialDraftSnapshot] = useState(draftSnapshot);
  const editorSnapshot: StartingLineupEditor = {
    libMode,
    pendingLibero,
    pendingPhase: selectedPhase,
    customLiberoReplaces,
    pendingLiberoReplaces,
    slot,
  };

  const courtPlayers = players.filter((p) => p.role !== 'libero');
  const filled = lineup.positions.filter(Boolean).length;
  const anyLibero = !!(lineup.liberoId || lineup.libero2Id);

  const updatePositions = (positions: SetLineup['positions']) => {
    const selection = reconcileLiberoReplaces(
      { ...lineup, liberoId: lineup.liberoId ?? lineup.libero2Id },
      positions,
      players,
      customLiberoReplaces,
      pendingLiberoReplaces,
    );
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
  };

  const clearSpot = () => {
    if (slot === null) return;
    const positions = [...lineup.positions];
    positions[slot - 1] = null;
    updatePositions(positions);
  };
  const clearAll = () => {
    setLineup({ ...lineup, positions: [null, null, null, null, null, null], liberoReplaces: [] });
    setCustomLiberoReplaces(false);
    setPendingLiberoReplaces([]);
    setSlot(null);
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
    const selection = reconcileLiberoReplaces(
      { ...next, liberoId: liberoId ?? libero2Id },
      next.positions,
      players,
      customLiberoReplaces,
    );
    setLineup({ ...next, liberoReplaces: selection.replaces });
  };

  const chooseMode = (mode: LiberoMode) => {
    setLibMode(mode);
    setSelectedPhase(null);
    setPendingLibero(null);
    applyLibero(null, null);
  };

  const tapLibero = (id: string) => {
    const rec = lineup.liberoId ?? null;
    const def = lineup.libero2Id ?? null;
    if (libMode === 1) return applyLibero(rec === id ? null : id, null);
    if (pendingLibero) {
      setPendingLibero(null);
      return;
    }
    if (!phase) {
      if (rec === id) applyLibero(null, def);
      else if (def === id) applyLibero(rec, null);
      else if (rec && def) setPendingLibero(id); // a third libero, e.g. after an injury: ask whose role she takes
      return;
    }
    const next = pickPhaseLibero(
      liberos.map((p) => p.id),
      rec,
      def,
      phase,
      id,
    );
    if (!next) return;
    applyLibero(next.rec, next.def);
    setSelectedPhase(null);
  };

  const pickRole = (role: 'rec' | 'def') => {
    if (!pendingLibero) return;
    const next = pickPhaseLibero(
      liberos.map((p) => p.id),
      lineup.liberoId,
      lineup.libero2Id,
      role,
      pendingLibero,
    );
    if (next) applyLibero(next.rec, next.def);
    setPendingLibero(null);
    setSelectedPhase(null);
  };

  const toggleReplace = (id: string) => {
    setCustomLiberoReplaces(true);
    setLineup({ ...lineup, liberoReplaces: toggleLiberoReplaceByRow(lineup.liberoReplaces, lineup.positions, id) });
  };

  const liberoComplete =
    libMode === 0 ||
    (!pendingLibero &&
      !!lineup.liberoId &&
      lineup.liberoReplaces.length > 0 &&
      (libMode === 1 ? !lineup.libero2Id : !!lineup.libero2Id && lineup.libero2Id !== lineup.liberoId));
  const canGo = filled === 6 && liberoComplete;
  const showLibero = slot === null && filled === 6 && (!stats || liberoOpen);
  const replaceMode = showLibero && anyLibero && !pendingLibero;
  const setterSpots = lineup.positions.flatMap((id, i) =>
    players.some((p) => p.id === id && p.role === 'setter') ? [i + 1] : [],
  );

  // Same six, different starting rotation (+1 = everyone moves one spot, P2 → P1)
  const rotateLineup = (delta: number) => {
    const positions = rotateSlots(lineup.positions, delta);
    setLineup({ ...lineup, positions });
    setSlot(null);
  };

  const suggestedRoles =
    slot === null
      ? []
      : suggestStartingRoles(
          lineup.positions.map((id) => {
            const player = players.find((p) => p.id === id);
            return player ? opponentCourtRole(player) : undefined;
          }),
          slot - 1,
        );
  // Sorted by jersey number (players without a number last)
  const byNumber = (a: Player, b: Player) => (parseInt(a.number, 10) || 999) - (parseInt(b.number, 10) || 999);
  const suggested = courtPlayers
    .filter((p) => {
      const role = opponentCourtRole(p);
      return role !== undefined && suggestedRoles.includes(role);
    })
    .sort(byNumber);
  const others = courtPlayers.filter((p) => !suggested.includes(p)).sort(byNumber);

  const pickBtn = (p: Player, suggested: boolean) => {
    const at = lineup.positions.indexOf(p.id);
    const here = slot !== null && at === slot - 1;
    const name = p.name.trim() || (!p.number.trim() ? playerLabel(p, players.indexOf(p)) : '');
    return (
      <LineupPlayerCard
        key={p.id}
        number={p.number}
        name={name}
        role={p.role}
        side="own"
        suggested={suggested}
        selected={here}
        occupiedPosition={at >= 0 && !here ? at + 1 : undefined}
        onPick={() => assign(p.id)}
      />
    );
  };

  const label = (text: string, accent = false) => (
    <span
      className={`font-display text-xs font-bold tracking-[0.14em] uppercase ${accent ? 'text-primary' : 'text-mute'}`}
    >
      {text}
    </span>
  );

  const choice = (title: string, value: string, on: boolean, onClick: () => void, disabled = false, info?: string) => (
    <div className="relative">
      <button
        onClick={onClick}
        disabled={disabled}
        data-libmode={value}
        className={`w-full rounded-lg p-3.5 text-left flex flex-col gap-1 disabled:opacity-35 ${on ? 'border-[1.5px] border-primary' : 'border border-line'}`}
      >
        <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t(title)}</span>
        <span className="font-display text-xl font-bold uppercase">{t(value)}</span>
      </button>
      {info && (
        <span className="absolute top-3 right-3">
          <InfoDot light text={t(info)} />
        </span>
      )}
    </div>
  );

  const liberoTag = (id: string) => {
    if (pendingLibero === id) return t('Choose role');
    if (lineup.liberoId === id) return t(libMode === 1 ? 'All set' : 'Receive');
    if (lineup.libero2Id === id) return t('Defence');
    return '';
  };

  const replacedNames = lineup.liberoReplaces
    .map((id) => {
      const p = players.find((pp) => pp.id === id);
      return p ? `${nameOf(players, id)}${p.number.trim() ? ` #${p.number.trim()}` : ''}` : null;
    })
    .filter(Boolean)
    .join(` ${t('and')} `);

  return (
    <div className="fixed inset-0 z-[120] bg-background flex flex-col" data-own-lineup>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12 }}
        className="flex-1 min-h-0 flex flex-col"
      >
        <LineupHeader
          onHome={onPause && (() => onPause({ lineup, editor: editorSnapshot }))}
          onClose={setup && onClose ? () => onClose(draftSnapshot !== initialDraftSnapshot) : onClose}
          clear={setup || preparation ? { run: clearAll, disabled: filled === 0 } : undefined}
        >
          {preparation ? (
            <>
              {t('Set {n}', { n: setNum })} · <span className="text-primary">{preparation.teamName}</span>
            </>
          ) : setup ? (
            <>
              {setup.total === 5 ? 4 : 3}/{setup.total} · {t('Own starting lineup')} ·{' '}
              <span className="text-primary">{setup.teamName}</span>
            </>
          ) : (
            t('Set {n}', { n: setNum })
          )}
        </LineupHeader>
        <div
          className="min-h-0 flex-1 flex flex-col overflow-y-auto lg:flex-row lg:overflow-hidden"
          data-lineup-content
        >
          {/* COURT */}
          <section
            className={`shrink-0 lg:overflow-y-auto p-4 flex flex-col gap-4 lg:gap-5 border-b lg:border-b-0 border-line ${stats ? 'lg:order-2 lg:w-[38%] lg:p-5 lg:border-l' : 'lg:w-[46%] lg:p-7 lg:border-r'}`}
          >
            <OwnStartingSix
              lineup={lineup}
              players={players}
              activePosition={slot}
              positionAction={(pos) => {
                const id = lineup.positions[pos - 1];
                return replaceMode
                  ? id
                    ? () => toggleReplace(id)
                    : undefined
                  : () => {
                      setLiberoOpen(false);
                      setSlot(pos);
                    };
              }}
            />
            {filled === 6 && slot === null && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => rotateLineup(-1)}
                  aria-label={`−1 ${t('Rotate back')}`}
                  className="h-10 px-3 rounded-lg border border-line font-display font-bold text-sm flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" /> −1
                </button>
                <button
                  onClick={() => rotateLineup(1)}
                  aria-label={`+1 ${t('Rotate forward')}`}
                  className="h-10 px-3 rounded-lg border border-line font-display font-bold text-sm flex items-center gap-1.5"
                >
                  <RotateCw className="w-4 h-4" /> +1
                </button>
                {!stats && (
                  <span className="font-display text-xs font-bold tracking-[0.12em] uppercase text-mute ml-1">
                    {t('Rotation')}
                  </span>
                )}
                {stats && setterSpots.length === 1 && (
                  <span data-start-rotation className="font-display text-2xl font-bold leading-none text-primary">
                    R{setterSpots[0]}
                  </span>
                )}
              </div>
            )}
            {stats && filled === 6 && slot === null && (
              <button
                type="button"
                data-libero-open
                aria-pressed={liberoOpen}
                onClick={() => setLiberoOpen((open) => !open)}
                className={`min-h-11 rounded-lg px-3 text-left font-display font-bold ${liberoOpen ? 'border-[1.5px] border-primary text-primary' : liberoComplete ? 'border border-line' : 'border-[1.5px] border-bad text-bad'}`}
              >
                {liberoOpen ? (
                  t('Back to statistics')
                ) : (
                  <>
                    {t('Libero')}{' '}
                    <span className="text-mute">
                      {[lineup.liberoId, lineup.libero2Id]
                        .map((id) => players.find((p) => p.id === id)?.number.trim())
                        .filter(Boolean)
                        .map((number) => `#${number}`)
                        .join(' · ') || '–'}
                    </span>
                  </>
                )}
              </button>
            )}
            {!setup && filled > 0 && slot !== null && (
              <button
                onClick={clearAll}
                className="self-start h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute"
              >
                {t('Clear all')}
              </button>
            )}
          </section>

          {/* PANEL */}
          <section
            className={`min-w-0 flex-none p-4 flex flex-col gap-3 lg:flex-1 lg:overflow-y-auto ${stats ? 'lg:order-1 lg:p-5' : 'lg:p-6'}`}
          >
            {stats && slot === null && !showLibero && stats}
            {slot !== null && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">P{slot}</span>
                  <div className="flex gap-2">
                    {lineup.positions[slot - 1] && (
                      <button
                        onClick={clearSpot}
                        className="h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute"
                      >
                        {t('Clear')} P{slot}
                      </button>
                    )}
                    {(filled === 6 || stats) && (
                      <button
                        onClick={() => {
                          setSlot(null);
                        }}
                        data-picker-done
                        className="h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase"
                      >
                        {t('Done')}
                      </button>
                    )}
                  </div>
                </div>
                {suggested.length > 0 && (
                  <>
                    {label(t('Suggested'), true)}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {suggested.map((p) => pickBtn(p, true))}
                    </div>
                    <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute mt-2">
                      {t('Others')}
                    </span>
                  </>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{others.map((p) => pickBtn(p, false))}</div>
              </>
            )}

            {!stats && slot === null && filled < 6 && <p className="text-mute">{t('Tap a position on the court.')}</p>}

            {showLibero && (
              <div className="flex flex-col gap-3" data-libero-panel>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">{t('Libero')}</span>
                  {libMode > 0 && (
                    <button
                      onClick={() => chooseMode(0)}
                      data-libero-reset
                      className="h-9 px-3 rounded-lg border border-line font-display text-xs font-bold tracking-[0.12em] uppercase text-mute"
                    >
                      {t('Reset')}
                    </button>
                  )}
                </div>
                {liberos.length === 0 ? (
                  <p className="text-mute">{t('No libero in roster.')}</p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {choice('One libero', 'All set', libMode === 1, () => chooseMode(1))}
                      {choice(
                        'Two liberos',
                        'By phase',
                        libMode === 2,
                        () => chooseMode(2),
                        liberos.length < 2,
                        'Receive libero when they serve, defence libero when we serve. The app swaps them.',
                      )}
                    </div>
                    {libMode === 2 && !pendingLibero && (
                      <>
                        {label(t('Choose role'), true)}
                        <div className="grid grid-cols-2 gap-2">
                          {(['def', 'rec'] as const).map((role) => (
                            <button
                              key={role}
                              type="button"
                              onClick={() => setSelectedPhase(role)}
                              data-libero-role={role}
                              aria-pressed={phase === role}
                              className={`h-14 rounded-lg border font-display text-lg font-bold uppercase ${phase === role ? 'border-primary bg-primary/10' : 'border-line'}`}
                            >
                              {t(role === 'rec' ? 'Receive' : 'Defence')}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {libMode > 0 && (libMode === 1 || phase || anyLibero || pendingLibero) && (
                      <>
                        {label(
                          libMode === 1
                            ? t('Which libero?')
                            : phase
                              ? t(phase === 'rec' ? 'Receive' : 'Defence')
                              : lineup.liberoId && lineup.libero2Id
                                ? t('Two liberos')
                                : t('First libero'),
                        )}
                        <div className="flex flex-wrap gap-2">
                          {liberos
                            .filter(
                              (l) =>
                                libMode === 1 ||
                                phase ||
                                pendingLibero ||
                                (lineup.liberoId && lineup.libero2Id) ||
                                lineup.liberoId === l.id ||
                                lineup.libero2Id === l.id,
                            )
                            .map((l) => {
                              const on =
                                lineup.liberoId === l.id || lineup.libero2Id === l.id || pendingLibero === l.id;
                              const tag = liberoTag(l.id);
                              return (
                                <button
                                  key={l.id}
                                  onClick={() => tapLibero(l.id)}
                                  data-libero-pick={l.id}
                                  aria-pressed={on}
                                  disabled={
                                    libMode === 2 &&
                                    !!phase &&
                                    liberos.length > 2 &&
                                    (phase === 'rec' ? lineup.libero2Id : lineup.liberoId) === l.id
                                  }
                                  className={`min-w-[140px] max-w-full h-14 px-4 rounded-lg flex flex-col items-start justify-center disabled:opacity-40 ${on ? 'border-[1.5px] border-primary bg-primary/10' : 'border border-line'}`}
                                >
                                  <span
                                    title={playerLabel(l, players.indexOf(l))}
                                    className="font-display text-lg font-bold uppercase leading-tight truncate max-w-full"
                                  >
                                    {playerLabel(l, players.indexOf(l))}
                                  </span>
                                  {tag && (
                                    <span className="font-display text-[11px] font-bold tracking-[0.1em] uppercase text-primary">
                                      {tag}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      </>
                    )}
                    {pendingLibero && (
                      <>
                        {label(
                          t('Does {name} play reception or defence?', { name: nameOf(players, pendingLibero) ?? '' }),
                          true,
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => pickRole('rec')}
                            data-libero-role="rec"
                            className="h-14 rounded-lg border-[1.5px] border-primary font-display text-lg font-bold tracking-[0.08em] uppercase"
                          >
                            {t('Receive')}
                          </button>
                          <button
                            onClick={() => pickRole('def')}
                            data-libero-role="def"
                            className="h-14 rounded-lg border-[1.5px] border-primary font-display text-lg font-bold tracking-[0.08em] uppercase"
                          >
                            {t('Defence')}
                          </button>
                        </div>
                      </>
                    )}
                    {libMode === 2 && lineup.liberoId && lineup.libero2Id && (
                      <button
                        onClick={() => {
                          applyLibero(lineup.libero2Id ?? null, lineup.liberoId);
                          setSelectedPhase(null);
                        }}
                        data-libero-swap
                        className="self-start h-11 px-4 rounded-lg border border-line font-display text-sm font-bold tracking-[0.1em] uppercase text-mute"
                      >
                        ⇄ {t('Swap')}
                      </button>
                    )}
                    {anyLibero && !pendingLibero && (
                      <div className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
                        {label(`${t('Replaces')} · ${lineup.liberoReplaces.length}/2`)}
                        <span className="text-sm">
                          {replacedNames
                            ? t('Comes in for {names}.', { names: replacedNames })
                            : t('Tap a player on the court.')}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        </div>
        <SetupActionBar
          notice={setup && <MatchRosterLimitNotice count={players.length} own />}
          navigation={
            preparation
              ? {
                  back: (
                    <SetupLink
                      data-set-overview
                      target="Set overview"
                      direction="back"
                      onClick={() => preparation.onOverview({ lineup, editor: editorSnapshot })}
                      className="px-3 min-h-14 rounded-lg border border-line font-display font-bold uppercase"
                    />
                  ),
                }
              : setup && {
                  back: onBackToRoster && (
                    <SetupLink
                      target={setup.total === 5 ? 'Opponent match roster' : 'Own match roster'}
                      direction="back"
                      arrowFirst
                      teamName={setup.total === 5 ? setup.nextOpponent : setup.teamName}
                      onClick={() => onBackToRoster(lineup, editorSnapshot)}
                      className="px-3 min-h-14 rounded-lg border border-line font-display font-bold uppercase"
                    />
                  ),
                }
          }
        >
          {preparation && (
            <SetupLink
              target={preparation.nextLabel}
              direction="forward"
              arrowFirst
              teamName={preparation.nextTeamName}
              onClick={() => canGo && onSave(lineup, preparation.scout)}
              disabled={!canGo}
              data-lineup-go
              className="min-h-14 px-3 rounded-lg bg-ink text-background font-display font-bold uppercase disabled:opacity-35"
            />
          )}
          {!preparation && setup?.nextOpponent && (
            <SetupLink
              data-scout-opp
              target="Opponent starting lineup"
              direction="forward"
              arrowFirst
              teamName={setup.nextOpponent}
              onClick={() => canGo && onSave(lineup, true)}
              disabled={!canGo}
              className="min-h-14 min-w-0 px-3 rounded-lg border-[1.5px] border-secondary text-secondary font-display font-bold uppercase disabled:opacity-35"
            />
          )}
          {!preparation && !setup && !requiredOpponent && (
            <button
              onClick={() => canGo && onSave(lineup, true)}
              disabled={!canGo}
              data-scout-opp
              className="flex-1 min-h-14 min-w-0 break-words px-3 rounded-lg border-[1.5px] border-secondary text-secondary font-display text-base font-bold tracking-[0.1em] uppercase disabled:opacity-35"
            >
              {t('Scout opponent')}
            </button>
          )}
          {!preparation && setup && !setup.nextOpponent && (
            <SetupLink
              data-lineup-go
              target="Start set"
              direction="forward"
              arrowFirst
              onClick={() => canGo && onSave(lineup, false)}
              disabled={!canGo}
              className="min-h-14 px-3 rounded-lg bg-ink text-background font-display font-bold uppercase disabled:opacity-35"
            />
          )}
          {!preparation && !setup && (
            <button
              onClick={() => canGo && onSave(lineup, false)}
              disabled={!canGo}
              data-lineup-go
              className={`flex-1 h-14 rounded-lg bg-ink text-[#0D0F12] font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-35`}
            >
              {filled < 6 ? `${t('Go')} · ${filled}/6` : requiredOpponent ? t('Opponent starting lineup') : t('Go')}
            </button>
          )}
        </SetupActionBar>
      </motion.div>
    </div>
  );
}

// Shared field presentation for the editor and read-only preparation card.
export function OwnStartingSix({
  lineup,
  players,
  activePosition = null,
  positionAction,
}: {
  lineup: SetLineup;
  players: Player[];
  activePosition?: number | null;
  positionAction?: (pos: number) => (() => void) | undefined;
}) {
  const Tile = positionAction ? 'button' : 'div';
  const anyLibero = !!(lineup.liberoId || lineup.libero2Id);
  return (
    <div className="border-t-[3px] border-ink pt-4">
      {COURT_LAYOUT.map((row, r) => (
        <div
          key={row.includes(3) ? 'front' : 'back'}
          className={`grid grid-cols-3 gap-2 ${r === 1 ? 'mt-4 pt-4 border-t border-dashed border-line' : ''}`}
        >
          {row.map((pos) => {
            const id = lineup.positions[pos - 1];
            const p = players.find((pp) => pp.id === id);
            const active = activePosition === pos;
            const lib = !!id && anyLibero && lineup.liberoReplaces.includes(id);
            const onClick = positionAction?.(pos);
            return (
              <Tile
                key={pos}
                {...(positionAction ? { onClick, disabled: !onClick } : {})}
                data-pos={pos}
                data-libero-replaced={lib ? '1' : '0'}
                className={`h-20 lg:h-24 rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 transition-all ${
                  active
                    ? 'border-2 border-primary'
                    : lib
                      ? 'border-[1.5px] border-primary bg-primary/10'
                      : id
                        ? 'border border-line'
                        : 'border border-dashed border-mute'
                }`}
              >
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                {p ? (
                  <>
                    <span
                      title={playerLabel(p, players.indexOf(p))}
                      className="font-display text-xl font-bold uppercase leading-none truncate max-w-full"
                    >
                      {playerLabel(p, players.indexOf(p))}
                    </span>
                    <span
                      className={`font-display text-[11px] font-bold tracking-[0.1em] ${lib ? 'text-primary' : 'text-mute'}`}
                    >
                      {t(ROLE_SHORT[p.role])}
                      {lib ? ' · L ✓' : ''}
                    </span>
                  </>
                ) : (
                  <span className={`font-display text-2xl font-medium ${active ? 'text-primary' : 'text-mute'}`}>
                    +
                  </span>
                )}
              </Tile>
            );
          })}
        </div>
      ))}
    </div>
  );
}
