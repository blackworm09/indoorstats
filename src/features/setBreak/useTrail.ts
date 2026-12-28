import { useState } from 'react';

/** Where someone is and the way she came, so Back always leads one screen back. */
export function useTrail<Place>(start: Place, same: (a: Place, b: Place) => boolean) {
  const [trail, setTrail] = useState<readonly Place[]>([start]);
  return {
    previous: trail.at(-2),
    at: trail[trail.length - 1],
    go: (next: Place) => setTrail((places) => (same(places[places.length - 1], next) ? places : [...places, next])),
    /** False on the first screen: there the caller knows what comes before. */
    back: () => {
      if (trail.length < 2) return false;
      setTrail(trail.slice(0, -1));
      return true;
    },
  };
}
