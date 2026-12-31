import { describe, expect, it } from 'vitest';
import { impactReport } from '../../src/application/analysis/analysis';
import { attack, attackSample, makeGame, point } from '../fixtures/game';

describe('impact report statistics', () => {
  it('keeps set score and player net points scoped to the selected set', () => {
    const state = makeGame([
      ...attackSample(),
      { ...point('own-fault', 'opponent'), reason: 'own_error', playerId: 'B' },
      attack('second-set', 'kill', 'own', 2),
    ]);
    const report = impactReport(state, 1);
    expect(report).toMatchObject({ result: 'open', own: 5, opponent: 3 });
    expect(report.figures.map(([, value]) => value)).toEqual(['+2', '–', '30%', '0', '0']);
    expect(report.players).toMatchObject([{ id: 'A', net: 3 }]);
    expect(impactReport(state, 2)).toMatchObject({ result: 'open', own: 1, opponent: 0 });
  });
});
