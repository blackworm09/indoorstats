import type { Role, OppRole } from '../../contracts/lineup';

// Guidance only: a role is a hint, not an observed passer
// or a restriction on player selection.
export function isExpectedReceiver(
  receiving: boolean,
  role: Role | OppRole | null | undefined,
  occupied: boolean,
): boolean {
  return receiving && occupied && (role === 'outside' || role === 'OH' || role === 'libero');
}
