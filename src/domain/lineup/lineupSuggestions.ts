import { OPP_DEFAULT_ROLES, type OppRole } from '../../contracts/lineup';

// IDS-146 A3.2: suggestions are the union of roles in the matching cyclic 5:1 arrangements.
export function suggestStartingRoles(assigned: readonly (OppRole | undefined)[], target: number): OppRole[] {
  const size = OPP_DEFAULT_ROLES.length;
  if (assigned.length !== size || !Number.isInteger(target) || target < 0 || target >= size) return [];
  const anchors = assigned.map((role, slot) => (slot === target ? undefined : role));
  if (!anchors.some(Boolean)) return ['S'];

  const suggestions = new Set<OppRole>();
  for (let offset = 0; offset < size; offset++) {
    if (anchors.every((role, slot) => role === undefined || role === OPP_DEFAULT_ROLES[(slot + offset) % size])) {
      suggestions.add(OPP_DEFAULT_ROLES[(target + offset) % size]);
    }
  }
  return [...suggestions];
}
