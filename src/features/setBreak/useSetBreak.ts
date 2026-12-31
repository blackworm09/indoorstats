import { useRef, useState } from 'react';
import { defaultLineup, emptyStartingLineup } from '../../court';
import { setOpponentReady, setOwnReady } from '../../matchPreparation';
import { defaultOppLineup } from '../../opp';
import { activePlayers, usableLineup } from '../../roster';
import { currentSetNumber } from '../../scoring';
import type { GameState, PreparedDraft, TeamSide } from '../../types';
import type { PreparationSaves } from '../../setupContracts';
import { knownOpponents } from './opponents';
import {
  isComplete,
  isSame,
  onlyAvailable,
  opponentSix,
  ownSix,
  toOpponentLineup,
  toOwnLineup,
  opponentDraft,
  ownDraft,
  withRoster,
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
  const kept = useRef(''); // the lineup saved last, so going over right after the forward button saves it once

  const ownPlayers = split(
    roster.map(({ id, number, name, role }) => ({ id, number: number.trim(), name: name.trim(), role })),
  );
  const known = knownOpponents(state);
  const theirPlayers = split([...known, ...added.filter(({ id }) => !known.some((player) => player.id === id))]);
  const theirLineup = state.oppLineups?.[set];
  // IDS-195: a position corrected in the roster reaches the open lineup. Without a roster their roles stay as entered.
  const storedOwn = ownSix(saved, roster);
  const ourSix = withRoster(onlyAvailable(own, ownPlayers.court, ownPlayers.liberos), storedOwn, ownPlayers.court);
  const enteredTheirs = onlyAvailable(theirs, theirPlayers.court, theirPlayers.liberos);
  const storedTheirs = theirLineup ? opponentSix(theirLineup) : null;
  const theirSix = state.oppRoster ? withRoster(enteredTheirs, storedTheirs, theirPlayers.court) : enteredTheirs;
  const rotation = state.oppStartRotations?.[set] ?? null;
  const ownReady = setOwnReady(state) && isSame(ourSix, storedOwn);
  const keep = () => {
    const lineup = toOwnLineup(ourSix, saved);
    const key = JSON.stringify(lineup);
    if (key === kept.current) return true;
    const done = onSaveOwn(id, lineup, scouted);
    if (done) kept.current = key;
    return done;
  };
  const theirReady = scouted
    ? !!storedTheirs && setOpponentReady(state) && isSame(theirSix, storedTheirs)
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
      onConfirm: () => keep() && !(scouted && theirReady),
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
    /** IDS-195: going over to their side keeps our complete lineup, like the forward button does. */
    keepOwn: () => {
      if (!ownReady && isComplete(ourSix)) keep();
    },
  };
}
