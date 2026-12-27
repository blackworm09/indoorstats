import { useState } from 'react';
import { defaultLineup } from '../../court';
import { setOpponentReady, setOwnReady } from '../../matchPreparation';
import { defaultOppLineup } from '../../opp';
import { activePlayers, usableLineup } from '../../roster';
import { currentSetNumber } from '../../scoring';
import type { GameState, PreparedDraft, TeamSide } from '../../types';
import type { PreparationSaves } from '../../setupContracts';
import { knownOpponents } from './opponents';
import {
  isSame,
  onlyAvailable,
  opponentSix,
  ownSix,
  toOpponentLineup,
  toOwnLineup,
  type Candidate,
  type Six,
} from './six';

const split = (players: readonly Candidate[]) => ({
  court: players.filter(({ role }) => role !== 'libero'),
  liberos: players.filter(({ role }) => role === 'libero'),
});

/** Both lineups of the coming set. They stay here while someone looks at the statistics. */
export function useSetBreak(
  state: GameState,
  initial: PreparedDraft | undefined,
  { onSaveOwn, onSaveOpponent, onSaveOpponentStart }: PreparationSaves,
) {
  const set = currentSetNumber(state);
  const id = state.matchId!;
  const roster = activePlayers(state);
  const saved = usableLineup(state.lineups[set] ?? defaultLineup(state, set), roster);
  const scouted = !!state.oppScout;
  const [own, setOwn] = useState<Six>(() => ownSix(initial?.own?.lineup ?? saved, roster));
  const [theirs, setTheirs] = useState<Six>(() =>
    opponentSix(initial?.opponent?.lineup ?? defaultOppLineup(state, set)),
  );
  const [added, setAdded] = useState<Candidate[]>([]); // only for matches without an opponent roster
  const [side, setSide] = useState<TeamSide>(
    initial?.side === 'opponent' || (!initial && setOwnReady(state)) ? 'opponent' : 'own',
  );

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
    : rotation !== null;

  return {
    set,
    scouted,
    side,
    setSide,
    rotation,
    pickRotation: (next: number | null) => void onSaveOpponentStart?.(id, next),
    ready: ownReady && theirReady,
    own: {
      ...ownPlayers,
      six: ourSix,
      onChange: setOwn,
      confirmed: ownReady,
      onConfirm: () => {
        if (onSaveOwn(id, toOwnLineup(ourSix, saved), scouted) && !theirReady) setSide('opponent');
      },
    },
    opponent: {
      ...theirPlayers,
      six: theirSix,
      onChange: setTheirs,
      confirmed: theirReady,
      onConfirm: () => {
        if (onSaveOpponent(id, toOpponentLineup(theirSix)) && !ownReady) setSide('own');
      },
    },
    remember: (player: Candidate) => setAdded((players) => [...players, player]),
  };
}
