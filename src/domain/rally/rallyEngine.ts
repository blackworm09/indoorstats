import { positionOf, type CourtState } from '../lineup/court';
import { catAt, oppPassAttribution, type OppCourt, type OppSelection } from '../lineup/opponentCourt';
import { setterFor } from '../lineup/setterLineup';
import type {
  AttackCode,
  MatchEvent,
  OppAttackEvent,
  PendingRally,
  PointReason,
  RallyStep,
  RatingCode,
  ScaleCode,
  Skill,
  StatEvent,
} from '../../contracts/events';
import type { GameState } from '../../contracts/match';
import type { Player, TeamSide } from '../../contracts/lineup';
import { gradeFor, THEIR_PASS_TO_SERVE } from '../ratings/ratings';

type Fault = 'theirFault' | 'theirServiceError' | 'ourFault';

export type RallyAction =
  | { kind: 'serve' | 'theirPass' | 'pass'; code: ScaleCode }
  | { kind: 'attack' | 'oppAttack'; code: AttackCode }
  | { kind: 'freeball' | Fault }
  | { kind: 'unforcedError'; playerId: string }
  | { kind: 'theirUnforcedError'; num: string };

export type RallyMessage =
  | { kind: 'serve' | 'pass'; code: ScaleCode; playerId: string }
  | { kind: 'theirPass'; code: ScaleCode }
  | { kind: 'attack'; code: AttackCode; playerId: string; setterId: string | null }
  | { kind: 'oppAttack'; code: AttackCode; number: string }
  | { kind: 'ourFreeball' | 'theirFreeball' | Fault }
  | { kind: 'unforcedError'; playerId: string };

export interface RallyContext {
  gameState: GameState;
  set: number;
  court: CourtState;
  selected: string | null;
  opponent: { court: OppCourt; selected: OppSelection } | null;
}

// Each event requests its ID before reading its separate timestamp.
interface RallyValues {
  eventId: () => string;
  now: () => number;
}

type RallyTransition =
  | { kind: 'pending'; pending: PendingRally; message: RallyMessage }
  | { kind: 'commit'; events: MatchEvent[]; snapshot: PendingRally; message: RallyMessage };

export function freshRally(servingTeam: TeamSide, set: number, id: string): PendingRally {
  return {
    id,
    set,
    servingTeam,
    step: servingTeam === 'own' ? 'our_serve' : 'opp_serve',
    actions: [],
    trail: [],
    history: [],
  };
}

export function isEligible(step: RallyStep, player: Player, court: CourtState): boolean {
  if (step === 'our_serve') return player.role !== 'libero';
  if (step === 'opp_serve') return true;
  return (
    step === 'our_attack' &&
    player.role !== 'libero' &&
    !(player.role === 'setter' && [5, 6, 1].includes(court.display.indexOf(player.id) + 1))
  );
}

// A kill awards the attacking side the point. A block or error awards it to the other side.
// Keep event attribution separate: our attack is a stat, theirs ends in a point event.
function attackWinner(code: AttackCode, attacking: TeamSide): TeamSide | null {
  if (code === 'kill') return attacking;
  if (code === 'err' || code === 'blk') return attacking === 'own' ? 'opponent' : 'own';
  return null;
}

// R3a preserves the live event stream and the original snapshot used by Back.
export function transitionRally(
  rally: PendingRally | null,
  action: RallyAction,
  context: RallyContext,
  values: RallyValues,
): RallyTransition | null {
  if (!rally) return null;
  const { gameState, court, selected, opponent, set } = context;

  const advance = (step: RallyStep, actions: PendingRally['actions'], message: RallyMessage): RallyTransition => ({
    kind: 'pending',
    pending: {
      ...rally,
      step,
      actions,
      lastAt: values.now(),
      history: [
        ...rally.history,
        { step: rally.step, actionCount: rally.actions.length, trailCount: rally.trail?.length ?? 0 },
      ],
    },
    message,
  });

  const stat = (playerId: string, skill: Skill, code: RatingCode, point: TeamSide | null): StatEvent => ({
    kind: 'stat',
    id: values.eventId(),
    rallyId: rally.id,
    set,
    playerId,
    skill,
    code,
    grade: gradeFor(skill, code),
    point,
    timestamp: values.now(),
    pos: positionOf(court, playerId) ?? undefined,
    rot: court.rotation ?? undefined,
    ...(code === 'rec' ? { recycle: true } : {}),
  });

  const commit = (extra: MatchEvent[], message: RallyMessage): RallyTransition => ({
    kind: 'commit',
    events: [...rally.actions, ...extra],
    snapshot: rally,
    message,
  });

  const endWithPoint = (
    team: TeamSide,
    reason: PointReason,
    extra: PendingRally['actions'],
    message: RallyMessage,
    playerId?: string,
    oppNum?: string,
  ): RallyTransition =>
    commit(
      [
        ...extra,
        {
          kind: 'point',
          id: values.eventId(),
          rallyId: rally.id,
          set,
          team,
          reason,
          timestamp: values.now(),
          ...(playerId ? { playerId } : {}),
          ...(oppNum && oppNum !== '?' ? { oppNum } : {}),
        },
      ],
      message,
    );

  switch (action.kind) {
    case 'serve': {
      if (!selected) return null;
      const { code } = action;
      const message = { kind: 'serve', code, playerId: selected } as const;
      const point = code === '#' ? 'own' : code === '=' ? 'opponent' : null;
      const event = stat(selected, 'serve', code, point);
      if (point) return commit([event], message);
      return advance(code === '/' ? 'our_attack' : 'opp_attack', [...rally.actions, event], message);
    }
    case 'theirPass': {
      if (!selected) return null;
      const pass = action.code;
      const code = THEIR_PASS_TO_SERVE[pass];
      const attribution = opponent ? oppPassAttribution(opponent.court, opponent.selected) : {};
      const event = { ...stat(selected, 'serve', code, code === '#' ? 'own' : null), oppPass: pass, ...attribution };
      if (code === '#') return commit([event], { kind: 'serve', code, playerId: selected });
      return advance(code === '/' ? 'our_attack' : 'opp_attack', [...rally.actions, event], {
        kind: 'theirPass',
        code: pass,
      });
    }
    case 'pass': {
      if (!selected) return null;
      const { code } = action;
      const message = { kind: 'pass', code, playerId: selected } as const;
      const event = stat(selected, 'pass', code, null);
      if (code === '=') return endWithPoint('opponent', 'opp_ace', [event], message);
      return advance(code === '/' ? 'opp_attack' : 'our_attack', [...rally.actions, event], message);
    }
    case 'attack': {
      if (!selected) return null;
      const { code } = action;
      // The setter gets an attempt on a teammate's attack and an assist on a kill.
      const setterId = setterFor(gameState, selected);
      const setterEvents = setterId ? [stat(setterId, 'set', code, null)] : [];
      const point = attackWinner(code, 'own');
      const events = [...setterEvents, { ...stat(selected, 'attack', code, point), ...laterBall(rally) }];
      const message = { kind: 'attack', code, playerId: selected, setterId } as const;
      if (point) return commit(events, message);
      return advance(code === 'rec' ? 'our_attack' : 'opp_attack', [...rally.actions, ...events], message);
    }
    case 'oppAttack': {
      const { code } = action;
      const event = opponent && oppAttackEv(rally, code, set, opponent, values);
      const events = event ? [event] : [];
      const message = { kind: 'oppAttack', code, number: event?.num ?? '' } as const;
      const winner = attackWinner(code, 'opponent');
      if (winner) {
        const reason = code === 'kill' ? 'opp_attack_point' : code === 'blk' ? 'opp_blocked' : 'opp_attack_error';
        return endWithPoint(winner, reason, events, message);
      }
      return advance(code === 'rec' ? 'opp_attack' : 'our_attack', [...rally.actions, ...events], message);
    }
    case 'freeball':
      // A neutral team ball adds no player stats.
      if (rally.step === 'our_attack') return advance('opp_attack', rally.actions, { kind: 'ourFreeball' });
      if (rally.step === 'opp_attack') return advance('our_attack', rally.actions, { kind: 'theirFreeball' });
      return null;
    case 'theirFault':
      return endWithPoint('own', 'other', [], { kind: action.kind });
    case 'theirUnforcedError':
      // Counts exactly like "Their fault" and adds who it was.
      return endWithPoint('own', 'other', [], { kind: 'theirFault' }, undefined, action.num);
    case 'theirServiceError':
      return endWithPoint('own', 'opp_serve_error', [], { kind: action.kind });
    case 'ourFault':
      return endWithPoint('opponent', 'other', [], { kind: action.kind });
    case 'unforcedError':
      return endWithPoint('opponent', 'own_error', [], action, action.playerId);
  }
}

/** Why: a freeball and an unscouted opponent attack leave no event, so without this mark
 * pass, freeball over, their attack, our kill would look like a first-ball side-out. Refs: IDS-213 */
function laterBall({ servingTeam, history }: PendingRally): Pick<StatEvent, 'afterReception'> {
  const last = history.at(-1);
  return servingTeam === 'opponent' && last && last.step !== 'opp_serve' ? { afterReception: false } : {};
}

function oppAttackEv(
  rally: PendingRally,
  code: AttackCode,
  set: number,
  opponent: NonNullable<RallyContext['opponent']>,
  values: RallyValues,
): OppAttackEvent {
  const { court, selected } = opponent;
  const last = rally.history[rally.history.length - 1];
  const afterReception = rally.servingTeam === 'own' && last?.step === 'our_serve';
  const serve = afterReception
    ? rally.actions.find(
        (event): event is StatEvent => event.kind === 'stat' && event.skill === 'serve' && !!event.oppPass,
      )
    : undefined;
  const slot = typeof selected === 'number' ? selected : null;
  return {
    kind: 'oppAttack',
    id: values.eventId(),
    rallyId: rally.id,
    set,
    slot,
    num: slot === null ? '' : court.nums[slot],
    cat: slot === null ? null : catAt(court.roles[slot], court.posSlot.indexOf(slot)),
    rot: court.rotation,
    code,
    pass: serve?.oppPass ?? null,
    timestamp: values.now(),
  };
}
