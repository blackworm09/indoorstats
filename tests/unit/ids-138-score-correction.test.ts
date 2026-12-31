import { describe, expect, it } from 'vitest';
import { courtState, pointLog } from '../../src/domain/lineup/court';
import { historyLog } from '../../src/application/analysis/analysis';
import { correctScore, redoCandidate, undo } from '../../src/domain/match/matchEngine';
import { emptyOppLineup, oppCourt } from '../../src/domain/lineup/opponentCourt';
import { lightRotationTrack } from '../../src/domain/lineup/opponentRotation';
import { pointDistribution } from '../../src/domain/analysis/pointDistribution';
import { quickPoints } from '../../src/domain/analysis/quickAnalysis';
import { scoreForSet } from '../../src/domain/match/scoring';
import { makeGame, attack, point } from '../fixtures/game';

const source = (id: string) => ({ id, timestamp: 2000 });

describe('IDS-138 manual score corrections', () => {
  it('adds only the score without a player action, service change or rotation statistic', () => {
    const before = makeGame();
    before.pending = {
      id: 'open',
      set: 1,
      servingTeam: 'opponent',
      step: 'our_attack',
      actions: [attack('unfinished', 'play')],
      history: [],
    };
    const next = correctScore(before, 'own', 1, source('added'));
    expect(next.pending).toBeNull();
    expect(next.events).toEqual([{ kind: 'point', manual: true, set: 1, team: 'own', ...source('added') }]);
    expect(scoreForSet(next.events, 1)).toEqual({ own: 1, opponent: 0 });
    expect(courtState(next, 1).positions).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(courtState(next, 1).serving).toBe('opponent');
    expect(pointLog(next)).toEqual([]);
    expect(quickPoints(next, 1).rotations).toEqual([]);
    expect(historyLog(next, 1).at(-1)).toMatchObject({ kind: 'correction', text: 'Manually added point' });
    expect(pointDistribution(next, 1)).toMatchObject({ totals: { own: 0, opponent: 0 }, scoreMatches: true });

    const followed = { ...next, events: [...next.events, point('observed', 'own')] };
    expect(pointLog(followed)).toEqual([{ set: 1, rotation: 1, serving: 'opponent', winner: 'own' }]);
    expect(courtState(followed, 1).positions).toEqual(['B', 'C', 'D', 'E', 'F', 'A']);
    expect(quickPoints(followed, 1).phaseTotals.so).toEqual({ won: 1, total: 1 });
  });

  it('keeps opponent rotation and service unchanged for both directions', () => {
    const before = { ...makeGame([point('own', 'own')]), oppStartRotations: { 1: 3 } };
    const added = correctScore(before, 'opponent', 1, source('manual-opp'));
    expect(lightRotationTrack(added, 1).current.rotation).toBe(3);
    expect(courtState(added, 1).serving).toBe('own');
    const again = correctScore(added, 'opponent', 1, source('same-server'));
    expect(lightRotationTrack(again, 1).current.rotation).toBe(3);
    const removed = correctScore(again, 'opponent', -1, source('subtract'));
    expect(scoreForSet(removed.events, 1)).toEqual({ own: 1, opponent: 1 });
    expect(lightRotationTrack(removed, 1).current.rotation).toBe(3);
    expect(courtState(removed, 1).serving).toBe('own');
    expect(pointLog(removed)).toHaveLength(1);
    expect(historyLog(removed, 1).at(-1)).toMatchObject({ kind: 'correction', own: 1, opponent: 1 });
    expect(pointDistribution(removed, 1).scoreMatches).toBe(true);
    expect(undo(removed)).toEqual(again);
    expect(redoCandidate([removed])).toEqual(removed);
  });

  it('preserves the full opponent court and records no statistic', () => {
    const before = {
      ...makeGame([point('own', 'own')]),
      oppScout: true,
      oppLineups: { 1: { ...emptyOppLineup(), nums: ['11', '12', '13', '14', '15', '16'] } },
    };
    const added = correctScore(before, 'opponent', 1, source('full-side-out'));
    expect(oppCourt(added, 1).posSlot).toEqual([0, 1, 2, 3, 4, 5]);
    expect(oppCourt(added, 1).rotation).toBe(1);
    expect(pointLog(added)).toHaveLength(1);
    const corrected = correctScore(added, 'opponent', -1, source('full-minus'));
    expect(oppCourt(corrected, 1).posSlot).toEqual([0, 1, 2, 3, 4, 5]);
    expect(scoreForSet(corrected.events, 1)).toEqual({ own: 1, opponent: 0 });
    expect(quickPoints(corrected, 1).phaseTotals.so.total).toBe(1);
    const observed = { ...corrected, events: [...corrected.events, point('observed-side-out', 'opponent')] };
    expect(oppCourt(observed, 1).posSlot).toEqual([1, 2, 3, 4, 5, 0]);
    expect(oppCourt(observed, 1).serving).toBe('opponent');
  });

  it('rejects a negative score and detects the set boundary from corrected points', () => {
    const empty = makeGame();
    expect(correctScore(empty, 'own', -1, source('zero'))).toBe(empty);
    const base = { ...makeGame(Array.from({ length: 24 }, (_, i) => point('p' + i, 'own'))), lastRally: null };
    const won = correctScore(base, 'own', 1, source('set-point'));
    expect(scoreForSet(won.events, 1)).toEqual({ own: 25, opponent: 0 });
    expect(correctScore(won, 'own', 1, source('late'))).toBe(won);
    expect(undo(won)).toEqual(base);
  });
});
