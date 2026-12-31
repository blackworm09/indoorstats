import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { OppLineupSheet } from '../../src/features/lineup/OppViews';
import { emptyOppLineup } from '../../src/domain/lineup/opponentCourt';
import type { OpponentRosterPlayer } from '../../src/contracts/lineup';

const roster: OpponentRosterPlayer[] = [{ id: 'synthetic-17', number: '17', name: '', role: 'setter' }];

for (const known of [true, false]) {
  it(`IDS-146: hides empty opponent roles, known roster=${known}`, () => {
    const initial = emptyOppLineup();
    const render = () =>
      renderToStaticMarkup(
        createElement(OppLineupSheet, {
          setNum: 1,
          initial,
          roster: known ? roster : undefined,
          onSave: () => {},
          onClose: () => {},
        }),
      );

    const empty = render();
    expect(empty).not.toContain('data-opp-starting-role');
    expect(empty.match(/data-opp-pos="/g)).toHaveLength(6);

    initial.nums[0] = '17';
    initial.roles[0] = 'S';

    const partial = render();
    expect(partial.match(/data-opp-starting-role/g)).toHaveLength(1);
    expect(partial.match(/data-opp-pos="/g)).toHaveLength(6);
  });
}
