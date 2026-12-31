import { describe, expect, it } from 'vitest';
import { pointHistoryCauses, recentSetHistory } from '../../src/domain/analysis/recentSetHistory';
import type { MatchEvent, StatEvent } from '../../src/contracts/events';
import { attack, point } from '../fixtures/game';

const serveAce: StatEvent = {
  ...attack('own-ace', 'kill', 'own'),
  skill: 'serve',
  code: '#',
};

describe('recentSetHistory (IDS-98)', () => {
  it('ignores score-only corrections without consuming the last rally slot', () => {
    const events: MatchEvent[] = [
      serveAce,
      { ...point('manual', 'opponent'), manual: true },
      { kind: 'scoreCorrection', id: 'subtract', team: 'opponent', set: 1, timestamp: 1100 },
    ];
    expect(recentSetHistory(events, 1, 1)).toEqual([{ kind: 'point', id: 'own-ace', team: 'own', cause: 'ace' }]);
  });

  it('keeps ten points and their surrounding timeouts in saved order for the active set', () => {
    const points = Array.from({ length: 12 }, (_, i) => point(`p${i}`, i % 2 === 0 ? 'own' : 'opponent', 2));
    const events: MatchEvent[] = [
      { kind: 'timeout', id: 'previous-set', set: 1, team: 'own', timestamp: 1000 },
      { kind: 'timeout', id: 'older-timeout', set: 2, team: 'opponent', timestamp: 1000 },
      ...points.slice(0, 2),
      { kind: 'timeout', id: 'cutoff-timeout', set: 2, team: 'own', timestamp: 1000 },
      ...points.slice(2, 6),
      { kind: 'timeout', id: 'interleaved-timeout', set: 2, team: 'opponent', timestamp: 1000 },
      ...points.slice(6),
      attack('non-scoring-attack', 'play', null, 2),
      { kind: 'timeout', id: 'latest-timeout', set: 2, team: 'own', timestamp: 2000 },
    ];

    expect(recentSetHistory(events, 2).map(({ id }) => id)).toEqual([
      'cutoff-timeout',
      'p2',
      'p3',
      'p4',
      'p5',
      'interleaved-timeout',
      'p6',
      'p7',
      'p8',
      'p9',
      'p10',
      'p11',
      'latest-timeout',
    ]);
    expect(recentSetHistory(events, 3)).toEqual([]);
  });

  it('shows both teams’ timeouts even before the first point and follows their removal', () => {
    const events: MatchEvent[] = [
      { kind: 'timeout', id: 'own-timeout', set: 1, team: 'own', timestamp: 1000 },
      { kind: 'timeout', id: 'opponent-timeout', set: 1, team: 'opponent', timestamp: 2000 },
    ];
    const expected = [
      { kind: 'timeout', id: 'own-timeout', team: 'own' },
      { kind: 'timeout', id: 'opponent-timeout', team: 'opponent' },
    ];

    expect(recentSetHistory(events, 1)).toEqual(expected);
    expect(recentSetHistory(events.slice(0, 1), 1)).toEqual(expected.slice(0, 1));
  });

  it('maps the event winner, localized labels and direct errors', () => {
    const serveError: StatEvent = { ...serveAce, id: 'own-serve-error', code: '=', grade: 'minus', point: 'opponent' };
    const events: MatchEvent[] = [
      serveAce,
      { ...point('opponent-ace', 'opponent'), reason: 'opp_ace' },
      attack('own-attack', 'kill', 'own'),
      { ...point('opponent-attack', 'opponent'), reason: 'opp_attack_point' },
      { ...point('own-block', 'own'), reason: 'opp_blocked' },
      attack('opponent-block', 'blk', 'opponent'),
      { ...point('opponent-serve-error', 'own'), reason: 'opp_serve_error' },
      serveError,
      { ...point('opponent-attack-error', 'own'), reason: 'opp_attack_error' },
      attack('own-attack-error', 'err', 'opponent'),
      { ...point('their-fault', 'own'), reason: 'other' },
      { ...point('our-fault', 'opponent'), reason: 'other' },
      { ...point('own-unforced-error', 'opponent'), reason: 'own_error' },
    ];
    const markers = (batch: MatchEvent[]) =>
      recentSetHistory(batch, 1)
        .filter((entry) => entry.kind === 'point')
        .map(({ team, cause }) => {
          const marker = cause && pointHistoryCauses[cause];
          return [team, marker?.de, marker?.en, marker?.directError];
        });

    expect(markers(events.slice(0, 7))).toEqual([
      ['own', 'Ass', 'Ace', false],
      ['opponent', 'Ass', 'Ace', false],
      ['own', 'Ang', 'Kill', false],
      ['opponent', 'Ang', 'Kill', false],
      ['own', 'Blk', 'Blk', false],
      ['opponent', 'Blk', 'Blk', false],
      ['own', 'Fehl.', 'Err', true],
    ]);
    expect(markers(events.slice(7))).toEqual([
      ['opponent', 'Fehl.', 'Err', true],
      ['own', 'Fehl.', 'Err', true],
      ['opponent', 'Fehl.', 'Err', true],
      ['own', 'Fehl.', 'Err', true],
      ['opponent', 'Fehl.', 'Err', true],
      ['opponent', 'Fehl.', 'Err', true],
    ]);
  });

  it('leaves legacy point and stat events without causes unlabelled', () => {
    const events = [point('legacy-point', 'opponent'), { ...serveAce, id: 'legacy-stat', code: undefined }];

    expect(recentSetHistory(events, 1)).toEqual([
      { kind: 'point', id: 'legacy-point', team: 'opponent', cause: undefined },
      { kind: 'point', id: 'legacy-stat', team: 'own', cause: undefined },
    ]);
  });

  it('projects the saved events after Undo or Back and restores them on Redo', () => {
    const afterRemoval = [point('first', 'own')];
    const committed = [...afterRemoval, attack('setup', 'play'), { ...serveAce, id: 'last' }];

    expect(recentSetHistory(committed, 1).map(({ id }) => id)).toEqual(['first', 'last']);
    expect(recentSetHistory(afterRemoval, 1).map(({ id }) => id)).toEqual(['first']);
    expect(recentSetHistory(committed, 1).at(-1)).toEqual({ kind: 'point', id: 'last', team: 'own', cause: 'ace' });
  });
});
