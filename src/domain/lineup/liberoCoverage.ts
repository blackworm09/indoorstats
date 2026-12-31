// P1 serves without replacement. Numeric opponent slot 0 is a valid identity.
export function liberoPosition<T extends string | number>(
  court: readonly (T | null)[],
  replaces: readonly T[],
  teamServes: boolean,
): number | null {
  for (const index of [0, 5, 4]) {
    if (index === 0 && teamServes) continue;
    const player = court[index];
    if (player != null && player !== '' && replaces.includes(player)) return index + 1;
  }
  return null;
}

// Compare the actual players across rallies, not their positions or opponent slots.
export function needsLiberoRest(before: string | null | undefined, after: string | null | undefined) {
  return !!before && !!after && before !== after;
}
