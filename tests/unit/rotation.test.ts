import { describe, expect, it } from 'vitest';
import { courtState } from '../../src/court';
import { makeGame, point, attack } from '../fixtures/game';

// IDS-41 T03: rotation on gaining service.
describe('court rotation', () => {
  it('starts in the configured lineup', () => {
    const court = courtState(makeGame(), 1);

    expect(court.positions).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(court.serving).toBe('opponent');
  });

  it('rotates one position when winning a side-out', () => {
    const court = courtState(makeGame([
      point('p1', 'own'),
    ]), 1);

    expect(court.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(court.serving).toBe('own');
  });

  it('does not rotate again on a point with own service', () => {
    const court = courtState(makeGame([
      point('p1', 'own'),
      point('p2', 'own'),
    ]), 1);

    expect(court.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(court.serving).toBe('own');
  });


  it('rotates on a scoring stat event and retains rotation on the next own point', () => {
    const first = attack('a1', 'kill', 'own');
    const next = attack('a2', 'kill', 'own');

    const sideOut = courtState(makeGame([first]), 1);

    expect(sideOut.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(sideOut.serving).toBe('own');

    const following = courtState(makeGame([first, next]), 1);

    expect(following.positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(following.serving).toBe('own');
  });
});
