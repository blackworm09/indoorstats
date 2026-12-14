import { t } from './i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RotateCcw, RotateCw, X } from 'lucide-react';
import {
  AttackCode, GameState, Grade, MatchEvent, PendingRally, Player, PointReason, RallyStep, RatingCode, ScaleCode, Skill, StatEvent, TeamSide,
  ROLE_LABEL, ROLE_SHORT, COURT_LAYOUT,
} from './types';
import { currentSetNumber, legalSubsIn, playerLabel, setterFor, subsUsed } from './utils';
import { computeAlerts, N_MIN } from './alerts';
import { attackBreakdown, passRows, serveRows, winLoss } from './analysis';
import { CourtState, positionOf } from './court';
import { catAt, oppActive, oppCourt, OppCourt, OppPick, reconcileOppPick, validOppSelection, oppPassAttribution, oppReceptionStepKey } from './opp';
import { OppCourtTiles, OppLiberoSheet, OppPanel, OppSubSheet } from './OppViews';
import { OppAttackEvent, OppLibero, OpponentRosterPlayer, OppRole } from './types';
import PointHistory from './PointHistory';
import { activePlayers } from './roster';
import { OpponentChangeSheet } from './OpponentRosterEditor';
import { opponentCourtRole, opponentLiberoSwap } from './opponentRoster';
import { isExpectedReceiver } from './receptionGuidance';
import type { RallyEditor, RallySelection } from './resumeContext';
import { MatchHomeButton } from './SetupActionBar';

interface RallyViewProps {
  gameState: GameState;
  initialSelection?: RallySelection;
  onSelection?: (selection: RallySelection) => void;
  onPause?: (selection: RallySelection) => void;
  onDismissRestoredEditor?: (editor: RallyEditor, selection: RallySelection) => boolean;
  setPending: (p: PendingRally | null) => void;
  commitRally: (events: MatchEvent[], message: string, snapshot?: PendingRally) => void;
  onSub: (inId: string, outId: string) => void;
  onBack: () => void;      // last action
  canBack: boolean;
  onRotate: (delta: number) => void;
  court: CourtState;
  onOpenLineup: () => void;
  onFirstServe: (team: TeamSide) => void;
  onOppEvent: (e: MatchEvent) => void;      // their sub / rotation fix / libero change
  onOpenOppLineup: () => void;
  onAddOpponentPlayer: (player: OpponentRosterPlayer) => boolean;
}

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// ---------- Rating scales ----------
// Colour = quality of the action being rated: dark red worst … dark green best
export type Tone = 'poor' | 'rose' | 'low' | 'neu' | 'good' | 'mid' | 'top';
export const TONE_CLASS: Record<Tone, string> = {
  poor: 'bg-[#9F1239] text-white',
  rose: 'bg-[#F43F5E] text-[#0D0F12]',
  low: 'bg-[#FDA4AF] text-[#0D0F12]',
  neu: 'bg-[#262B33] text-[#F5F7FA]',
  good: 'bg-[#6EE7B7] text-[#0D0F12]',
  mid: 'bg-[#10B981] text-[#0D0F12]',
  top: 'bg-[#047857] text-white',
};
// Only tappable buttons get a border (lighter shade of the fill).
export const TONE_BORDER: Record<Tone, string> = {
  poor: 'border-2 border-[#C81E4E]', rose: 'border-2 border-[#FB7185]', low: 'border-2 border-[#FECDD3]',
  neu: 'border-2 border-[#4A515C]', good: 'border-2 border-[#A7F3D0]', mid: 'border-2 border-[#34D399]', top: 'border-2 border-[#10B981]',
};

interface ScaleItem<C extends RatingCode> { code: C; sym: string; label: string; tone: Tone; info: string; dataCode?: string }

export const SERVE_SCALE: ScaleItem<ScaleCode>[] = [
  { code: '=', sym: '=', label: 'Error', tone: 'poor', info: 'Serve error. +1 them.' },
  { code: '-', sym: '−', label: 'Negative', tone: 'low', info: 'They pass # or +. All options for them.' },
  { code: '!', sym: '!', label: 'OK', tone: 'neu', info: 'They pass !. No quick for them.' },
  { code: '+', sym: '+', label: 'Positive', tone: 'good', info: 'They pass −. High ball only for them.' },
  { code: '/', sym: '/', label: 'Overpass', tone: 'mid', info: 'They send it straight back. Free ball: our attack next.' },
  { code: '#', sym: '#', label: 'Ace', tone: 'top', info: '+1 us.' },
];

export const PASS_SCALE: ScaleItem<ScaleCode>[] = [
  { code: '=', sym: '=', label: 'Error', tone: 'poor', info: 'Aced or reception error. +1 them.' },
  { code: '/', sym: '/', label: 'Overpass', tone: 'rose', info: "Straight back or can't be attacked. Free ball for them." },
  { code: '-', sym: '−', label: 'Negative', tone: 'low', info: 'Far off the net or so low the setter must bump. High ball only.' },
  { code: '!', sym: '!', label: 'OK', tone: 'neu', info: 'High ball inside 3 m. No quick.' },
  { code: '+', sym: '+', label: 'Positive', tone: 'good', info: 'Setter moves a little. Quick still possible.' },
  { code: '#', sym: '#', label: 'Perfect', tone: 'top', info: 'Setter has every option.' },
];
// Our serve is rated by THEIR pass, on the same scale and colours as our own pass.
// Stored as a serve stat: THEIR_PASS_TO_SERVE maps their pass to our serve code; oppPass keeps the exact pass.
export const THEIR_PASS_TO_SERVE: Record<string, ScaleCode> = { '=': '#', '/': '/', '-': '+', '!': '!', '+': '-', '#': '-' };
export const THEIR_PASS_SCALE: ScaleItem<ScaleCode>[] = [
  { code: '=', sym: '=', label: 'Error', tone: 'poor', info: 'They are aced or make a reception error. +1 us.', dataCode: '#' },
  { code: '/', sym: '/', label: 'Overpass', tone: 'rose', info: 'Straight back to us. Free ball: our attack next.', dataCode: '/' },
  { code: '-', sym: '−', label: 'Negative', tone: 'low', info: 'Far off the net. High ball only for them.', dataCode: '+' },
  { code: '!', sym: '!', label: 'OK', tone: 'neu', info: 'High ball inside 3 m. No quick for them.', dataCode: '!' },
  { code: '+', sym: '+', label: 'Positive', tone: 'good', info: 'Setter moves a little. Quick still possible.', dataCode: '-' },
  { code: '#', sym: '#', label: 'Perfect', tone: 'top', info: 'Their setter has every option.', dataCode: '-' },
];

export const ATTACK_SCALE: ScaleItem<AttackCode>[] = [
  { code: 'err', sym: '−', label: 'Error', tone: 'poor', info: 'Out or net. +1 them.' },
  { code: 'blk', sym: '■', label: 'Blocked', tone: 'rose', info: 'Blocked for a point. +1 them. Counts as an error.' },
  { code: 'play', sym: '0', label: 'In play', tone: 'neu', info: 'They defend it.' },
  { code: 'rec', sym: '↺', label: 'Recycle', tone: 'good', info: 'Covered or played back by us. We attack again.' },
  { code: 'kill', sym: '#', label: 'Kill', tone: 'top', info: '+1 us.' },
];

export const OPP_ATTACK_SCALE: ScaleItem<AttackCode>[] = [
  { code: 'err', sym: '−', label: 'Error', tone: 'poor', info: 'Their attack out or net. +1 us.' },
  { code: 'blk', sym: '■', label: 'We block', tone: 'rose', info: 'We block it for a point. +1 us.' },
  { code: 'play', sym: '0', label: 'We dig', tone: 'neu', info: 'We dig it. Our attack next.' },
  { code: 'rec', sym: '↺', label: 'Recycle', tone: 'good', info: 'They keep it alive and attack again.' },
  { code: 'kill', sym: '#', label: 'Kill', tone: 'top', info: 'Their kill. +1 them.' },
];

// Coarse grade for the existing reports (stage 4 replaces these with the full scale)
export function gradeFor(skill: Skill, code: RatingCode): Grade {
  if (skill === 'attack' || skill === 'set') return code === 'kill' ? 'plus' : code === 'err' || code === 'blk' ? 'minus' : 'zero';
  if (skill === 'serve') return code === '#' ? 'plus' : code === '=' ? 'minus' : 'zero';
  return code === '#' || code === '+' ? 'plus' : code === '=' || code === '/' ? 'minus' : 'zero'; // pass
}

const CODE_TEXT: Record<string, string> = { err: 'error', blk: 'blocked', play: 'in play', rec: 'recycle', kill: 'kill', '-': '−' };
const codeText = (c: RatingCode) => (CODE_TEXT[c] ? t(CODE_TEXT[c]) : c);


/** IDS-125 RV-B01: resolve own-player breadcrumbs by action identity, not jersey text.
 * Keep the stored strings for opponent/team actions and ambiguous legacy history. */
export function renderRallyTrail(rally: PendingRally, players: readonly Player[]): string[] {
  const trail = rally.trail ?? [];
  if (rally.history.length !== trail.length
    || rally.history.some((h, i) => h?.trailCount !== i
      || !Number.isSafeInteger(h.actionCount) || h.actionCount < 0 || h.actionCount > rally.actions.length
      || (i > 0 && h.actionCount < rally.history[i - 1].actionCount))
    || (trail.length > 0 && rally.history[0].actionCount !== 0)) return trail;
  return trail.map((original, i) => {
    const h = rally.history[i];
    const start = h.actionCount;
    const end = rally.history[i + 1]?.actionCount ?? rally.actions.length;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)
      || start < 0 || end <= start || end > rally.actions.length) return original;
    const skill = h.step === 'our_serve' ? 'serve' : h.step === 'opp_serve' ? 'pass'
      : h.step === 'our_attack' ? 'attack' : null;
    if (!skill) return original;
    const actions = rally.actions.slice(start, end);
    if (actions.some(a => a.set !== rally.set || a.rallyId !== rally.id)) return original;
    const action = actions[actions.length - 1];
    if (action.kind !== 'stat' || action.skill !== skill || action.point !== null
      || action.oppPass !== undefined || !action.code) return original;
    if (skill === 'attack' ? !['play', 'rec'].includes(action.code)
      : !(skill === 'serve' ? ['/', '-', '!', '+'] : ['/', '-', '!', '+', '#']).includes(action.code)) return original;
    const setter = actions[0];
    if (actions.length !== 1 && !(skill === 'attack' && actions.length === 2
      && setter.kind === 'stat' && setter.skill === 'set' && setter.code === action.code)) return original;
    const index = players.findIndex(p => p.id === action.playerId);
    if (index < 0 || players.filter(p => p.id === action.playerId).length !== 1) return original;
    const key = skill === 'serve' ? '{who} serve {c}' : skill === 'pass' ? '{who} pass {c}' : '{who} attack {c}';
    return t(key, { who: playerLabel(players[index], index), c: codeText(action.code) });
  });
}

const STEP_TITLE: Record<RallyStep, string> = {
  our_serve: 'Their pass', opp_serve: 'Our pass', our_attack: 'Our attack', opp_attack: 'Their attack',
};

export default function RallyView({ gameState, setPending, commitRally, onSub, onBack, canBack, onRotate, court, onOpenLineup, onFirstServe, onOppEvent, onOpenOppLineup, onAddOpponentPlayer, initialSelection, onSelection, onPause, onDismissRestoredEditor }: RallyViewProps) {
  const setNum = currentSetNumber(gameState);
  const stored = gameState.pending && gameState.pending.set === setNum ? gameState.pending : null;
  const rally: PendingRally | null = stored ?? (court.serving ? { ...freshRally(court.serving, setNum), id: `r-${setNum}-${gameState.events.length}` } : null);

  // Selection belongs to one step: a new step starts clean in the same render (no leftover highlight)
  const [pick, setPick] = useState<{ key: string; id: string | null }>(initialSelection?.own ?? { key: '', id: null });
  const editor = initialSelection?.editor;
  const [quickFor, setQuickFor] = useState<string | null>(editor?.kind === 'quick' ? editor.playerId : null);
  const [oppPick, setOppPick] = useState<OppPick | null>(initialSelection?.opponent ?? null);
  const [oppSubFor, setOppSubFor] = useState<number | 'libero' | null>(
    editor?.kind === 'opponent-change' ? editor.target : editor?.kind === 'opponent-sub' ? editor.slot : null);
  const closeOpponentSub = () => { setOppSubFor(null); setRestoredOpponentEditor(false); };
  const [restoredOpponentEditor, setRestoredOpponentEditor] = useState(true);
  const opponentRoster = gameState.oppRoster?.length ? gameState.oppRoster : undefined;
  const [oppLibOpen, setOppLibOpen] = useState(editor?.kind === 'opponent-libero');
  const closeOpponentLibero = () => { setOppLibOpen(false); setRestoredOpponentEditor(false); };
  const oppOn = oppActive(gameState, setNum);
  const oc: OppCourt = useMemo(() => oppCourt(gameState, setNum), [gameState, setNum]);

  const serverSuggestion = rally?.step === 'our_serve' ? court.display[0] : null;
  // Timeouts do not start a new rally or clear a selection before its first action.
  const actionsBeforeRally = gameState.events.filter(event => event.kind !== 'timeout').length;
  const selectionRally = stored?.id ?? `standby-${setNum}-${actionsBeforeRally}`;
  const stepKey = rally ? `${selectionRally}-${rally.step}-${rally.actions.length}-${rally.history.length}` : 'none';
  const selected = pick.key === stepKey ? pick.id : (serverSuggestion ?? null);
  const setSelected = (id: string | null) => setPick({ key: stepKey, id });
  const receiving = oppOn && rally?.step === 'our_serve';
  const oppSelectionKey = receiving ? oppReceptionStepKey(gameState, setNum) : stepKey;
  const attacking = oppOn && rally?.step === 'opp_attack';
  const currentOppPick = receiving || attacking
    ? reconcileOppPick(oc, oppPick, oppSelectionKey, receiving)
    : null;

  // Update this component's state before committing the render.
  // An invalid opponent selection must not survive in hidden state.
  if (currentOppPick !== oppPick) setOppPick(currentOppPick);

  const oppSel = currentOppPick && currentOppPick.key === oppSelectionKey
    ? validOppSelection(oc, currentOppPick.slot, receiving, currentOppPick.num)
    : null;

  useLayoutEffect(() => {
    onSelection?.({ own: pick, opponent: currentOppPick });
  }, [pick, currentOppPick, onSelection]);
  const pauseEditor = (editor: RallyEditor) => onPause?.({ own: pick, opponent: currentOppPick, editor });
  const dismissRestored = (candidate?: RallyEditor) => !candidate
    || onDismissRestoredEditor?.(candidate, { own: pick, opponent: currentOppPick }) !== false;

  const roleOf = (id: string) => gameState.players.find(p => p.id === id)?.role;
  const nameOf = (id: string) => {
    const i = gameState.players.findIndex(p => p.id === id);
    return i >= 0 ? playerLabel(gameState.players[i], i) : '';
  };

  // Commit and remember the state before the final tap, so Back can reopen the rally
  const commitFrom = (events: MatchEvent[], msg: string) => commitRally(events, msg, rally ?? undefined);
  const trailOf = (r: PendingRally) => r.trail ?? [];
  const advance = (r: PendingRally, step: RallyStep, actions: PendingRally["actions"], crumb: string) => {
    setPending({
      ...r, step, actions, trail: [...trailOf(r), crumb], lastAt: Date.now(),
      history: [...r.history, { step: r.step, actionCount: r.actions.length, trailCount: trailOf(r).length }],
    });
  };

  const stat = (r: PendingRally, playerId: string, skill: Skill, code: RatingCode, point: TeamSide | null): StatEvent => ({
    kind: 'stat', id: uid('e'), rallyId: r.id, set: setNum, playerId, skill, code, grade: gradeFor(skill, code), point, timestamp: Date.now(),
    pos: positionOf(court, playerId) ?? undefined, rot: court.rotation ?? undefined,
    ...(code === 'rec' ? { recycle: true } : {}),
  });

  const endWithPoint = (r: PendingRally, team: TeamSide, reason: PointReason, extra: PendingRally['actions'] = [], msg = '', playerId?: string) => {
    const pointEvent: MatchEvent = { kind: 'point', id: uid('e'), rallyId: r.id, set: setNum, team, reason, timestamp: Date.now(), ...(playerId ? { playerId } : {}) };
    commitRally([...r.actions, ...extra, pointEvent], msg || (team === 'own' ? '+1 us' : '+1 them'), r);
  };

  const rateServe = (code: ScaleCode) => {
    if (!rally || !selected) return;
    const who = nameOf(selected);
    if (code === '#') return commitFrom([...rally.actions, stat(rally, selected, 'serve', code, 'own')], `${who} ace · +1 us`);
    if (code === '=') return commitFrom([...rally.actions, stat(rally, selected, 'serve', code, 'opponent')], `${who} serve error · +1 them`);
    // Overpass = free ball: our attack next. Everything else: they attack.
    advance(rally, code === '/' ? 'our_attack' : 'opp_attack', [...rally.actions, stat(rally, selected, 'serve', code, null)], t('{who} serve {c}', { who, c: codeText(code) }));
  };

  const rateTheirPass = (pass: ScaleCode) => {
    if (!rally || !selected) return;
    const who = nameOf(selected);
    const code = THEIR_PASS_TO_SERVE[pass];
    const passer = oppOn ? oppPassAttribution(oc, oppSel) : {};
    const ev: StatEvent = { ...stat(rally, selected, 'serve', code, code === '#' ? 'own' : null), oppPass: pass, ...passer };
    if (code === '#') return commitFrom([...rally.actions, ev], `${who} ace · +1 us`);
    advance(rally, code === '/' ? 'our_attack' : 'opp_attack', [...rally.actions, ev], t('Their pass {c}', { c: codeText(pass) }));
  };

  const ratePass = (code: ScaleCode) => {
    if (!rally || !selected) return;
    const who = nameOf(selected);
    if (code === '=') return endWithPoint(rally, 'opponent', 'opp_ace', [stat(rally, selected, 'pass', code, null)], `${who} aced · +1 them`);
    // Overpass = free ball for them
    advance(rally, code === '/' ? 'opp_attack' : 'our_attack', [...rally.actions, stat(rally, selected, 'pass', code, null)], t('{who} pass {c}', { who, c: codeText(code) }));
  };

  const rateAttack = (code: AttackCode) => {
    if (!rally || !selected) return;
    const who = nameOf(selected);
    // Setter gets an attempt on every teammate attack, an assist on a kill
    const setterId = setterFor(gameState, selected);
    const setEv = setterId ? [stat(rally, setterId, 'set', code, null)] : [];
    if (code === 'kill') {
      const assist = setterId ? ` · assist ${nameOf(setterId)}` : '';
      return commitFrom([...rally.actions, ...setEv, stat(rally, selected, 'attack', code, 'own')], `${who} kill${assist} · +1 us`);
    }
    if (code === 'err' || code === 'blk') return commitFrom([...rally.actions, ...setEv, stat(rally, selected, 'attack', code, 'opponent')], `${who} ${codeText(code)} · +1 them`);
    advance(rally, code === 'rec' ? 'our_attack' : 'opp_attack', [...rally.actions, ...setEv, stat(rally, selected, 'attack', code, null)], t('{who} attack {c}', { who, c: codeText(code) }));
  };

  // Freeball: a neutral team ball, no player stats. Ours → their attack next; theirs → our attack next.
  // If it drops, the scout uses Their fault / Our fault.
  const freeball = () => {
    if (!rally) return;
    if (rally.step === 'our_attack') advance(rally, 'opp_attack', rally.actions, t('Our freeball'));
    else if (rally.step === 'opp_attack') advance(rally, 'our_attack', rally.actions, t('Their freeball'));
  };

  // With opponent scouting: who attacked (optional tap) and, for the first attack after their reception, how they passed
  const oppAttackEv = (r: PendingRally, code: AttackCode): OppAttackEvent[] => {
    if (!oppOn) return [];
    const last = r.history[r.history.length - 1];
    const afterReception = r.servingTeam === 'own' && last?.step === 'our_serve';
    const serve = afterReception ? r.actions.find((a): a is StatEvent => a.kind === 'stat' && a.skill === 'serve' && !!a.oppPass) : undefined;
    const slot = typeof oppSel === 'number' ? oppSel : null;
    const posIdx = slot === null ? -1 : oc.posSlot.indexOf(slot);
    return [{ kind: 'oppAttack', id: uid('e'), rallyId: r.id, set: setNum, slot, num: slot === null ? '' : oc.nums[slot],
      cat: slot === null ? null : catAt(oc.roles[slot], posIdx), rot: oc.rotation, code, pass: serve?.oppPass ?? null, timestamp: Date.now() }];
  };

  const rateOpp = (code: AttackCode) => {
    if (!rally) return;
    const oa = oppAttackEv(rally, code);
    const who = oa[0]?.num ? ` #${oa[0].num}` : '';
    if (code === 'err') return endWithPoint(rally, 'own', 'opp_attack_error', oa, `Their attack error${who} · +1 us`);
    if (code === 'blk') return endWithPoint(rally, 'own', 'opp_blocked', oa, 'Our block · +1 us');
    if (code === 'kill') return endWithPoint(rally, 'opponent', 'opp_attack_point', oa, `Their kill${who} · +1 them`);
    advance(rally, code === 'rec' ? 'opp_attack' : 'our_attack', [...rally.actions, ...oa], code === 'rec' ? t('Their recycle') : (who ? `${t('We dig')}${who}` : t('We dig')));
  };

  const theirFault = () => rally && endWithPoint(rally, 'own', 'other', [], 'Their fault · +1 us');
  // Their service error, from the our-pass screen
  const theirServiceError = () => rally && endWithPoint(rally, 'own', 'opp_serve_error', [], 'Their service error · +1 us');
  const ourFault = () => rally && endWithPoint(rally, 'opponent', 'other', [], 'Our fault · +1 them');

  const unforcedError = (playerId: string) => {
    if (!rally) return;
    endWithPoint(rally, 'opponent', 'own_error', [], `${nameOf(playerId)} unforced error · +1 them`, playerId);
    setQuickFor(null);
  };

  const isEligible = (step: RallyStep, p: Player) =>
    step === 'our_serve' ? p.role !== 'libero' :
    step === 'opp_serve' ? true :
    step === 'our_attack' ? p.role !== 'libero' && !(p.role === 'setter' && [5, 6, 1].includes(court.display.indexOf(p.id) + 1)) : false;

  const used = subsUsed(gameState.events, setNum);
  // Subs only between rallies
  const rallyRunning = !!(stored && (stored.history.length > 0 || stored.actions.length > 0));
  const legalFor = (outId: string) => legalSubsIn(gameState, setNum, outId, court.positions);
  const roster = activePlayers(gameState);
  const quickPlayer = roster.find(p => p.id === quickFor);


  const crumbs = rally ? [rally.servingTeam === 'own' ? t('We serve') : t('They serve'), ...renderRallyTrail(rally, gameState.players)] : [];

  // Their pass (we serve) and their attack: their court. Our server is the player in P1 (preselected)
  const showOpp = oppOn && (rally?.step === 'opp_attack' || rally?.step === 'our_serve');
  const pickAttacker = rally?.step === 'opp_attack' || rally?.step === 'our_serve'; // attacker, or their passer (optional)
  // Accent follows the court on screen: orange = ours, purple = theirs
  const own = rally ? rally.step !== 'opp_attack' && !showOpp : true;
  const needsPick = !!rally && (rally.step === 'our_serve' || rally.step === 'opp_serve' || rally.step === 'our_attack');

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,47fr)_minmax(0,53fr)]">
      {/* LEFT: point history, alerts and stats */}
      <aside className="order-2 lg:order-1 shrink-0 lg:shrink flex flex-col lg:min-h-0 border-t lg:border-t-0 lg:border-r border-line">
        <PointHistory events={gameState.events} set={setNum} />
        <AlertsPanel gameState={gameState} rotation={court.rotation} display={court.display} />
        <StatsTable gameState={gameState} display={court.display} setNum={setNum} opp={oppOn ? oc : null} />
      </aside>

      {/* RIGHT: court, step, rating buttons */}
      <section className={`order-1 lg:order-2 shrink-0 lg:shrink flex flex-col lg:min-h-0 gap-3 p-4 lg:px-5 lg:py-4 border-t-[3px] ${own ? 'border-t-primary' : 'border-t-secondary'}`}>
        {showOpp ? (
          <>
            <div className="flex items-center gap-1.5">
              <button onClick={() => onOppEvent({ kind: 'oppRotate', id: uid('e'), set: setNum, delta: -1, timestamp: Date.now() })} aria-label="Their rotation back" data-opp-rot-minus className="h-9 px-2.5 rounded-md border border-secondary/50 text-secondary font-display font-bold text-xs flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />−1</button>
              <button onClick={() => onOppEvent({ kind: 'oppRotate', id: uid('e'), set: setNum, delta: 1, timestamp: Date.now() })} aria-label="Their rotation forward" data-opp-rot-plus className="h-9 px-2.5 rounded-md border border-secondary/50 text-secondary font-display font-bold text-xs flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" />+1</button>
              <div className="flex-1 flex justify-center">
                <button onClick={onOpenOppLineup} data-opp-rotation className="h-9 px-3 rounded-md border border-secondary/50 font-display text-lg font-bold tracking-[0.08em] uppercase text-secondary">{t('Opponent')} R{oc.rotation ?? '?'}</button>
              </div>
              <button onClick={() => setOppLibOpen(true)} data-opp-libchip className="h-9 px-3 rounded-md border border-secondary/50 text-secondary font-display font-bold text-xs tracking-[0.08em] uppercase whitespace-nowrap">
                {oc.libero.mode === 'none' ? `L –` : oc.libero.mode === 'two' ? `L #${oc.libero.rec || '?'} · #${oc.libero.def || '?'}` : `L #${oc.libero.rec || '?'}`}
              </button>
            </div>
            <OppCourtTiles receiving={rally?.step === "our_serve"} state={gameState} setNum={setNum} c={oc} selected={pickAttacker ? oppSel : null} onSelect={slot => pickAttacker && setOppPick(oppSel === slot ? null : {
              key: oppSelectionKey, slot, receiving,
              num: slot === 'libero' ? oc.liberoNum : oc.nums[slot]
            })} onLong={target => {
              if (target === 'libero' && !opponentRoster) setOppLibOpen(true);
              else setOppSubFor(target);
            }} />
            <p className="text-[11px] text-mute font-display tracking-[0.08em] uppercase -mt-1">{rally?.step === 'our_serve' ? t('Tap the passer · hold for a sub') : t('Tap the attacker · hold for a sub')}</p>
          </>
        ) : (<>
        <div className="flex items-center gap-1.5">
          <button onClick={() => onRotate(-1)} aria-label="Rotate back" className="h-9 px-2.5 rounded-md border border-line text-mute font-display font-bold text-xs flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />−1</button>
          <button onClick={() => onRotate(1)} aria-label="Rotate forward" className="h-9 px-2.5 rounded-md border border-line text-mute font-display font-bold text-xs flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" />+1</button>
          <div className="flex-1 flex justify-center">
            <button onClick={onOpenLineup} data-rotation className="h-9 px-3 rounded-md border border-line font-display text-lg font-bold tracking-[0.08em] uppercase text-ink">
              {court.rotation ? `R${court.rotation}` : t('Lineup')}
            </button>
          </div>
          <span data-subs className={`font-display font-bold tracking-[0.08em] uppercase text-[13px] whitespace-nowrap ${used >= gameState.subLimit ? 'text-bad' : 'text-mute'}`}>{t('Subs')} {used}/{gameState.subLimit}</span>
        </div>
        <div className="space-y-2.5">
          {COURT_LAYOUT.map((row, r) => (
            <div key={r} className={`grid grid-cols-3 gap-2.5 ${r === 1 ? 'pt-2.5 border-t border-dashed border-line' : ''}`}>
              {row.map(pos => {
                const id = court.display[pos - 1];
                const i = gameState.players.findIndex(p => p.id === id);
                const p = i >= 0 ? gameState.players[i] : null;
                const ok = !!(p && rally && isEligible(rally.step, p));
                return (
                  <CourtSlot key={pos} pos={pos} player={p} label={p ? (p.name.trim() || playerLabel(p, i)) : '–'} selected={!!p && selected === p.id}
                    dimmed={needsPick && !ok} receiving={rally?.step === 'opp_serve'}
                    onTap={() => { if (!p) return; if (ok) setSelected(p.id); else setQuickFor(p.id); }}
                    onLong={() => p && setQuickFor(p.id)} />
                );
              })}
            </div>
          ))}
        </div>
        <p className="text-[11px] text-mute font-display tracking-[0.08em] uppercase -mt-1">{t("Hold a player for error or sub")}</p>
        </>)}

        {!rally ? (
          <div className="flex-1 flex items-center justify-center">
            {court.hasLineup ? (
              <div className="grid grid-cols-2 gap-3 w-full">
                <button onClick={() => onFirstServe('own')} className="h-28 rounded-xl bg-primary text-[#0D0F12] font-display font-bold tracking-[0.12em] uppercase text-2xl">{t("We serve")}</button>
                <button onClick={() => onFirstServe('opponent')} className="h-28 rounded-xl bg-secondary text-[#0D0F12] font-display font-bold tracking-[0.12em] uppercase text-2xl">{t("They serve")}</button>
              </div>
            ) : (
              <button onClick={onOpenLineup} className="h-20 px-10 rounded-xl bg-primary text-[#0D0F12] font-display font-bold tracking-[0.12em] uppercase text-xl">{t('Set lineup for set {n}', { n: setNum })}</button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mt-1">
              <h2 className={`flex-1 font-display text-2xl xl:text-3xl font-bold tracking-[0.06em] uppercase leading-none ${own && rally.step !== 'our_serve' ? 'text-primary' : 'text-secondary'}`}>{t(STEP_TITLE[rally.step])}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 -mt-1 font-display text-[13px] font-semibold tracking-[0.1em] uppercase text-mute">
              {/* Back = last action. Right after a point it reopens that rally at its final rating */}
              <button onClick={onBack} disabled={!canBack} data-back
                className="h-8 px-3 mr-1 rounded-md border-[1.5px] border-ink text-ink font-display font-bold text-xs tracking-[0.1em] uppercase disabled:opacity-25 disabled:border-line disabled:text-mute">← {t('Back')}</button>
              {crumbs.map((c, i) => <span key={i}>{i > 0 && <span className="mr-2 opacity-50">/</span>}{c}</span>)}
            </div>
            <div className="lg:flex-1 flex flex-col justify-center py-2 lg:py-0">
              {/* No exit animation: old buttons must never stay tappable after a step change */}
              <motion.div key={stepKey} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.1 }}>
                {rally.step === 'our_serve' && <Scale items={THEIR_PASS_SCALE} cols={3} disabled={!selected} onPick={rateTheirPass} />}
                {rally.step === 'opp_serve' && <Scale items={PASS_SCALE} cols={3} disabled={!selected} onPick={ratePass} />}
                {rally.step === 'our_attack' && <Scale items={ATTACK_SCALE} cols={5} disabled={!selected} onPick={rateAttack} />}
                {rally.step === 'opp_attack' && <Scale items={OPP_ATTACK_SCALE} cols={5} disabled={false} onPick={rateOpp} />}
                {needsPick && !selected && (
                  <p className="mt-3 text-center font-display text-xs font-semibold tracking-[0.12em] uppercase text-mute">{t("Tap the player on the court")}</p>
                )}
              </motion.div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={theirFault} className="h-11 rounded-lg border border-line font-display font-bold tracking-[0.06em] uppercase text-sm px-1 leading-tight">{t("Their fault")}</button>
              <button onClick={ourFault} className="h-11 rounded-lg border border-line font-display font-bold tracking-[0.06em] uppercase text-sm px-1 leading-tight">{t("Our fault")}</button>
              {rally.step === 'our_attack' || rally.step === 'opp_attack' ? (
                <div className="relative">
                  <button onClick={freeball} data-freeball
                    className={`w-full h-11 rounded-lg border-[1.5px] font-display font-bold tracking-[0.1em] uppercase text-sm ${rally.step === 'our_attack' ? 'border-primary text-primary' : 'border-secondary text-secondary'}`}>{t('Freeball')}</button>
                  <span className="absolute top-1 right-1 flex leading-none"><InfoDot light text={rally.step === 'our_attack' ? t('We send a freeball over. Neutral, no player stats. Their attack next. If it drops: Their fault.') : t('They send a freeball over. Neutral. Our attack next. If it drops: Our fault.')} /></span>
                </div>
              ) : rally.step === 'our_serve' ? (
                <button onClick={() => rateServe('=')} disabled={!selected} data-code="=" data-serve-error
                  className="h-11 rounded-lg border-[1.5px] border-[#C81E4E] text-[#FDA4AF] font-display font-bold tracking-[0.06em] uppercase text-sm px-1 leading-tight disabled:opacity-30">{t('Service error')}</button>
              ) : rally.step === 'opp_serve' && rally.actions.length === 0 ? (
                <button onClick={theirServiceError} data-their-serve-error
                  className="h-11 rounded-lg border-[1.5px] border-secondary text-secondary font-display font-bold tracking-[0.06em] uppercase text-sm px-1 leading-tight">{t('Service error')}</button>
              ) : <div />}
            </div>
          </>
        )}
      </section>

      {oppSubFor !== null && opponentRoster && (
        <OpponentChangeSheet key={oppSubFor} court={oc} roster={opponentRoster} target={oppSubFor} opponentName={gameState.opponentName}
          onAdd={onAddOpponentPlayer} onClose={() => {
            if (dismissRestored(restoredOpponentEditor && editor?.kind === 'opponent-change' ? editor : undefined)) closeOpponentSub();
          }}
          initialPlayer={restoredOpponentEditor && editor?.kind === 'opponent-change' ? editor.adding : undefined}
          onPause={onPause && ((target, adding) => pauseEditor({ kind: 'opponent-change', target, adding }))}
          onPick={(player, target) => {
            const common = { id: uid('e'), set: setNum, timestamp: Date.now() };
            if (target === 'libero') {
              const libero = opponentLiberoSwap(oc, player);
              if (!libero) return;
              onOppEvent({ ...common, kind: 'oppLibero', libero });
            } else {
              const role = opponentCourtRole(player);
              if (!role) return;
              onOppEvent({ ...common, kind: 'oppSub', slot: target, num: player.number, role });
            }
            closeOpponentSub();
          }} />
      )}
      {typeof oppSubFor === 'number' && !opponentRoster && (
        <OppSubSheet c={oc} slot={oppSubFor} onClose={() => {
          if (dismissRestored(restoredOpponentEditor && editor?.kind === 'opponent-sub' ? editor : undefined)) closeOpponentSub();
        }}
          initial={restoredOpponentEditor && editor?.kind === 'opponent-sub' ? editor : undefined}
          onPause={onPause && ((number, role) => pauseEditor({ kind: 'opponent-sub', slot: oppSubFor, number, role }))}
          onDone={(num: string, role: OppRole, fix: boolean) => { onOppEvent({ kind: 'oppSub', id: uid('e'), set: setNum, slot: oppSubFor, num, role, ...(fix ? { fix: true } : {}), timestamp: Date.now() }); closeOpponentSub(); }} />
      )}
      {oppLibOpen && (
        <OppLiberoSheet c={oc} roster={opponentRoster} onClose={() => {
          if (dismissRestored(restoredOpponentEditor && editor?.kind === 'opponent-libero' ? editor : undefined)) closeOpponentLibero();
        }}
          initial={restoredOpponentEditor && editor?.kind === 'opponent-libero' ? editor : undefined}
          onPause={onPause && (draft => pauseEditor({ kind: 'opponent-libero', ...draft }))}
          onDone={(l: OppLibero) => { onOppEvent({ kind: 'oppLibero', id: uid('e'), set: setNum, libero: l, timestamp: Date.now() }); closeOpponentLibero(); }} />
      )}
      <AnimatePresence>
        {quickFor && quickPlayer && (
          <QuickSheet key="quick" player={quickPlayer} pos={positionOf(court, quickFor)}
            label={nameOf(quickFor)} players={roster} legal={legalFor(quickFor)} blocked={rallyRunning} canError={!!rally}
            used={used} limit={gameState.subLimit}
            onPause={onPause && (() => pauseEditor({ kind: 'quick', playerId: quickFor }))}
            onError={() => unforcedError(quickFor)} onSub={inId => { onSub(inId, quickFor); setQuickFor(null); }} onClose={() => {
              if (dismissRestored(editor?.kind === 'quick' && editor.playerId === quickFor ? editor : undefined)) setQuickFor(null);
            }} />
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------- Left panel ----------

type AlertFilter = 'all' | 'player' | 'rotation' | 'team';
const alertCat = (id: string): Exclude<AlertFilter, 'all'> => /^A(3|4|8r)/.test(id) ? 'rotation' : /^A(5|7)$/.test(id) ? 'team' : 'player';
const FILTER_LABEL: Record<AlertFilter, string> = { all: 'All', player: 'Players', rotation: 'Rotation', team: 'Team' };
const TAG_LABEL: Record<Exclude<AlertFilter, 'all'>, string> = { player: 'Player', rotation: 'Rotation', team: 'Team' };

// Top 3 now; Show all = every alert that is true now plus everything logged this match
function AlertsPanel({ gameState, rotation, display }: { gameState: GameState; rotation: number | null; display: (string | null)[] }) {
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [menu, setMenu] = useState(false);
  const all = useMemo(() => computeAlerts(gameState, rotation, display), [gameState, rotation, display]);
  const keep = (id: string) => filter === 'all' || alertCat(id) === filter;
  const now = all.filter(a => keep(a.id));
  const shown = showAll ? now : now.slice(0, 3);
  const log = showAll ? [...(gameState.alertLog ?? [])].filter(a => keep(a.id)).reverse() : [];
  const tagTone = (_id: string) => 'text-mute';
  return (
    <div className={`flex flex-col p-4 lg:px-5 lg:py-4 min-h-0 ${showAll ? 'flex-1' : ''}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="font-display text-sm font-bold tracking-[0.14em] uppercase">{t("Alerts")}</span>
        <span className="font-display text-xs font-bold tracking-[0.1em] uppercase text-mute">· {now.length}</span>
        <InfoDot light text={t('Max 3, most important first. Shown while true. No rate before {n} actions. Starts fresh every set.', { n: N_MIN })} />
        <div className="flex-1" />
        <div className="relative">
          <button onClick={() => setMenu(m => !m)} data-alert-filter
            className="h-8 px-2.5 rounded-md border border-line font-display font-bold tracking-[0.08em] uppercase text-xs whitespace-nowrap">{t('Filter')}: {t(FILTER_LABEL[filter])} ▾</button>
          {menu && (
            <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-44 rounded-lg bg-surface border border-line shadow-2xl p-1">
              {(Object.keys(FILTER_LABEL) as AlertFilter[]).map(f => (
                <button key={f} onClick={() => { setFilter(f); setMenu(false); }}
                  className={`w-full text-left px-3 py-2 rounded-md font-display font-bold tracking-[0.06em] uppercase text-sm ${filter === f ? 'text-ink bg-background' : ''}`}>{t(FILTER_LABEL[f])}</button>
              ))}
            </div>
          )}
        </div>
        <button onClick={() => setShowAll(v => !v)} data-alert-all
          className={`h-8 px-2.5 rounded-md border font-display font-bold tracking-[0.08em] uppercase text-xs whitespace-nowrap ${showAll ? 'border-ink text-ink' : 'border-line'}`}>{showAll ? t('Top 3') : t('Show all')}</button>
      </div>
      <div className={showAll ? 'flex-1 min-h-0 overflow-y-auto' : ''}>
        {shown.length === 0 && <p className="text-sm text-mute py-2">{t("Nothing right now.")}</p>}
        {shown.map(a => (
          <div key={a.id} data-alert={a.id} className="flex gap-3 items-start py-2 border-t border-line">
            <span className={`w-[70px] shrink-0 pt-0.5 font-display text-[11px] font-bold tracking-[0.1em] uppercase ${tagTone(a.id)}`}>{t(TAG_LABEL[alertCat(a.id)])}</span>
            <span className={`text-sm leading-snug font-bold ${a.tone === 'bad' ? '' : 'text-mute'}`}>{a.text}</span>
          </div>
        ))}
        {showAll && log.length > 0 && (
          <>
            <div className="pt-3 pb-1 font-display text-[11px] font-bold tracking-[0.14em] uppercase text-mute">{t('Earlier')}</div>
            {log.map((a, k) => (
              <div key={`${a.id}-${a.time}-${k}`} data-alert-log className="flex gap-3 items-start py-1.5 border-t border-line">
                <span className="w-[70px] shrink-0 pt-0.5 font-display text-[11px] font-bold tracking-[0.06em] text-mute whitespace-nowrap">{t('SET')} {a.set} · {a.own}:{a.opponent}</span>
                <span className="text-[13px] leading-snug text-mute">{a.text}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

const pctTxt = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '–');

// Dot colours = the rating button colours (neutral a bit lighter so it shows on the dark panel)
const DOT_BG: Record<Tone, string> = { poor: '#9F1239', rose: '#F43F5E', low: '#FDA4AF', neu: '#4A515C', good: '#6EE7B7', mid: '#10B981', top: '#047857' };
const FORM_N = 5;
const toneOfStat = (e: StatEvent): Tone => {
  const c = e.code;
  if (e.skill === 'attack') {
    const k = c ?? (e.grade === 'plus' ? 'kill' : e.grade === 'minus' ? 'err' : 'play');
    return k === 'err' || k === 'blk' ? 'poor' : k === 'rec' ? 'good' : k === 'kill' ? 'top' : 'neu'; // error and blocked: one red
  }
  const scale = e.skill === 'pass' ? PASS_SCALE : SERVE_SCALE;
  const hit = c ? scale.find(x => x.code === c) : undefined;
  return hit ? hit.tone : e.grade === 'plus' ? 'top' : e.grade === 'minus' ? 'poor' : 'neu';
};

// W-L next to the jersey number: grey, coloured from ±3
export function WL({ v, className = 'ml-1.5 text-[11px] align-[1px]' }: { v: number; className?: string }) {
  const tone = v >= 3 ? 'text-good' : v <= -3 ? 'text-bad' : 'text-mute';
  return <span data-wl={v} className={`font-display font-bold ${className} ${tone}`}>{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '±0'}</span>;
}

function Dots({ list }: { list: StatEvent[] }) {
  const last = list.slice(-FORM_N);
  return (
    <div className="flex gap-1.5 justify-center" data-dots={last.map(toneOfStat).join(',')}>
      {Array.from({ length: FORM_N - last.length }).map((_, i) => <span key={`e${i}`} className="w-[18px] h-[18px] rounded-full border-[1.5px] border-dashed border-[#2E333B]" />)}
      {last.map(e => <span key={e.id} className="w-[18px] h-[18px] rounded-full" style={{ background: DOT_BG[toneOfStat(e)] }} />)}
    </div>
  );
}

// SET: current set per player (on court first, then bench). FORM: each player's own last 5 per skill, on court only.
function StatsTable({ gameState, display, setNum, opp }: { gameState: GameState; display: (string | null)[]; setNum: number; opp: OppCourt | null }) {
  const [mode0, setMode] = useState<'set' | 'form' | 'opp'>(() => { try { const v = localStorage.getItem('indoorstats_statsview'); return v === 'form' || v === 'opp' ? v : 'set'; } catch { return 'set'; } });
  const mode = mode0 === 'opp' && !opp ? 'set' : mode0;
  const pickMode = (m: 'set' | 'form' | 'opp') => { setMode(m); try { localStorage.setItem('indoorstats_statsview', m); } catch { /* ignore */ } };
  const atk = useMemo(() => attackBreakdown(gameState, setNum), [gameState, setNum]);
  const pass = useMemo(() => passRows(gameState, setNum), [gameState, setNum]);
  const serve = useMemo(() => serveRows(gameState, setNum), [gameState, setNum]);
  const wl = useMemo(() => winLoss(gameState, setNum), [gameState, setNum]);
  const num = (p: Player) => parseInt(p.number, 10) || 999;
  const onCourt = gameState.players.filter(p => display.includes(p.id)).sort((a, b) => num(a) - num(b));
  const bench = activePlayers(gameState).filter(p => !display.includes(p.id)).sort((a, b) => num(a) - num(b));
  const th = 'font-display text-[11px] font-bold tracking-[0.08em] text-mute text-right px-1.5 pb-1.5';
  const grp = 'font-display text-[13px] font-bold tracking-[0.12em] uppercase text-ink text-center px-1.5 pb-0.5 border-l border-line';
  const td = 'text-right px-1.5 py-[5px] font-display text-[15px] font-bold tabular-nums';
  const label = (p: Player) => p.number.trim() || p.name.trim().slice(0, 3).toUpperCase();
  const row = (p: Player, dim: boolean) => {
    const a = atk.find(r => r.id === p.id);
    const ps = pass.find(r => r.id === p.id);
    const sv = serve.find(r => r.id === p.id);
    const c = a?.counts;
    const eff = a?.line.eff ?? null;
    const att = a?.line.att ?? 0;
    const effTone = eff === null || att < N_MIN ? 'text-mute' : eff >= 0.3 ? 'text-good' : eff < 0.15 ? 'text-bad' : '';
    const pPos = ps ? ps.counts['#'] + ps.counts['+'] : 0;
    const pTone = !ps || ps.n < N_MIN ? '' : pPos / ps.n >= 0.5 ? 'text-good' : pPos / ps.n < 0.35 ? 'text-bad' : '';
    const err = c ? c.err + c.blk : 0;
    return (
      <tr key={p.id} data-stat={p.name.trim() || p.number} className={`border-t border-line ${dim ? 'opacity-45' : ''}`}>
        <td className="px-1.5 py-[5px] font-display text-base font-bold whitespace-nowrap w-14">{label(p)}<WL v={wl[p.id] ?? 0} /></td>
        <td className={`${td} border-l border-line ${effTone}`}>{eff === null ? '–' : `${eff < 0 ? '−' : ''}${Math.abs(Math.round(eff * 100))}%`}</td>
        <td className={`${td} ${c?.kill ? 'text-good' : 'text-mute'}`}>{c ? c.kill : 0}</td>
        <td className={`${td} ${c && c.play + c.rec ? '' : 'text-mute'}`}>{c ? c.play + c.rec : 0}</td>
        <td className={`${td} ${err ? 'text-bad' : 'text-mute'}`}>{err}</td>
        <td className={`${td} text-mute`}>{att}</td>
        <td className={`${td} border-l border-line ${pTone}`}>{ps ? pctTxt(pPos, ps.n) : '–'}</td>
        <td className={td}>{ps ? pctTxt(ps.counts['='] + ps.counts['/'] + ps.counts['-'], ps.n) : '–'}</td>
        <td className={`${td} border-l border-line`}>{sv ? pctTxt(sv.counts['#'] + sv.counts['/'] + sv.counts['+'], sv.n) : '–'}</td>
        <td className={td}>{sv ? pctTxt(sv.counts['='] + sv.counts['-'], sv.n) : '–'}</td>
      </tr>
    );
  };
  // FORM: whole match, in the order things happened
  const stats = useMemo(() => gameState.events.filter((e): e is StatEvent => e.kind === 'stat'), [gameState.events]);
  const of = (id: string, skill: Skill) => stats.filter(e => e.playerId === id && e.skill === skill);
  const toggle = (
    <div className="flex rounded-lg border border-line overflow-hidden" role="group" aria-label="Stats view">
      {(opp ? (['set', 'form', 'opp'] as const) : (['set', 'form'] as const)).map(m => (
        <button key={m} onClick={() => pickMode(m)} data-statsmode={m}
          className={`h-8 px-3 font-display font-bold text-xs tracking-[0.1em] uppercase ${mode === m ? (m === 'opp' ? 'bg-secondary text-[#0D0F12]' : 'bg-ink text-[#0D0F12]') : 'text-mute'}`}>{m === 'set' ? t('Set') : m === 'form' ? t('Form') : t('Opponent')}</button>
      ))}
    </div>
  );
  const legend = (tone: Tone, text: string) => (
    <span className="inline-flex items-center gap-1.5 mr-3"><span className="w-[11px] h-[11px] rounded-full" style={{ background: DOT_BG[tone] }} />{text}</span>
  );
  return (
    <div className="flex-1 min-h-0 flex flex-col border-t border-line p-4 lg:px-5 lg:py-4">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="font-display text-sm font-bold tracking-[0.14em] uppercase">{t('Stats')}</span>
        <span className="font-display text-xs font-bold tracking-[0.1em] uppercase text-mute truncate">{mode === 'set' ? `· ${t('Set')} ${setNum}` : mode === 'form' ? `· ${t('Last 5 per player, oldest → newest')}` : ''}</span>
        <div className="flex-1" />
        {mode === 'set' && <InfoDot light text={t('K kills · N in play + recycle · ERR error + blocked · TOT attacks. Pass POS # and +, NEG = / −. Serve POS # / +, NEG = and −.')} />}
        {toggle}
      </div>
      {mode === 'opp' && opp ? <OppPanel state={gameState} setNum={setNum} c={opp} /> :
      <div className="flex-1 min-h-0 overflow-y-auto">
        {mode === 'set' ? (
          <table className="w-full border-collapse" data-stats>
            <thead>
              <tr><th /><th colSpan={5} className={grp}>{t('Attack')}</th><th colSpan={2} className={grp}>{t('Pass')}</th><th colSpan={2} className={grp}>{t('Serve')}</th></tr>
              <tr>
                <th className={`${th} text-left`}># W-L</th>
                <th className={`${th} border-l border-line`}>{t('EFF')}</th><th className={th}>K</th><th className={th}>N</th><th className={th}>{t('ERR')}</th><th className={th}>{t('TOT')}</th>
                <th className={`${th} border-l border-line`}>{t('POS')}</th><th className={th}>{t('NEG')}</th>
                <th className={`${th} border-l border-line`}>{t('POS')}</th><th className={th}>{t('NEG')}</th>
              </tr>
            </thead>
            <tbody>
              {onCourt.map(p => row(p, false))}
              {bench.length > 0 && (
                <tr><td colSpan={10} className="pt-2.5 pb-1 px-1.5 font-display text-[11px] font-bold tracking-[0.14em] uppercase text-mute border-t border-[#3A404A]">{t('Bench')}</td></tr>
              )}
              {bench.map(p => row(p, true))}
            </tbody>
          </table>
        ) : (
          <>
            <table className="w-full border-collapse" data-form>
              <thead>
                <tr>
                  <th className={`${th} text-left`}>#</th>
                  <th className={grp}>{t('Attack')}</th><th className={grp}>{t('Pass')}</th><th className={grp}>{t('Serve')}</th>
                </tr>
              </thead>
              <tbody>
                {onCourt.map(p => (
                  <tr key={p.id} data-form-row={p.name.trim() || p.number} className="border-t border-line">
                    <td className="px-1.5 py-2 font-display text-base font-bold w-10">{label(p)}</td>
                    <td className="px-1.5 py-2 border-l border-line"><Dots list={of(p.id, 'attack')} /></td>
                    <td className="px-1.5 py-2 border-l border-line"><Dots list={of(p.id, 'pass')} /></td>
                    <td className="px-1.5 py-2 border-l border-line"><Dots list={of(p.id, 'serve')} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 font-display text-[11px] font-bold tracking-[0.06em] uppercase text-mute">
              {legend('poor', t('Error / blocked'))}{legend('neu', t('In play'))}{legend('good', t('Recycle'))}{legend('top', t('Kill'))}
            </div>
          </>
        )}
      </div>}
    </div>
  );
}

export function freshRally(servingTeam: TeamSide, set: number): PendingRally {
  return { id: uid('r'), set, servingTeam, step: servingTeam === 'own' ? 'our_serve' : 'opp_serve', actions: [], trail: [], history: [] };
}

// ---------- Pieces ----------

export function InfoDot({ text, light }: { text: string; light?: boolean }) {
  const [open, setOpen] = useState(false);
  // Closes on its own after 4.5 s, or on the next tap anywhere
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setOpen(false), 4500);
    const close = () => setOpen(false);
    const id = window.setTimeout(() => document.addEventListener('pointerdown', close), 0);
    return () => { window.clearTimeout(timer); window.clearTimeout(id); document.removeEventListener('pointerdown', close); };
  }, [open]);
  return (
    <span className="relative inline-flex leading-none">
      {/* Small circle with a ~24px tap area, kept in the corner so it is not hit by accident */}
      <span role="button" tabIndex={0} aria-label="Info"
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        onPointerDown={e => e.stopPropagation()}
        className="p-[5px] -m-[5px] cursor-pointer inline-flex">
        <span className={`w-[14px] h-[14px] rounded-full border flex items-center justify-center text-[10px] leading-none italic font-bold font-serif ${light ? 'border-white/45 text-white/75' : 'border-black/30 text-black/55'}`}>i</span>
      </span>
      {open && (
        <span onClick={e => { e.stopPropagation(); setOpen(false); }}
          className="absolute right-0 bottom-[calc(100%+8px)] z-20 w-52 rounded-lg bg-ink text-[#0B0C0E] px-3 py-2 text-[13px] font-bold leading-snug shadow-2xl normal-case tracking-normal text-left font-sans">{text}</span>
      )}
    </span>
  );
}

function Scale<C extends RatingCode>({ items, cols, disabled, onPick }: { items: ScaleItem<C>[]; cols: 3 | 5; disabled: boolean; onPick: (c: C) => void }) {
  return (
    <div className={`grid gap-2 ${cols === 3 ? 'grid-cols-3' : 'grid-cols-5'}`}>
      {items.map(it => {
        const light = it.tone === 'poor' || it.tone === 'neu' || it.tone === 'top';
        return (
          <div key={it.code} className="relative">
            <button onClick={() => onPick(it.code)} disabled={disabled} data-code={it.dataCode ?? it.code}
              className={`w-full ${cols === 3 ? 'h-20 lg:h-[88px] xl:h-28' : 'h-24 lg:h-28 xl:h-32'} rounded-xl flex flex-col items-center justify-center gap-1.5 transition-transform active:scale-95 disabled:opacity-30 ${TONE_CLASS[it.tone]} ${TONE_BORDER[it.tone]}`}>
              <span className={`font-display font-bold leading-[0.9] ${cols === 3 ? 'text-5xl' : 'text-[44px]'}`}>{it.sym}</span>
              <span className={`font-display font-bold uppercase text-center leading-tight px-1 ${cols === 3 ? 'text-[15px] tracking-[0.12em]' : 'text-[12px] lg:text-[13px] tracking-[0.02em]'}`}>{t(it.label)}</span>
            </button>
            <span className="absolute top-1 right-1 flex leading-none"><InfoDot text={t(it.info)} light={light} /></span>
          </div>
        );
      })}
    </div>
  );
}

function CourtSlot({ pos, player, label, selected, dimmed, receiving, onTap, onLong }: {
  pos: number; player: Player | null; label: string; selected: boolean; dimmed: boolean; receiving: boolean; onTap: () => void; onLong: () => void;
}) {
  const timer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fireLong = () => { if (longFired.current) return; longFired.current = true; window.clearTimeout(timer.current); onLong(); };
  // Touch browsers cancel the pointer during a hold (pointercancel/pointerleave), so only movement or lifting the finger stops it
  const start = (e: React.PointerEvent) => {
    longFired.current = false; origin.current = { x: e.clientX, y: e.clientY };
    window.clearTimeout(timer.current); timer.current = window.setTimeout(fireLong, 450);
  };
  const move = (e: React.PointerEvent) => {
    const o = origin.current;
    if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) { window.clearTimeout(timer.current); origin.current = null; }
  };
  const end = () => { window.clearTimeout(timer.current); origin.current = null; };
  const libero = player?.role === 'libero';
  const expected = isExpectedReceiver(receiving, player?.role, !!player);
  return (
    <button
      onPointerDown={start} onPointerMove={move} onPointerUp={end}
      onContextMenu={e => { e.preventDefault(); if (origin.current || timer.current) fireLong(); }}
      onClick={() => { if (!longFired.current) onTap(); longFired.current = false; }}
      style={{ WebkitTouchCallout: 'none', touchAction: 'manipulation' }}
      data-slot={label} data-expected-receiver={expected ? "1" : "0"} data-dim={dimmed ? '1' : '0'}
      className={`h-[68px] xl:h-20 rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 transition-none select-none ${
        selected ? 'border-[1.5px] border-primary' : libero ? 'border border-dashed border-mute' : 'border border-line'
      } ${expected ? 'bg-primary/25' : selected && !receiving ? 'bg-primary/10' : ''} ${dimmed ? 'opacity-35' : ''}`}>
      <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">P{pos}</span>
      {/* Our court shows jersey numbers only; the name is a fallback when no number is set */}
      <span data-jersey className={`font-display ${player?.number.trim() ? 'text-[34px] xl:text-[40px]' : 'text-lg xl:text-xl uppercase'} font-bold leading-none truncate max-w-full ${selected ? 'text-primary' : ''}`}>{player ? (player.number.trim() || label) : label}</span>
      {player && <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute whitespace-nowrap">{t(ROLE_SHORT[player.role])}</span>}{expected && <span className="sr-only">{t("Expected receiver")}</span>}
    </button>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  // Lifting the finger after a long press sends a tap that would land on the backdrop: ignore taps right after opening
  const openedAt = useRef(Date.now());
  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/70"
      onClick={() => { if (Date.now() - openedAt.current > 500) onClose(); }}>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.15 }}
        onClick={e => e.stopPropagation()}
        className="bg-surface border border-line p-5 rounded-t-2xl sm:rounded-2xl w-full max-w-md shadow-2xl max-h-[85dvh] overflow-y-auto space-y-4">
        {children}
      </motion.div>
    </div>
  );
}

function QuickSheet({ player, pos, label, players, legal, blocked, canError, used, limit, onError, onSub, onClose, onPause }: {
  player: Player; pos: number | null; label: string; players: Player[]; legal: string[]; blocked: boolean; canError: boolean;
  used: number; limit: number; onError: () => void; onSub: (inId: string) => void; onClose: () => void; onPause?: () => void;
}) {
  // Only legal subs are offered (see legalSubsIn)
  const bench = players.map((p, i) => ({ p, i })).filter(x => legal.includes(x.p.id));
  // Suggested first: same role; setter and opposite also suggest each other. Then by jersey number.
  const pair: Partial<Record<string, string>> = { setter: 'opposite', opposite: 'setter' };
  const suggested = (r: string) => r === player.role || r === pair[player.role];
  const rank = (r: string) => (r === player.role ? 0 : suggested(r) ? 1 : 2);
  const num = (x: { p: Player }) => parseInt(x.p.number, 10) || 999;
  const sorted = [...bench].sort((a, b) => rank(a.p.role) - rank(b.p.role) || num(a) - num(b));
  const subsOpen = !blocked && used < limit;
  return (
    <Sheet onClose={onClose}>
      <div className="flex justify-between items-start">
        <div>
          <div className="font-display text-3xl font-bold uppercase tracking-[0.04em] leading-none">{label}</div>
          <div className="font-display text-xs font-semibold tracking-[0.12em] text-mute mt-1">{t(ROLE_SHORT[player.role])}{pos ? ` · P${pos}` : ''}</div>
        </div>
        <div className="flex items-center gap-2">
          {onPause && <MatchHomeButton onHome={onPause} />}
          <button onClick={onClose} aria-label={t('Close')} className="w-10 h-10 rounded-lg border border-line flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
      </div>
      <div className="relative">
        <button onClick={onError} disabled={!canError}
          className={`w-full h-16 rounded-xl font-display text-lg font-bold tracking-[0.12em] uppercase disabled:opacity-30 ${TONE_CLASS.poor} ${TONE_BORDER.poor}`}>{t("Unforced error")}</button>
        <span className="absolute top-1/2 -translate-y-1/2 right-3.5 flex"><InfoDot light text={t("Net touch, foot fault, double contact. +1 them. Pass and attacks so far stay recorded.")} /></span>
      </div>
      {player.role === 'libero' && (
        <>
          <div className="flex justify-between items-center">
            <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Libero swap')}{blocked ? ` · ${t('after the rally')}` : ''}</span>
            <InfoDot light text={t("Doesn't count as a sub.")} />
          </div>
          {players.filter(p => p.role === 'libero' && p.id !== player.id).length === 0 && <p className="text-sm text-mute">{t('No other libero in roster.')}</p>}
          <div className="grid grid-cols-2 gap-2">
            {players.map((p, i) => ({ p, i })).filter(x => x.p.role === 'libero' && x.p.id !== player.id).map(({ p, i }) => (
              <button key={p.id} onClick={() => onSub(p.id)} disabled={blocked}
                className="h-14 rounded-lg text-left px-3.5 flex flex-col justify-center disabled:opacity-30 border-[1.5px] border-primary">
                <span className="font-display text-lg font-bold uppercase leading-tight truncate">{p.name.trim() || playerLabel(p, i)}</span>
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">{p.number.trim() ? `#${p.number.trim()} · ` : ''}{t(ROLE_SHORT[p.role])}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {player.role !== 'libero' && (
        <>
          <div className="flex justify-between items-center">
            <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-mute">{t('Sub')} · {used}/{limit}{blocked ? ` · ${t('after the rally')}` : ''}</span>
            <InfoDot light text={t("Only legal subs are shown. Same role first (orange); setter and opposite also suggest each other.")} />
          </div>
          {!blocked && used >= limit && <p className="text-sm text-bad">{t("Sub limit reached.")}</p>}
          {!blocked && used < limit && sorted.length === 0 && <p className="text-sm text-mute">{t("No legal sub.")}</p>}
          <div className="grid grid-cols-2 gap-2">
            {sorted.map(({ p, i }) => (
              <button key={p.id} onClick={() => onSub(p.id)} disabled={!subsOpen}
                className={`h-14 rounded-lg text-left px-3.5 flex flex-col justify-center disabled:opacity-30 ${suggested(p.role) ? 'border-[1.5px] border-primary' : 'border border-line'}`}>
                <span className="font-display text-lg font-bold uppercase leading-tight truncate">{p.name.trim() || playerLabel(p, i)}</span>
                <span className="font-display text-[11px] font-semibold tracking-[0.1em] text-mute">{p.number.trim() ? `#${p.number.trim()} · ` : ''}{t(ROLE_SHORT[p.role])}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

