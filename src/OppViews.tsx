import { t } from './i18n';
import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, RotateCw } from 'lucide-react';
import {
  COURT_LAYOUT,
  type LiberoPhase,
  type OppLibero,
  type OppLineup,
  type OppLineupDraft,
  type OpponentRosterPlayer,
  type OppRole,
} from './types';
import { compareJerseys } from './roster';
import {
  opponentCourtRole,
  opponentStartingOrdinals,
  validOpponentLineup,
  placeOpponentStarter,
} from './opponentRoster';
import { buttonClass, MatchRosterLimitNotice } from './RosterEditor';
import { toggleReplacedSlotByRow } from './liberoSelection';
import { LineupPlayerCard } from './LineupPlayerCard';
import { pickPhaseLibero, nextLiberoPhase } from './liberoPhase';
import { LineupHeader, SetupActionBar, SetupLink } from './SetupActionBar';
import { suggestStartingRoles } from './lineupSuggestions';
import { rotateOppLineup } from './opp';
import { Keypad, RoleChips } from './OpponentEditorControls';

// Opponent lineup and setup views are owned by this module.
// Import shared editor controls from OpponentEditorControls and live components
// from OpponentLiveDialogs or OpponentLiveViews, where they are defined.

// ---------- Their lineup: one page, libero chosen below the court (IDS-130) ----------
const defaultOppReplaces = (roles: OppRole[]) => {
  const middles = roles
    .map((r, i) => (r === 'MB' ? i : -1))
    .filter((i) => i >= 0)
    .slice(0, 2);
  return middles.length ? middles : [2, 5];
};

export function OppLineupSheet({
  setNum,
  initial,
  onSave,
  onClose,
  roster,
  onBackToRoster,
  current,
  setupTitle,
  backLabel,
  backTeamName,
  initialPendingLibero,
  editor,
  onPause,
  preparation,
}: {
  current?: boolean;
  preparation?: { onOverview: (draft: OppLineupDraft) => void; nextLabel: string; nextTeamName?: string };
  setNum: number;
  initial: OppLineup;
  onSave: (l: OppLineup) => void;
  onClose: (dirty?: boolean) => void;
  roster?: OpponentRosterPlayer[];
  onBackToRoster?: (draft: OppLineupDraft) => void;
  editor?: OppLineupDraft;
  onPause?: (draft: OppLineupDraft) => void;
  setupTitle?: string;
  backLabel?: string;
  backTeamName?: string;
  initialPendingLibero?: string;
}) {
  const reapplyLiberoDefaults = useRef(
    editor?.reapplyReplacements ??
      (!!setupTitle &&
        initial.libero.mode !== 'none' &&
        initial.libero.replaces.length === 0 &&
        initial.nums.some((n) => !n)),
  );
  const [lu, setLu] = useState<OppLineup>(
    () =>
      editor?.lineup ??
      (initial.libero.mode !== 'none' && initial.libero.replaces.length === 0 && !reapplyLiberoDefaults.current
        ? { ...initial, libero: { ...initial.libero, replaces: defaultOppReplaces(initial.roles) } }
        : initial),
  );
  const firstEmpty = lu.nums.findIndex((n) => !n);
  const [slot, setSlot] = useState<number | null>(editor ? editor.slot : firstEmpty >= 0 ? firstEmpty : null);
  const [draft, setDraft] = useState(editor?.number ?? '');
  const [libDraft, setLibDraft] = useState(editor?.liberoNumber ?? '');
  const [pending, setPending] = useState<string | null>(() =>
    editor ? editor.pending : initial.libero.mode === 'two' ? (initialPendingLibero ?? null) : null,
  );
  const [selectedPhase, setSelectedPhase] = useState<LiberoPhase | null>(editor?.phase ?? null);
  const phaseFirst = roster !== undefined && !current;
  const phase = selectedPhase ?? nextLiberoPhase(lu.libero.rec, lu.libero.def);
  // IDS-134 RV-B01: include unfinished lineup and libero choices when cancelling setup.
  const draftSnapshot = JSON.stringify({ lu, draft, libDraft, pending, selectedPhase });
  const [initialDraftSnapshot] = useState(draftSnapshot);
  const editorSnapshot: OppLineupDraft = {
    lineup: lu,
    slot,
    number: draft,
    liberoNumber: libDraft,
    pending,
    phase: selectedPhase,
    reapplyReplacements: reapplyLiberoDefaults.current,
  };
  const filled = lu.nums.filter(Boolean).length;
  const lib = lu.libero;
  // IDS-146 RV-B05: occupied starters remain visible, like own players.
  // Keep the existing current-court candidate restrictions.
  const allowStarterSwap = roster !== undefined && !current;
  const candidates =
    slot === null
      ? []
      : roster
          ?.filter(
            (p) =>
              opponentCourtRole(p) && (allowStarterSwap || p.number === lu.nums[slot] || !lu.nums.includes(p.number)),
          )
          .sort((a, b) => compareJerseys(a.number, b.number));
  const liberoCards = roster?.filter((p) => p.role === 'libero').sort((a, b) => compareJerseys(a.number, b.number));
  const suggestedRoles =
    slot === null || roster === undefined
      ? []
      : suggestStartingRoles(
          lu.nums.map((number, i) => (number && number !== '?' ? lu.roles[i] : undefined)),
          slot,
        );
  const suggested =
    candidates?.filter((p) => {
      const role = opponentCourtRole(p);
      return role !== undefined && suggestedRoles.includes(role);
    }) ?? [];
  const others = candidates?.filter((p) => !suggested.includes(p)) ?? [];
  const put = (num: string, role = slot === null ? ('S' as OppRole) : lu.roles[slot]) => {
    if (slot === null) return;
    const next = allowStarterSwap
      ? placeOpponentStarter(lu, slot, num, role)
      : {
          ...lu,
          nums: lu.nums.map((n, i) => (i === slot ? num : n)),
          roles: lu.roles.map((r, i) => (i === slot ? role : r)),
        };

    if (!next) return;

    const { nums, roles } = next;
    const restoreReplacements = reapplyLiberoDefaults.current && nums.every(Boolean);
    if (restoreReplacements) reapplyLiberoDefaults.current = false;

    setLu({
      ...next,
      libero: restoreReplacements ? { ...next.libero, replaces: defaultOppReplaces(roles) } : next.libero,
    });
    setDraft('');
    for (let k = 1; k <= 6; k++) {
      const i = (slot + k) % 6;
      if (!nums[i]) {
        setSlot(i);
        return;
      }
    }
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
    setPending(null);
    setSelectedPhase(null);
    setLibDraft('');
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
      const next = pickPhaseLibero(liberoCards?.map((p) => p.number) ?? [], lib.rec, lib.def, phase, num);
      if (next) {
        setLib({ rec: next.rec ?? '', def: next.def ?? '' });
        setSelectedPhase(null);
      }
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
      const next = pickPhaseLibero(liberoCards?.map((p) => p.number) ?? [], lib.rec, lib.def, role, pending);
      if (next) setLib({ rec: next.rec ?? '', def: next.def ?? '' });
    } else setLib({ [role]: pending });
    setPending(null);
    setSelectedPhase(null);
  };
  const anyLibero = lib.mode !== 'none' && !!(lib.rec || lib.def);
  const liberoComplete =
    lib.mode === 'none' ||
    (!pending && !!lib.rec && lib.replaces.length > 0 && (lib.mode === 'one' || (!!lib.def && lib.def !== lib.rec)));
  const canGo = filled === 6 && liberoComplete && (roster === undefined || validOpponentLineup(lu, roster));
  const pickBtn = (p: OpponentRosterPlayer, suggested: boolean) => {
    const at = lu.nums.indexOf(p.number);
    const here = slot !== null && at === slot;

    return (
      <LineupPlayerCard
        key={p.id}
        number={p.number}
        name={p.name}
        role={p.role}
        side="opponent"
        suggested={suggested}
        selected={here}
        occupiedPosition={allowStarterSwap && at >= 0 && !here ? at + 1 : undefined}
        onPick={() => put(p.number, opponentCourtRole(p))}
      />
    );
  };
  const replaceMode = filled === 6 && slot === null && anyLibero && !pending;
  const setterSpots = lu.roles.flatMap((role, i) => (role === 'S' ? [i + 1] : []));
  const label = (text: string, accent = false) => (
    <span
      className={`font-display text-xs font-bold tracking-[0.14em] uppercase ${accent ? 'text-secondary' : 'text-mute'}`}
    >
      {text}
    </span>
  );
  const choice = (mode: OppLibero['mode'], title: string, value: string, disabled: boolean) => (
    <button
      onClick={() => chooseMode(mode)}
      disabled={disabled}
      data-libmode={mode}
      className={`flex-1 rounded-lg p-3 text-left flex flex-col gap-0.5 disabled:opacity-40 ${lib.mode === mode ? 'border-[1.5px] border-secondary' : 'border border-line'}`}
    >
      <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-mute">{t(title)}</span>
      <span className="font-display text-lg font-bold uppercase leading-tight">{t(value)}</span>
    </button>
  );
  const tagFor = (num: string) =>
    pending === num
      ? t('Choose role')
      : lib.rec === num
        ? t(lib.mode === 'one' ? 'All set' : 'Receive')
        : lib.def === num
          ? t('Defence')
          : '';
  const replacedText = lib.replaces
    .map((s) => `${lu.nums[s] ? `#${lu.nums[s]}` : `P${s + 1}`} (${t(lu.roles[s])})`)
    .join(` ${t('and')} `);
  return (
    <div className="fixed inset-0 z-[125] bg-background flex flex-col" data-opp-lineup>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.12 }}
        className="flex-1 min-h-0 flex flex-col"
      >
        <LineupHeader
          onHome={onPause && (() => onPause(editorSnapshot))}
          onClose={setupTitle ? () => onClose(draftSnapshot !== initialDraftSnapshot) : onClose}
          clear={setupTitle ? { run: clearAll, disabled: filled === 0 } : undefined}
        >
          {setupTitle ? (
            <span className="text-secondary">{setupTitle}</span>
          ) : (
            <>
              {t('Set {n}', { n: setNum })} · <span className="text-secondary">{t('Opponent')}</span>
            </>
          )}
        </LineupHeader>
        <div
          className="min-h-0 flex-1 flex flex-col overflow-y-auto lg:flex-row lg:overflow-hidden"
          data-lineup-content
        >
          <section className="shrink-0 lg:w-[46%] lg:overflow-y-auto p-4 lg:p-7 flex flex-col gap-4 lg:gap-5 border-b lg:border-b-0 lg:border-r border-line">
            {current && <p className="text-sm text-mute">{t('Enter the current court positions.')}</p>}
            <OpponentStartingSix
              lineup={lu}
              roster={roster}
              current={current}
              showOrdinals={!!setupTitle}
              activeSlot={slot}
              positionAction={(i) =>
                replaceMode
                  ? () => setLib({ replaces: toggleReplacedSlotByRow(lib.replaces, i) })
                  : () => {
                      setSlot(i);
                      setDraft('');
                    }
              }
            />
            {/* Same as for our own lineup. During a set the current positions are entered instead. */}
            {!current && filled === 6 && slot === null && (
              <div className="flex items-center gap-2" data-opp-rotate>
                <button
                  type="button"
                  onClick={() => setLu(rotateOppLineup(lu, -1))}
                  aria-label={`−1 ${t('Rotate back')}`}
                  className="h-11 px-3 rounded-lg border border-line font-display font-bold text-sm flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" /> −1
                </button>
                <button
                  type="button"
                  onClick={() => setLu(rotateOppLineup(lu, 1))}
                  aria-label={`+1 ${t('Rotate forward')}`}
                  className="h-11 px-3 rounded-lg border border-line font-display font-bold text-sm flex items-center gap-1.5"
                >
                  <RotateCw className="w-4 h-4" /> +1
                </button>
                {setterSpots.length === 1 ? (
                  <span data-opp-start-rotation className="font-display text-2xl font-bold leading-none text-secondary">
                    R{setterSpots[0]}
                  </span>
                ) : (
                  label(t('Rotation'))
                )}
              </div>
            )}
          </section>
          <section className="min-w-0 flex-none p-4 lg:p-6 flex flex-col gap-3 lg:flex-1 lg:overflow-y-auto">
            {slot !== null ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">P{slot + 1}</span>
                  {filled === 6 && (
                    <button
                      className={buttonClass}
                      data-picker-done
                      onClick={() => {
                        setSlot(null);
                      }}
                    >
                      {t('Done')}
                    </button>
                  )}
                </div>
                {candidates ? (
                  <>
                    {suggested.length > 0 && (
                      <div className="space-y-2">
                        <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-secondary">
                          {t('Suggested')} · {suggestedRoles.map((role) => t(role)).join(' / ')}
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {suggested.map((p) => pickBtn(p, true))}
                        </div>
                      </div>
                    )}
                    {others.length > 0 && (
                      <div className="space-y-2">
                        {suggested.length > 0 && (
                          <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">
                            {t('Others')}
                          </span>
                        )}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {others.map((p) => pickBtn(p, false))}
                        </div>
                      </div>
                    )}
                    {!!lu.nums[slot] && (
                      <button
                        className={buttonClass}
                        onClick={() => setLu({ ...lu, nums: lu.nums.map((n, i) => (i === slot ? '' : n)) })}
                      >
                        {t('Clear')}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <RoleChips
                      value={lu.roles[slot]}
                      onPick={(r) => {
                        const roles = [...lu.roles];
                        roles[slot] = r;
                        setLu({ ...lu, roles });
                      }}
                    />
                    <div className="max-w-[420px] w-full">
                      <Keypad
                        value={draft}
                        onChange={setDraft}
                        onOk={() => put(draft)}
                        okLabel="OK →"
                        unknown={() => put('?')}
                      />
                    </div>
                  </>
                )}
              </>
            ) : filled === 6 ? (
              <div className="flex flex-col gap-3" data-libero-panel>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-3xl font-bold tracking-[0.06em] uppercase">{t('Libero')}</span>
                  {lib.mode !== 'none' && (
                    <button className={buttonClass} data-libero-reset onClick={() => chooseMode('none')}>
                      {t('Reset')}
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  {choice('one', 'One libero', 'All set', liberoCards !== undefined && liberoCards.length < 1)}
                  {choice('two', 'Two liberos', 'By phase', liberoCards !== undefined && liberoCards.length < 2)}
                </div>
                {phaseFirst && lib.mode === 'two' && !pending && (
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
                          className={`h-14 rounded-lg border font-display text-lg font-bold uppercase ${phase === role ? 'border-secondary bg-secondary/10' : 'border-line'}`}
                        >
                          {t(role === 'rec' ? 'Receive' : 'Defence')}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {lib.mode !== 'none' && (!phaseFirst || lib.mode === 'one' || phase || anyLibero || pending) && (
                  <>
                    {label(
                      lib.mode === 'one'
                        ? t('Which libero?')
                        : phaseFirst && phase
                          ? t(phase === 'rec' ? 'Receive' : 'Defence')
                          : lib.rec && lib.def
                            ? t('Two liberos')
                            : lib.rec || lib.def
                              ? t('Second libero · gets the other role')
                              : t('First libero'),
                    )}
                    {liberoCards ? (
                      <div className="flex flex-wrap gap-2">
                        {liberoCards
                          .filter(
                            (p) =>
                              !phaseFirst ||
                              lib.mode === 'one' ||
                              phase ||
                              pending ||
                              lib.rec === p.number ||
                              lib.def === p.number,
                          )
                          .map((p) => {
                            const on = lib.rec === p.number || lib.def === p.number || pending === p.number;
                            const tag = tagFor(p.number);
                            return (
                              <button
                                key={p.id}
                                onClick={() => tapNumber(p.number)}
                                data-libero-pick={p.number}
                                aria-pressed={on}
                                disabled={
                                  phaseFirst &&
                                  lib.mode === 'two' &&
                                  !!phase &&
                                  liberoCards.length > 2 &&
                                  (phase === 'rec' ? lib.def : lib.rec) === p.number
                                }
                                className={`min-w-[120px] max-w-full h-14 px-4 rounded-lg flex flex-col items-start justify-center disabled:opacity-40 ${on ? 'border-[1.5px] border-secondary bg-secondary/10' : 'border border-line'}`}
                              >
                                <span
                                  title={`#${p.number} ${p.name.trim()}`.trim()}
                                  className="font-display text-xl font-bold leading-tight truncate max-w-full"
                                >
                                  #{p.number}
                                  {p.name.trim() ? (
                                    <span className="text-mute text-xs ml-1.5 uppercase">{p.name.trim()}</span>
                                  ) : null}
                                </span>
                                {tag && (
                                  <span className="font-display text-[11px] font-bold tracking-[0.1em] uppercase text-secondary">
                                    {tag}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-2">
                          {[lib.rec, lib.def, pending]
                            .filter((n): n is string => !!n)
                            .map((n) => (
                              <button
                                key={n}
                                onClick={() => tapNumber(n)}
                                data-libero-pick={n}
                                className="min-w-[120px] h-14 px-4 rounded-lg flex flex-col items-start justify-center border-[1.5px] border-secondary bg-secondary/10"
                              >
                                <span className="font-display text-xl font-bold leading-tight">#{n}</span>
                                <span className="font-display text-[11px] font-bold tracking-[0.1em] uppercase text-secondary">
                                  {tagFor(n)}
                                </span>
                              </button>
                            ))}
                        </div>
                        {!pending && !(lib.mode === 'one' ? lib.rec : lib.rec && lib.def) && (
                          <div className="max-w-[300px]">
                            <Keypad
                              value={libDraft}
                              onChange={setLibDraft}
                              okLabel="OK"
                              onOk={() => tapNumber(libDraft)}
                              unknown={() => tapNumber('?')}
                            />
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
                      <button
                        onClick={() => pickRole('rec')}
                        data-libero-role="rec"
                        className="h-14 rounded-lg border-[1.5px] border-secondary font-display text-lg font-bold tracking-[0.08em] uppercase"
                      >
                        {t('Receive')}
                      </button>
                      <button
                        onClick={() => pickRole('def')}
                        data-libero-role="def"
                        className="h-14 rounded-lg border-[1.5px] border-secondary font-display text-lg font-bold tracking-[0.08em] uppercase"
                      >
                        {t('Defence')}
                      </button>
                    </div>
                  </>
                )}
                {lib.mode === 'two' && lib.rec && lib.def && (
                  <button
                    onClick={() => {
                      setLib({ rec: lib.def, def: lib.rec });
                      setSelectedPhase(null);
                    }}
                    data-libero-swap
                    className={`${buttonClass} self-start`}
                  >
                    ⇄ {t('Swap')}
                  </button>
                )}
                {anyLibero && !pending && (
                  <div className="flex flex-col gap-1.5 border-t border-dashed border-line pt-3">
                    {label(`${t('Replaces')} · ${lib.replaces.length}/2`)}
                    <span className="text-sm">
                      {replacedText
                        ? t('Comes in for {names}.', { names: replacedText })
                        : t('Tap a player on the court.')}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-mute">{t('Tap a position on the court.')}</p>
            )}
          </section>
        </div>
        <SetupActionBar
          notice={roster && <MatchRosterLimitNotice count={roster.length} />}
          navigation={
            preparation
              ? {
                  back: (
                    <SetupLink
                      data-set-overview
                      target="Set overview"
                      direction="back"
                      className={buttonClass}
                      onClick={() => preparation.onOverview(editorSnapshot)}
                    />
                  ),
                }
              : setupTitle
                ? {
                    back: onBackToRoster && (
                      <SetupLink
                        target={backLabel ?? 'Opponent match roster'}
                        direction="back"
                        arrowFirst
                        teamName={backTeamName}
                        className={buttonClass}
                        onClick={() => onBackToRoster(editorSnapshot)}
                      />
                    ),
                  }
                : undefined
          }
        >
          {!setupTitle && onBackToRoster && (
            <button className={buttonClass} onClick={() => onBackToRoster(editorSnapshot)}>
              {t('Opponent match roster')}
            </button>
          )}
          {setupTitle ? (
            <SetupLink
              data-opp-go
              target={preparation?.nextLabel ?? 'Start set'}
              direction="forward"
              arrowFirst
              teamName={preparation?.nextTeamName}
              onClick={() => canGo && onSave(lu)}
              disabled={!canGo}
              className="min-h-14 px-3 rounded-lg bg-ink text-background font-display font-bold uppercase disabled:opacity-35"
            />
          ) : (
            <button
              onClick={() => canGo && onSave(lu)}
              disabled={!canGo}
              data-opp-go
              className={`${setupTitle ? 'min-w-24 px-4' : 'flex-1'} h-14 rounded-lg bg-ink text-[#0D0F12] font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-35`}
            >
              {filled < 6 ? `${t('Go')} · ${filled}/6` : t('Go')}
            </button>
          )}
        </SetupActionBar>
      </motion.div>
    </div>
  );
}

// Shared field presentation for the editor and read-only preparation card.
export function OpponentStartingSix({
  lineup: lu,
  roster,
  current,
  showOrdinals = false,
  activeSlot = null,
  positionAction,
}: {
  lineup: OppLineup;
  roster?: OpponentRosterPlayer[];
  current?: boolean;
  showOrdinals?: boolean;
  activeSlot?: number | null;
  positionAction?: (slot: number) => (() => void) | undefined;
}) {
  const Tile = positionAction ? 'button' : 'div';
  const lib = lu.libero;
  const anyLibero = lib.mode !== 'none' && !!(lib.rec || lib.def);
  const ordinals = showOrdinals ? opponentStartingOrdinals(lu) : [];
  return (
    <div className="border-t-[3px] border-secondary pt-4">
      {COURT_LAYOUT.map((row, r) => (
        <div
          key={row.includes(3) ? 'front' : 'back'}
          className={`grid grid-cols-3 gap-2 ${r === 1 ? 'mt-4 pt-4 border-t border-dashed border-line' : ''}`}
        >
          {row.map((pos) => {
            const i = pos - 1;
            const n = lu.nums[i];
            const name = !current ? roster?.find((p) => p.number === n)?.name.trim() : undefined;
            const active = activeSlot === i;
            const isLib = anyLibero && lib.replaces.includes(i);
            const onClick = positionAction?.(i);
            return (
              <Tile
                key={pos}
                {...(positionAction ? { onClick } : {})}
                data-opp-pos={pos}
                data-libero-replaced={isLib ? '1' : '0'}
                className={`h-20 lg:h-24 rounded-lg flex flex-col items-center justify-center gap-0.5 ${active ? 'border-2 border-secondary' : isLib ? 'border-[1.5px] border-secondary bg-secondary/10' : n ? 'border border-line' : 'border border-dashed border-mute'}`}
              >
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
                {n ? (
                  <span
                    title={name ? `#${n} ${name}` : undefined}
                    className={`font-display font-bold leading-none truncate max-w-full px-1 ${name ? 'text-xl uppercase' : 'text-3xl'}`}
                  >
                    {name ? `#${n} ${name}` : n}
                  </span>
                ) : (
                  <span className={`font-display text-2xl font-medium ${active ? 'text-secondary' : 'text-mute'}`}>
                    +
                  </span>
                )}
                {n && (
                  <span
                    data-opp-starting-role
                    className={`font-display text-[11px] font-bold tracking-[0.1em] ${isLib ? 'text-secondary' : 'text-mute'}`}
                  >
                    {t(lu.roles[i])}
                    {ordinals[i] ?? ''}
                    {isLib ? ' · L ✓' : ''}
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
