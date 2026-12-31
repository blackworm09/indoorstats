import { courtRow } from '../../shared/ui/courtStyles';
import { liveLayout, contentPadding } from '../../shared/ui/layoutStyles';
import { standardChoice, buttonBase, tightButton } from '../../shared/ui/buttonStyles';
import { withOccurrenceKeys } from '../../shared/ui/listKeys';
import { t } from '../../shared/i18n/i18n';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { currentSetNumber } from '../../domain/match/scoring';
import { legalSubsIn, returnFor, subsUsed } from '../../domain/lineup/substitutions';
import { playerLabel } from '../../shared/formatting/playerStats';
import { uid } from '../../infrastructure/identity/eventId';
import { CourtState, positionOf } from '../../domain/lineup/court';
import {
  oppActive,
  oppCourt,
  OppCourt,
  OppPick,
  reconcileOppPick,
  validOppSelection,
  oppReceptionStepKey,
} from '../../domain/lineup/opponentCourt';
import { OppCourtTiles } from './OpponentLiveViews';
import { DoubleSwitchButton, OpponentLightCourt } from './OpponentLightRotation';
import { lightRotationTrack } from '../../domain/lineup/opponentRotation';
import { currentSetHasPlay } from '../../domain/match/setup';
import { OppLiberoSheet, OppSubSheet } from './OpponentLiveDialogs';
import {
  AttackCode,
  MatchEvent,
  PendingRally,
  RallyStep,
  RatingCode,
  ScaleCode,
  type LiberoEvent,
} from '../../contracts/events';
import { GameState } from '../../contracts/match';
import {
  Player,
  TeamSide,
  ROLE_SHORT,
  COURT_LAYOUT,
  OppLibero,
  OpponentRosterPlayer,
  OppRole,
} from '../../contracts/lineup';
import { type RallyEditor, type RallySelection } from '../../contracts/resume';
import { LiveScoutingSidebar } from './LiveScoutingSidebar';
import { activePlayers } from '../../domain/roster/roster';
import { legalOpponentSubs, opponentCourtRole, opponentLiberoSwap } from '../../domain/roster/opponentRoster';
import { isExpectedReceiver } from '../../domain/rally/receptionGuidance';
import { attackLayout } from '../../domain/rally/attackOrder';
import { CourtBar, courtTileClass, CourtTileText } from './LiveCourtParts';
import { UnforcedErrorSheet } from './UnforcedErrorSheet';
import { LiveTeamSheet } from './LiveTeamSheet';
import { usedLiberos, usedOpponentLiberos } from '../../domain/match/lineupFix';
import { SubCount } from './SubCount';
import {
  freshRally as createRally,
  isEligible,
  transitionRally,
  type RallyAction,
  type RallyMessage,
} from '../../domain/rally/rallyEngine';
import { InfoDot } from '../../shared/ui/InfoDot';
import {
  ATTACK_SCALE,
  OPP_ATTACK_SCALE,
  PASS_SCALE,
  THEIR_PASS_SCALE,
  TONE_BORDER,
  TONE_CLASS,
} from '../../shared/ui/ratingScales';
import type { ScaleItem } from '../../shared/ui/ratingScales';

interface RallyViewProps {
  gameState: GameState;
  initialSelection?: RallySelection;
  onSelection?: (selection: RallySelection) => void;
  onDismissRestoredEditor?: (editor: RallyEditor, selection: RallySelection) => boolean;
  setPending: (p: PendingRally | null) => void;
  commitRally: (events: MatchEvent[], snapshot?: PendingRally) => void;
  onSub: (inId: string, outId: string) => void;
  onBack: () => void; // last action
  canBack: boolean;
  onRotate: (delta: number) => void;
  court: CourtState;
  onOpenLineup: () => void;
  onFirstServe: (team: TeamSide) => void;
  onOppEvent: (e: MatchEvent) => void; // their sub / rotation fix / libero change
  onOpponentRotation: (rotation: number | null) => void; // IDS-161: light input without a lineup
  onDoubleSwitch: () => void;
  onOpenOppLineup: () => void;
  teamView?: TeamSide | null; // IDS-87: opened from the score in the header
  onTeamView?: (team: TeamSide | null) => void;
  onTeamRoster?: (team: TeamSide) => void;
  onFixLineup: (a: string, b: string) => void;
  onFixOpponentLineup: (a: number | string, b: number | string) => void;
  onLibero: (next: Pick<LiberoEvent, 'liberoId' | 'libero2Id' | 'replaces'>) => void;
}

const CODE_TEXT: Record<string, string> = {
  err: 'error',
  blk: 'blocked',
  play: 'in play',
  rec: 'recycle',
  kill: 'kill',
  '-': '−',
};
const codeText = (c: RatingCode) => (CODE_TEXT[c] ? t(CODE_TEXT[c]) : c);

export function rallyMessage(message: RallyMessage, nameOf: (id: string) => string): string {
  switch (message.kind) {
    case 'serve': {
      const who = nameOf(message.playerId);
      if (message.code === '#') return `${who} ace \u00B7 +1 us`;
      if (message.code === '=') return `${who} serve error \u00B7 +1 them`;
      return t('{who} serve {c}', { who, c: codeText(message.code) });
    }
    case 'theirPass':
      return t('Their pass {c}', { c: codeText(message.code) });
    case 'pass': {
      const who = nameOf(message.playerId);
      return message.code === '='
        ? `${who} aced \u00B7 +1 them`
        : t('{who} pass {c}', { who, c: codeText(message.code) });
    }
    case 'attack': {
      const who = nameOf(message.playerId);
      if (message.code === 'kill') {
        const assist = message.setterId ? ` \u00B7 assist ${nameOf(message.setterId)}` : '';
        return `${who} kill${assist} \u00B7 +1 us`;
      }
      const c = codeText(message.code);
      if (message.code === 'err' || message.code === 'blk') return `${who} ${c} \u00B7 +1 them`;
      return t('{who} attack {c}', { who, c });
    }
    case 'oppAttack': {
      const who = message.number ? ` #${message.number}` : '';
      if (message.code === 'err') return `Their attack error${who} \u00B7 +1 us`;
      if (message.code === 'blk') return 'Our block \u00B7 +1 us';
      if (message.code === 'kill') return `Their kill${who} \u00B7 +1 them`;
      return message.code === 'rec' ? t('Their recycle') : `${t('We dig')}${who}`;
    }
    case 'ourFreeball':
      return t('Our freeball');
    case 'theirFreeball':
      return t('Their freeball');
    case 'theirFault':
      return 'Their fault \u00B7 +1 us';
    case 'theirServiceError':
      return 'Their service error \u00B7 +1 us';
    case 'ourFault':
      return 'Our fault \u00B7 +1 them';
    case 'unforcedError':
      return `${nameOf(message.playerId)} unforced error \u00B7 +1 them`;
  }
}

/** IDS-125 RV-B01: resolve own-player breadcrumbs by action identity, not jersey text.
 * Keep the stored strings for opponent/team actions and ambiguous legacy history. */
export function renderRallyTrail(rally: PendingRally, players: readonly Player[]): string[] {
  const trail = rally.trail ?? [];
  if (
    rally.history.length !== trail.length ||
    rally.history.some(
      (h, i) =>
        h?.trailCount !== i ||
        !Number.isSafeInteger(h.actionCount) ||
        h.actionCount < 0 ||
        h.actionCount > rally.actions.length ||
        (i > 0 && h.actionCount < rally.history[i - 1].actionCount),
    ) ||
    (trail.length > 0 && rally.history[0].actionCount !== 0)
  )
    return trail;
  return trail.map((original, i) => {
    const h = rally.history[i];
    const start = h.actionCount;
    const end = rally.history[i + 1]?.actionCount ?? rally.actions.length;
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end <= start ||
      end > rally.actions.length
    )
      return original;
    const skill =
      h.step === 'our_serve' ? 'serve' : h.step === 'opp_serve' ? 'pass' : h.step === 'our_attack' ? 'attack' : null;
    if (!skill) return original;
    const actions = rally.actions.slice(start, end);
    if (actions.some((a) => a.set !== rally.set || a.rallyId !== rally.id)) return original;
    const action = actions[actions.length - 1];
    if (
      action.kind !== 'stat' ||
      action.skill !== skill ||
      action.point !== null ||
      action.oppPass !== undefined ||
      !action.code
    )
      return original;
    if (
      skill === 'attack'
        ? !['play', 'rec'].includes(action.code)
        : !(skill === 'serve' ? ['/', '-', '!', '+'] : ['/', '-', '!', '+', '#']).includes(action.code)
    )
      return original;
    const setter = actions[0];
    if (
      actions.length !== 1 &&
      !(
        skill === 'attack' &&
        actions.length === 2 &&
        setter.kind === 'stat' &&
        setter.skill === 'set' &&
        setter.code === action.code
      )
    )
      return original;
    const index = players.findIndex((p) => p.id === action.playerId);
    if (index < 0 || players.filter((p) => p.id === action.playerId).length !== 1) return original;
    const key = skill === 'serve' ? '{who} serve {c}' : skill === 'pass' ? '{who} pass {c}' : '{who} attack {c}';
    return t(key, { who: playerLabel(players[index], index), c: codeText(action.code) });
  });
}

const STEP_TITLE: Record<RallyStep, string> = {
  our_serve: 'Their pass',
  opp_serve: 'Our pass',
  our_attack: 'Our attack',
  opp_attack: 'Their attack',
};

export function opponentErrorLabel(
  target: number | 'libero',
  oc: Pick<OppCourt, 'liberoNum' | 'nums' | 'liberoPos' | 'posSlot' | 'roles'>,
  opponentRoster?: readonly { number: string; name: string }[],
) {
  const num = target === 'libero' ? oc.liberoNum : oc.nums[target];
  const pos = target === 'libero' ? oc.liberoPos : oc.posSlot.indexOf(target) + 1;
  const name = opponentRoster?.find((p) => p.number === num)?.name.trim();
  return {
    num,
    title: `#${num || '?'}${name ? ` ${name}` : ''}`,
    subtitle: `${target === 'libero' ? 'L' : t(oc.roles[target])}${pos ? ` · P${pos}` : ''}`,
  };
}
export function previewPosition(
  team: TeamSide,
  pos: number,
  players: readonly Player[],
  display: readonly (string | null | undefined)[],
  oc: Pick<OppCourt, 'posSlot' | 'liberoPos' | 'liberoNum' | 'nums' | 'roles'>,
) {
  if (team === 'own') {
    const p = players.find((player) => player.id === display[pos - 1]);
    return {
      label: p?.number || p?.name || '\u2013',
      role: p && t(ROLE_SHORT[p.role]),
      libero: p?.role === 'libero',
      isNumber: !!p?.number,
    };
  }
  if (oc.liberoPos === pos) return { label: oc.liberoNum || 'L', role: 'L', libero: true, isNumber: true };
  const slot = oc.posSlot[pos - 1];
  return { label: oc.nums[slot] || '\u2013', role: oc.roles[slot] && t(oc.roles[slot]), libero: false, isNumber: true };
}

function courtRowKey(row: readonly number[]) {
  return row.includes(3) ? 'front' : 'back';
}
function suggestLibero(events: readonly MatchEvent[], set: number, kind: 'libero' | 'oppLibero') {
  return !events.some((e) => e.set === set && e.kind === kind);
}
function teamRosterAction(team: TeamSide, hasOpponentRoster: boolean, open?: (team: TeamSide) => void) {
  return open && (team === 'own' || hasOpponentRoster) ? () => open(team) : undefined;
}

export default function RallyView({
  gameState,
  setPending,
  commitRally,
  onSub,
  onBack,
  canBack,
  onRotate,
  court,
  onOpenLineup,
  onFirstServe,
  onOppEvent,
  onOpponentRotation,
  onDoubleSwitch,
  onOpenOppLineup,
  initialSelection,
  onSelection,
  onDismissRestoredEditor,
  teamView,
  onTeamView,
  onTeamRoster,
  onLibero,
  onFixLineup,
  onFixOpponentLineup,
}: RallyViewProps) {
  const setNum = currentSetNumber(gameState);
  const stored = gameState.pending && gameState.pending.set === setNum ? gameState.pending : null;
  // Preserve the fresh ID draw even though standby uses a stable rally ID.
  const rally: PendingRally | null =
    stored ??
    (court.serving ? { ...newRally(court.serving, setNum), id: `r-${setNum}-${gameState.events.length}` } : null);

  // Selection belongs to one step: a new step starts clean in the same render (no leftover highlight)
  const [pick, setPick] = useState<{ key: string; id: string | null }>(initialSelection?.own ?? { key: '', id: null });
  const editor = initialSelection?.editor;
  const [errorFor, setErrorFor] = useState<{
    team: TeamSide;
    title: string;
    subtitle: string;
    action: RallyAction;
  } | null>(null);
  const [oppPick, setOppPick] = useState<OppPick | null>(initialSelection?.opponent ?? null);
  // Only for a draft paused in an older version. Subs are entered in the team sheet.
  const [oppSubFor, setOppSubFor] = useState<number | null>(editor?.kind === 'opponent-sub' ? editor.slot : null);
  const closeOpponentSub = () => {
    setOppSubFor(null);
    setRestoredOpponentEditor(false);
  };
  const [restoredOpponentEditor, setRestoredOpponentEditor] = useState(true);
  const opponentRoster = gameState.oppRoster?.length ? gameState.oppRoster : undefined;
  // Only for opponents scouted by number, without a roster. Otherwise the team sheet sets their liberos.
  const [oppLibOpen, setOppLibOpen] = useState(editor?.kind === 'opponent-libero');
  const closeOpponentLibero = () => {
    setOppLibOpen(false);
    setRestoredOpponentEditor(false);
  };
  const oppOn = oppActive(gameState, setNum);
  const oc: OppCourt = oppCourt(gameState, setNum);

  const light = lightRotationTrack(gameState, setNum).current;
  const [rotationPreview, setRotationPreview] = useState<TeamSide | null>(null);

  const serverSuggestion = rally?.step === 'our_serve' ? court.display[0] : null;
  // Timeouts and opponent rotation notes do not start a new rally or clear a selection before its first action.
  const actionsBeforeRally = gameState.events.filter(
    (event) => event.kind !== 'timeout' && event.kind !== 'oppLight',
  ).length;
  const selectionRally = stored?.id ?? `standby-${setNum}-${actionsBeforeRally}`;
  const stepKey = rally ? `${selectionRally}-${rally.step}-${rally.actions.length}-${rally.history.length}` : 'none';
  const selected = pick.key === stepKey ? pick.id : (serverSuggestion ?? null);
  const setSelected = (id: string | null) => setPick({ key: stepKey, id });
  const receiving = oppOn && rally?.step === 'our_serve';
  const oppSelectionKey = receiving ? oppReceptionStepKey(gameState, setNum) : stepKey;
  const attacking = oppOn && rally?.step === 'opp_attack';
  const currentOppPick = receiving || attacking ? reconcileOppPick(oc, oppPick, oppSelectionKey, receiving) : null;

  // Update this component's state before committing the render.
  // An invalid opponent selection must not survive in hidden state.
  if (currentOppPick !== oppPick) setOppPick(currentOppPick);

  const oppSel =
    currentOppPick && currentOppPick.key === oppSelectionKey
      ? validOppSelection(oc, currentOppPick.slot, receiving, currentOppPick.num)
      : null;

  useLayoutEffect(() => {
    onSelection?.({ own: pick, opponent: currentOppPick });
  }, [pick, currentOppPick, onSelection]);
  const dismissRestored = (candidate?: RallyEditor) =>
    !candidate || onDismissRestoredEditor?.(candidate, { own: pick, opponent: currentOppPick }) !== false;

  const releaseLegacyEditorOnMount = useEffectEvent(() => {
    if (editor && ['quick', 'opponent-change'].includes(editor.kind)) dismissRestored(editor);
  });
  useEffect(() => releaseLegacyEditorOnMount(), []);

  const roleOf = (id: string) => gameState.players.find((p) => p.id === id)?.role;
  const nameOf = (id: string) => {
    const i = gameState.players.findIndex((p) => p.id === id);
    return i >= 0 ? playerLabel(gameState.players[i], i) : '';
  };

  const applyRallyAction = (action: RallyAction) => {
    const result = transitionRally(
      rally,
      action,
      {
        gameState,
        set: setNum,
        court,
        selected,
        opponent: oppOn ? { court: oc, selected: oppSel } : null,
      },
      { eventId: () => uid('e'), now: Date.now },
    );
    if (!result) return;

    if (result.kind === 'pending') {
      const message = rallyMessage(result.message, nameOf);
      const { pending } = result;
      setPending({ ...pending, trail: [...(pending.trail ?? []), message] });
    } else {
      commitRally(result.events, result.snapshot);
    }
  };

  const rateServe = (code: ScaleCode) => applyRallyAction({ kind: 'serve', code });
  const rateTheirPass = (code: ScaleCode) => applyRallyAction({ kind: 'theirPass', code });
  const ratePass = (code: ScaleCode) => applyRallyAction({ kind: 'pass', code });
  const rateAttack = (code: AttackCode) => applyRallyAction({ kind: 'attack', code });
  const rateOpp = (code: AttackCode) => applyRallyAction({ kind: 'oppAttack', code });
  const freeball = () => applyRallyAction({ kind: 'freeball' });
  const theirFault = () => applyRallyAction({ kind: 'theirFault' });
  const theirServiceError = () => applyRallyAction({ kind: 'theirServiceError' });
  const ourFault = () => applyRallyAction({ kind: 'ourFault' });
  const holdOwn = (player: Player) => {
    const pos = positionOf(court, player.id);
    setErrorFor({
      team: 'own',
      title: nameOf(player.id),
      subtitle: `${t(ROLE_SHORT[player.role])}${pos ? ` · P${pos}` : ''}`,
      action: { kind: 'unforcedError', playerId: player.id },
    });
  };
  const holdOpponent = (target: number | 'libero') => {
    const { num, title, subtitle } = opponentErrorLabel(target, oc, opponentRoster);
    setErrorFor({ team: 'opponent', title, subtitle, action: { kind: 'theirUnforcedError', num } });
  };

  // Opponent changes, shared by the sheets on the court and the team sheet
  const sideEvent = () => opponentEventBase(setNum);
  const changeOpponentLibero = (libero: OppLibero) => onOppEvent({ ...sideEvent(), kind: 'oppLibero', libero });
  const changeOpponentNumber = (slot: number, num: string, role: OppRole, fix: boolean) =>
    onOppEvent({ ...sideEvent(), kind: 'oppSub', slot, num, role, ...(fix ? { fix: true } : {}) });
  const changeOpponent = (player: OpponentRosterPlayer, target: number | 'libero'): boolean => {
    if (target === 'libero') {
      const libero = opponentLiberoSwap(oc, player);
      if (!libero) return false;
      changeOpponentLibero(libero);
      return true;
    }
    const role = opponentCourtRole(player);
    if (!role) return false;
    changeOpponentNumber(target, player.number, role, false);
    return true;
  };

  const used = subsUsed(gameState.events, setNum);
  // Subs only between rallies
  const rallyRunning = !!(stored && (stored.history.length > 0 || stored.actions.length > 0));
  const legalFor = (outId: string) => legalSubsIn(gameState, setNum, outId, court.positions);
  const returning = (id: string) => returnFor(gameState, setNum, id);
  const legalOpp = (slot: number) => legalOpponentSubs(gameState, setNum, oc, slot);
  const roster = activePlayers(gameState);

  const crumbs = rally
    ? [rally.servingTeam === 'own' ? t('We serve') : t('They serve'), ...renderRallyTrail(rally, gameState.players)]
    : [];

  // Their pass (we serve) and their attack: their court. Our server is the player in P1 (preselected)
  const showOpp = oppOn && (rally?.step === 'opp_attack' || rally?.step === 'our_serve');
  const pickAttacker = rally?.step === 'opp_attack' || rally?.step === 'our_serve'; // attacker, or their passer (optional)
  // Accent follows the court on screen: orange = ours, purple = theirs
  // IDS-161: without scouting the same two steps show their setter and opposite, once the rotation is known
  const lightRotation = !oppOn && (rally?.step === 'opp_attack' || rally?.step === 'our_serve') ? light.rotation : null;
  // Their double switch, at any time once the set is running: whoever notices it late can still enter it.
  // With scouting on, their substitutions already say it.
  const doubleSwitch =
    !oppOn && light.rotation !== null && currentSetHasPlay(gameState) ? (
      <DoubleSwitchButton on={light.double} onToggle={onDoubleSwitch} />
    ) : null;
  const own = rally ? rally.step !== 'opp_attack' && !showOpp && lightRotation === null : true;
  // IDS-132: our attack shows our players in attack order by role; every other step keeps the rotation order
  const ownAttack = rally?.step === 'our_attack';
  const ownLayout = ownAttack
    ? attackLayout(
        court.display.map((id) => {
          const role = id ? roleOf(id) : undefined;
          return role ? ROLE_SHORT[role] : null;
        }),
      )
    : COURT_LAYOUT;
  const displayedTeam: TeamSide = showOpp || lightRotation !== null ? 'opponent' : 'own';
  const rotateOpponent = (delta: 1 | -1) => {
    if (oppOn) onOppEvent({ kind: 'oppRotate', id: uid('e'), set: setNum, delta, timestamp: Date.now() });
    else if (light.rotation !== null) onOpponentRotation(((light.rotation - 1 - delta + 6) % 6) + 1);
  };
  const rotateTeam = (team: TeamSide, delta: 1 | -1) => {
    if (team === 'own') onRotate(delta);
    else rotateOpponent(delta);
    setRotationPreview(team === displayedTeam ? null : team);
  };
  const needsPick =
    !!rally && (rally.step === 'our_serve' || rally.step === 'opp_serve' || rally.step === 'our_attack');

  const subOpen = typeof oppSubFor === 'number' && !opponentRoster;
  const overlayOpen = [errorFor && rally, oppLibOpen, subOpen].some(Boolean);
  const courtInert = !!teamView || overlayOpen;
  return (
    <div className={liveLayout}>
      {/* LEFT: point history, alerts and stats */}
      <LiveScoutingSidebar
        inert={courtInert}
        gameState={gameState}
        setNum={setNum}
        rotation={court.rotation}
        display={court.display}
        opp={oppOn ? oc : null}
      />

      {/* RIGHT: court, step, rating buttons */}
      <section
        role="presentation"
        data-live-court
        inert={courtInert}
        onClick={(event) => {
          if (!(event.target as Element).closest('[data-rotation-controls]')) setRotationPreview(null);
        }}
        className={`${contentPadding} order-1 lg:order-2 shrink-0 lg:shrink flex min-w-0 flex-col lg:min-h-0 lg:overflow-y-auto gap-3 border-t-3 ${own ? 'border-t-primary' : 'border-t-secondary'}`}
      >
        <div data-rotation-controls className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 sm:gap-4">
          <CourtBar
            team="own"
            rotation={court.rotation ? `R${court.rotation}` : t('Lineup')}
            onLineup={onOpenLineup}
            canRotate={court.hasLineup}
            onRotate={(delta) => rotateTeam('own', delta)}
          />
          <CourtBar
            team="opponent"
            rotation={`R${(oppOn ? oc.rotation : light.rotation) ?? '?'}`}
            onLineup={oppOn ? onOpenOppLineup : () => onTeamView?.('opponent')}
            canRotate={oppOn || light.rotation !== null}
            light={!oppOn}
            onRotate={(delta) => rotateTeam('opponent', delta)}
          />
        </div>
        {rotationPreview ? (
          <div
            role="button"
            tabIndex={0}
            aria-label={t('Close rotation preview')}
            data-rotation-preview={rotationPreview}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                e.preventDefault();
                setRotationPreview(null);
              }
            }}
            className={`min-h-[360px] flex-1 flex flex-col gap-3 p-3 rounded-xl border-2 border-dashed cursor-pointer ${rotationPreview === 'own' ? 'border-primary text-primary' : 'border-secondary text-secondary'}`}
          >
            <div className="font-display font-bold text-sm uppercase tracking-wide">
              {t(rotationPreview === 'own' ? 'Us' : 'Them')} · {t('Rotation preview')}
            </div>
            {rotationPreview === 'opponent' && !oppOn && light.rotation !== null ? (
              <OpponentLightCourt
                current={{ ...light, rotation: light.rotation }}
                attacking={false}
                onRotate={rotateOpponent}
                doubleSwitch={null}
                hideControls
              />
            ) : (
              <div className="space-y-2.5">
                {COURT_LAYOUT.map((row, r) => (
                  <div key={courtRowKey(row)} className={courtRow(r)}>
                    {row.map((pos) => {
                      const { label, role, libero, isNumber } = previewPosition(
                        rotationPreview,
                        pos,
                        gameState.players,
                        court.display,
                        oc,
                      );
                      return (
                        <div
                          key={pos}
                          className={courtTileClass({
                            team: rotationPreview,
                            selected: false,
                            libero,
                            expected: false,
                            receiving: false,
                            dimmed: false,
                          })}
                        >
                          <CourtTileText
                            team={rotationPreview}
                            pos={pos}
                            main={label}
                            isNumber={isNumber}
                            playerRole={role || null}
                            selected={false}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
            <div className="flex-1 flex items-center justify-center text-mute text-sm">{t('Tap to close preview')}</div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-end gap-2">
              {doubleSwitch}
              <SubCount used={used} limit={gameState.subLimit} />
            </div>
            {showOpp ? (
              <>
                <OppCourtTiles
                  receiving={rally?.step === 'our_serve'}
                  state={gameState}
                  setNum={setNum}
                  c={oc}
                  selected={pickAttacker ? oppSel : null}
                  onSelect={(slot) =>
                    pickAttacker &&
                    setOppPick(
                      oppSel === slot
                        ? null
                        : {
                            key: oppSelectionKey,
                            slot,
                            receiving,
                            num: slot === 'libero' ? oc.liberoNum : oc.nums[slot],
                          },
                    )
                  }
                  onLong={holdOpponent}
                />
                <p className="text-caption text-mute font-display tracking-label-wide uppercase -mt-1">
                  {rally?.step === 'our_serve'
                    ? t('Tap the passer · hold for an unforced error')
                    : t('Tap the attacker · hold for an unforced error')}
                </p>
              </>
            ) : lightRotation !== null ? (
              <OpponentLightCourt
                attacking={rally?.step === 'opp_attack'}
                current={{ ...light, rotation: lightRotation }}
                onRotate={rotateOpponent}
                doubleSwitch={null}
                hideControls
              />
            ) : (
              <>
                <div className="space-y-2.5">
                  {ownLayout.map((row, r) => (
                    <div key={courtRowKey(row)} className={courtRow(r)}>
                      {row.map((pos) => {
                        const id = court.display[pos - 1];
                        const i = gameState.players.findIndex((p) => p.id === id);
                        const p = i >= 0 ? gameState.players[i] : null;
                        const ok = !!(p && rally && isEligible(rally.step, p, court));
                        return (
                          <CourtSlot
                            key={pos}
                            pos={ownAttack ? null : pos}
                            player={p}
                            label={p ? p.name.trim() || playerLabel(p, i) : '–'}
                            selected={!!p && selected === p.id}
                            dimmed={needsPick && !ok}
                            receiving={rally?.step === 'opp_serve'}
                            onTap={() => {
                              if (!p) return;
                              if (ok) setSelected(p.id);
                            }}
                            onLong={() => p && rally && holdOwn(p)}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
                <p className="text-caption text-mute font-display tracking-label-wide uppercase -mt-1">
                  {t('Hold a player for an unforced error')}
                </p>
              </>
            )}

            {!rally ? (
              <div className="flex-1 flex items-center justify-center">
                {court.hasLineup ? (
                  <div className="grid grid-cols-2 gap-3 w-full">
                    <button
                      onClick={() => onFirstServe('own')}
                      className="h-28 rounded-xl bg-primary text-background font-display font-bold tracking-display uppercase text-2xl"
                    >
                      {t('We serve')}
                    </button>
                    <button
                      onClick={() => onFirstServe('opponent')}
                      className="h-28 rounded-xl bg-secondary text-background font-display font-bold tracking-display uppercase text-2xl"
                    >
                      {t('They serve')}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={onOpenLineup}
                    className="h-20 px-10 rounded-xl bg-primary text-background font-display font-bold tracking-display uppercase text-xl"
                  >
                    {t('Set lineup for set {n}', { n: setNum })}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 mt-1">
                  <h2
                    className={`flex-1 font-display text-2xl xl:text-3xl font-bold tracking-label uppercase leading-none ${own && rally.step !== 'our_serve' ? 'text-primary' : 'text-secondary'}`}
                  >
                    {t(STEP_TITLE[rally.step])}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 -mt-1 font-display text-detail font-semibold tracking-widest uppercase text-mute">
                  {/* Back = last action. Right after a point it reopens that rally at its final rating */}
                  <button
                    onClick={onBack}
                    disabled={!canBack}
                    data-back
                    className={`${standardChoice} mr-1 border-ink text-ink disabled:border-line disabled:text-mute`}
                  >
                    ← {t('Back')}
                  </button>
                  {withOccurrenceKeys(crumbs, (crumb) => crumb).map(({ key, item: c }, i) => (
                    <span key={key}>
                      {i > 0 && <span className="mr-2 opacity-50">/</span>}
                      {c}
                    </span>
                  ))}
                </div>
                <div className="lg:flex-1 flex flex-col justify-center py-2 lg:py-0">
                  {/* No exit animation: old buttons must never stay tappable after a step change */}
                  <motion.div
                    key={stepKey}
                    initial={{ opacity: 0.4 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.1 }}
                  >
                    {rally.step === 'our_serve' && (
                      <Scale items={THEIR_PASS_SCALE} cols={3} disabled={!selected} onPick={rateTheirPass} />
                    )}
                    {rally.step === 'opp_serve' && (
                      <Scale items={PASS_SCALE} cols={3} disabled={!selected} onPick={ratePass} />
                    )}
                    {rally.step === 'our_attack' && (
                      <Scale items={ATTACK_SCALE} cols={5} disabled={!selected} onPick={rateAttack} />
                    )}
                    {rally.step === 'opp_attack' && (
                      <Scale items={OPP_ATTACK_SCALE} cols={5} disabled={false} onPick={rateOpp} />
                    )}
                    {needsPick && !selected && (
                      <p className="mt-3 text-center font-display text-xs font-semibold tracking-display uppercase text-mute">
                        {t('Tap the player on the court')}
                      </p>
                    )}
                  </motion.div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={theirFault}
                    className={`${tightButton} tracking-label px-1 leading-tight wrap-anywhere`}
                  >
                    {t('Their fault')}
                  </button>
                  <button
                    onClick={ourFault}
                    className={`${tightButton} tracking-label px-1 leading-tight wrap-anywhere`}
                  >
                    {t('Our fault')}
                  </button>
                  {rally.step === 'our_attack' || rally.step === 'opp_attack' ? (
                    <div className="relative">
                      <button
                        onClick={freeball}
                        data-freeball
                        className={`${buttonBase} w-full min-h-control border-emphasis tracking-widest text-sm wrap-anywhere ${rally.step === 'our_attack' ? 'border-primary text-primary' : 'border-secondary text-secondary'}`}
                      >
                        {t('Freeball')}
                      </button>
                      <span className="absolute top-1 right-1 flex leading-none">
                        <InfoDot
                          light
                          text={
                            rally.step === 'our_attack'
                              ? t(
                                  'We send a freeball over. Neutral, no player stats. Their attack next. If it drops: Their fault.',
                                )
                              : t('They send a freeball over. Neutral. Our attack next. If it drops: Our fault.')
                          }
                        />
                      </span>
                    </div>
                  ) : rally.step === 'our_serve' ? (
                    <button
                      onClick={() => rateServe('=')}
                      disabled={!selected}
                      data-code="="
                      data-serve-error
                      className={`${buttonBase} min-h-control border-emphasis border-[#C81E4E] text-[#FDA4AF] tracking-label text-sm px-1 leading-tight wrap-anywhere`}
                    >
                      {t('Service error')}
                    </button>
                  ) : rally.step === 'opp_serve' && rally.actions.length === 0 ? (
                    <button
                      onClick={theirServiceError}
                      data-their-serve-error
                      className={`${buttonBase} min-h-control border-emphasis border-secondary text-secondary tracking-label text-sm px-1 leading-tight wrap-anywhere`}
                    >
                      {t('Service error')}
                    </button>
                  ) : (
                    <div />
                  )}
                </div>
              </>
            )}
          </>
        )}
      </section>
      {teamView && onTeamView && (
        <div className="contents" inert={overlayOpen}>
          <LiveTeamSheet
            key={teamView}
            team={teamView}
            onClose={() => onTeamView(null)}
            onRoster={teamRosterAction(teamView, !!opponentRoster, onTeamRoster)}
            court={court}
            players={gameState.players}
            roster={roster}
            used={used}
            limit={gameState.subLimit}
            rallyRunning={rallyRunning}
            legalFor={legalFor}
            onSub={onSub}
            onLibero={onLibero}
            returnFor={returning}
            legalOpp={legalOpp}
            usedLiberos={usedLiberos(gameState, setNum)}
            onFix={onFixLineup}
            suggestLibero={suggestLibero(gameState.events, setNum, 'libero')}
            suggestOppLibero={suggestLibero(gameState.events, setNum, 'oppLibero')}
            oppOn={oppOn}
            oc={oc}
            oppRoster={opponentRoster}
            onOppPick={changeOpponent}
            onOppNumber={changeOpponentNumber}
            onOppLibero={changeOpponentLibero}
            onOppLiberoNumber={() => setOppLibOpen(true)}
            oppUsedLiberos={usedOpponentLiberos(gameState, setNum)}
            onOppFix={onFixOpponentLineup}
            light={{ rotation: light.rotation, onRotation: onOpponentRotation, doubleSwitch }}
          />
        </div>
      )}
      {subOpen && (
        <OppSubSheet
          c={oc}
          slot={oppSubFor}
          onClose={() => {
            if (dismissRestored(restoredOpponentEditor && editor?.kind === 'opponent-sub' ? editor : undefined))
              closeOpponentSub();
          }}
          initial={restoredOpponentEditor && editor?.kind === 'opponent-sub' ? editor : undefined}
          onDone={(num, role, fix) => {
            changeOpponentNumber(oppSubFor, num, role, fix);
            closeOpponentSub();
          }}
        />
      )}
      {oppLibOpen && (
        <OppLiberoSheet
          c={oc}
          roster={opponentRoster}
          onClose={() => {
            if (dismissRestored(restoredOpponentEditor && editor?.kind === 'opponent-libero' ? editor : undefined))
              closeOpponentLibero();
          }}
          initial={restoredOpponentEditor && editor?.kind === 'opponent-libero' ? editor : undefined}
          onDone={(l) => {
            changeOpponentLibero(l);
            closeOpponentLibero();
          }}
        />
      )}
      <AnimatePresence>
        {errorFor && rally && (
          <UnforcedErrorSheet
            key="error"
            team={errorFor.team}
            title={errorFor.title}
            subtitle={errorFor.subtitle}
            onError={() => {
              applyRallyAction(errorFor.action);
              setErrorFor(null);
            }}
            onClose={() => setErrorFor(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export function newRally(servingTeam: TeamSide, set: number): PendingRally {
  return createRally(servingTeam, set, uid('r'));
}

// ---------- Pieces ----------

function Scale<C extends RatingCode>({
  items,
  cols,
  disabled,
  onPick,
}: {
  items: ScaleItem<C>[];
  cols: 3 | 5;
  disabled: boolean;
  onPick: (c: C) => void;
}) {
  // Keep the five positions stable for both teams. Block and recycle need the widest labels.
  // Size the grid cells so the touch minimum cannot move the Info target onto the rating center.
  return (
    <div
      className={`grid gap-2 max-[440px]:gap-x-1 ${cols === 3 ? 'grid-cols-3' : 'grid-cols-5 max-[440px]:-mx-2 max-[440px]:grid-cols-rating'}`}
    >
      {items.map((it) => {
        const light = it.tone === 'poor' || it.tone === 'neu' || it.tone === 'top';
        return (
          <div
            key={it.code}
            className={`relative min-w-0 ${cols === 3 ? 'min-h-20 lg:min-h-court-tile-lg xl:min-h-28' : 'min-h-24 lg:min-h-28 xl:min-h-32'}`}
          >
            <button
              onClick={() => onPick(it.code)}
              disabled={disabled}
              data-code={it.dataCode ?? it.code}
              className={`w-full h-full rounded-xl flex flex-col items-center justify-center gap-1.5 transition-transform active:scale-95 disabled:opacity-30 ${TONE_CLASS[it.tone]} ${TONE_BORDER[it.tone]}`}
            >
              <span className={`font-display font-bold leading-[0.9] ${cols === 3 ? 'text-5xl' : 'text-[44px]'}`}>
                {it.sym}
              </span>
              <span
                className={`font-display font-bold uppercase text-center leading-tight max-w-full wrap-anywhere max-[440px]:tracking-normal min-[440px]:px-1 ${cols === 3 ? 'text-sm min-[440px]:text-[15px] min-[440px]:tracking-display' : 'text-xs max-[360px]:text-caption max-[360px]:tracking-tight! lg:text-detail min-[440px]:tracking-[0.02em]'}`}
              >
                {t(it.label)}
              </span>
            </button>
            <span className="absolute top-1 right-1 flex leading-none">
              <InfoDot text={t(it.info)} light={light} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

function CourtSlot({
  pos,
  player,
  label,
  selected,
  dimmed,
  receiving,
  onTap,
  onLong,
}: {
  pos: number | null;
  player: Player | null;
  label: string;
  selected: boolean;
  dimmed: boolean;
  receiving: boolean;
  onTap: () => void;
  onLong: () => void;
}) {
  const timer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fireLong = () => {
    if (longFired.current) return;
    longFired.current = true;
    window.clearTimeout(timer.current);
    onLong();
  };
  // Touch browsers cancel the pointer during a hold (pointercancel/pointerleave), so only movement or lifting the finger stops it
  const start = (e: React.PointerEvent) => {
    longFired.current = false;
    origin.current = { x: e.clientX, y: e.clientY };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(fireLong, 450);
  };
  const move = (e: React.PointerEvent) => {
    const o = origin.current;
    if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) {
      window.clearTimeout(timer.current);
      origin.current = null;
    }
  };
  const end = () => {
    window.clearTimeout(timer.current);
    origin.current = null;
  };
  const libero = player?.role === 'libero';
  const expected = isExpectedReceiver(receiving, player?.role, !!player);
  return (
    <button
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onContextMenu={(e) => {
        e.preventDefault();
        if (origin.current || timer.current) fireLong();
      }}
      onClick={() => {
        if (!longFired.current) onTap();
        longFired.current = false;
      }}
      style={{ WebkitTouchCallout: 'none', touchAction: 'manipulation' }}
      data-slot={label}
      data-expected-receiver={expected ? '1' : '0'}
      data-dim={dimmed ? '1' : '0'}
      className={courtTileClass({ team: 'own', selected, libero, expected, receiving, dimmed })}
    >
      {/* Our court shows jersey numbers only; the name is a fallback when no number is set */}
      <CourtTileText
        team="own"
        pos={pos}
        main={player ? player.number.trim() || label : label}
        isNumber={!!player?.number.trim()}
        playerRole={player ? t(ROLE_SHORT[player.role]) : null}
        selected={selected}
      />
      {expected && <span className="sr-only">{t('Expected receiver')}</span>}
    </button>
  );
}

function opponentEventBase(set: number) {
  return { id: uid('e'), set, timestamp: Date.now() };
}
