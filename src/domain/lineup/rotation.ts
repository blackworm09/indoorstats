import type { TeamSide } from '../../contracts/lineup';

// An unknown first server cannot establish a change of service.
export function wonSideOut(team: TeamSide, serving: TeamSide | null, winner: TeamSide) {
  return winner === team && serving === (team === 'own' ? 'opponent' : 'own');
}

// Rotate clockwise: +1 moves P2 to P1 and P1 to P6.
export function rotateSlots<T>(slots: readonly T[], delta: number): T[] {
  const n = ((delta % 6) + 6) % 6;
  return slots.map((_, i) => slots[(i + n) % 6]);
}
