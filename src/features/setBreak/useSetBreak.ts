import { useState } from 'react';
import { defaultLineup, emptyStartingLineup } from '../../domain/lineup/court';
import { setOpponentReady, setOwnReady } from '../../domain/match/setup';
import { defaultOppLineup } from '../../domain/lineup/opponentCourt';
import { activePlayers, usableLineup } from '../../domain/roster/roster';
import { currentSetNumber } from '../../domain/match/scoring';
import type { GameState } from '../../contracts/match';
import type { PreparedDraft } from '../../contracts/resume';
import type { TeamSide } from '../../contracts/lineup';
import type { PreparationSaves } from '../../contracts/setupContracts';
import { knownOpponents } from '../../domain/roster/knownOpponents';
import {
  isSame,
  onlyAvailable,
  opponentSix,
  ownSix,
  toOpponentLineup,
  toOwnLineup,
  opponentDraft,
  ownDraft,
  type Candidate,
  type Six,
} from './six';

const split = (players: readonly Candidate[]) => ({
  court: players.filter(({ role }) => role !== 'libero'),
  liberos: players.filter(({ role }) => role === 'libero'),
});

// A first set starts empty, unless the team has a saved lineup.
const startingLineup = (state: GameState, set: number) =>
  set === 1 && !state.templateLineup ? emptyStartingLineup() : defaultLineup(state, set);

/** Both lineups of the coming set. They stay here while someone looks at the statistics. */
export function useSetBreak(
  state: GameState,
  initial: PreparedDraft | undefined,
  { onSaveOwn, onSaveOpponent, onSaveOpponentStart }: PreparationSaves,
) {
  const set = currentSetNumber(state);
  const id = state.matchId!;
  const roster = activePlayers(state);
  const saved = usableLineup(state.lineups[set] ?? startingLineup(state, set), roster);
  const scouted = !!state.oppScout;
  const [own, setOwn] = useState<Six>(() => ownSix(initial?.own?.lineup ?? saved, roster));
  const [theirs, setTheirs] = useState<Six>(() =>
    opponentSix(initial?.opponent?.lineup ?? defaultOppLineup(state, set)),
  );
  const [added, setAdded] = useState<Candidate[]>([]); // only for matches without an opponent roster

  const ownPlayers = split(
    roster.map(({ id, number, name, role }) => ({ id, number: number.trim(), name: name.trim(), role })),
  );
  const known = knownOpponents(state);
  const theirPlayers = split([...known, ...added.filter(({ id }) => !known.some((player) => player.id === id))]);
  const ourSix = onlyAvailable(own, ownPlayers.court, ownPlayers.liberos);
  const theirSix = onlyAvailable(theirs, theirPlayers.court, theirPlayers.liberos);
  const theirLineup = state.oppLineups?.[set];
  const rotation = state.oppStartRotations?.[set] ?? null;
  const ownReady = setOwnReady(state) && isSame(ourSix, ownSix(saved, roster));
  const theirReady = scouted
    ? !!theirLineup && setOpponentReady(state) && isSame(theirSix, opponentSix(theirLineup))
    : rotation !== null; // may stay unknown

  return {
    set,
    scouted,
    // Straight to the team that is still missing, unless one was asked for.
    startSide: (initial?.side === 'opponent' || (initial?.side !== 'own' && setOwnReady(state))
      ? 'opponent'
      : 'own') as TeamSide,
    ownLineup: toOwnLineup(ourSix, saved),
    /** What is entered but not confirmed yet, for a pause. */
    draft: (side: TeamSide): PreparedDraft => ({
      side,
      ...(ownReady ? {} : { own: ownDraft(ourSix, saved) }),
      ...(scouted && !theirReady ? { opponent: opponentDraft(theirSix) } : {}),
    }),
    rotation,
    pickRotation: (next: number | null) => void onSaveOpponentStart?.(id, next),
    ready: ownReady && (theirReady || !scouted),
    own: {
      ...ownPlayers,
      six: ourSix,
      onChange: setOwn,
      confirmed: ownReady,
      /** True when their lineup comes next. */
      onConfirm: () => onSaveOwn(id, toOwnLineup(ourSix, saved), scouted) && !(scouted && theirReady),
    },
    opponent: {
      ...theirPlayers,
      six: theirSix,
      onChange: setTheirs,
      confirmed: theirReady,
      onConfirm: () => {
        onSaveOpponent(id, toOpponentLineup(theirSix));
        return false;
      },
    },
    remember: (player: Candidate) => setAdded((players) => [...players, player]),
  };
}
