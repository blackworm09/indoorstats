import { compareJerseys } from '../../domain/roster/roster';
import { nextEmpty, pickLibero, place, toggleReplaced, type Candidate, type Six } from './six';

/** What is open beside the court. null = the statistics. */
export type Panel = { kind: 'slot'; slot: number } | { kind: 'libero'; phase: 'rec' | 'def' } | null;
type Step = { six: Six; panel: Panel };

const slotPanel = (slot: number | null): Panel => (slot === null ? null : { kind: 'slot', slot });
export const firstPanel = (six: Six): Panel => slotPanel(nextEmpty(six, 5));

/** Tapping the court opens the player choice, a second tap closes it. With a libero open it says whom she replaces. */
export function tapCourt({ six, panel }: Step, slot: number): Step {
  if (panel?.kind === 'libero' && six.libero.mode !== 'none')
    return { six: six.ids[slot] ? toggleReplaced(six, slot) : six, panel };
  return { six, panel: panel?.kind === 'slot' && panel.slot === slot ? null : slotPanel(slot) };
}

/** After a choice the next empty position opens. With six players it closes. */
export function choose({ six, panel }: Step, player: Pick<Candidate, 'id' | 'role'>): Step {
  if (!panel) return { six, panel };
  if (panel.kind === 'libero') return { six: pickLibero(six, panel.phase, player.id), panel };
  const next = place(six, panel.slot, player);
  return { six: next, panel: slotPanel(nextEmpty(next, panel.slot)) };
}

/** The player behind a typed number, added first if we did not know her. 07 and 7 are the same jersey.
 * A libero cannot start on court and the other way round. */
export function byNumber(
  players: readonly Candidate[],
  number: string,
  role: Candidate['role'],
  add: (player: Candidate) => boolean,
): Candidate | null {
  const known = players.find((player) => compareJerseys(player.number, number) === 0);
  if (known) return (known.role === 'libero') === (role === 'libero') ? known : null;
  const player = { id: number, number, name: '', role };
  return add(player) ? player : null;
}
