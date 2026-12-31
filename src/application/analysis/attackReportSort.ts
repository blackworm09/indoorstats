import { bestFirst, type AttackRow } from './analysis';
import { compareJerseys } from '../../domain/roster/roster';
import type { Player } from '../../contracts/lineup';

export type AttackSort = 'attempts' | 'number' | 'name' | 'efficiency';

type SortableRow = Pick<AttackRow, 'id' | 'name' | 'line'>;
interface AttackDisplay extends SortableRow {
  number: string;
  displayName: string;
  sortName: string;
}

// IDS-92: Presentation-only sorting; shared analysis results keep their existing order.
export function sortAttackRows<Row extends SortableRow>(
  rows: readonly Row[],
  players: readonly Player[],
  sort: AttackSort,
  locale: string,
): (Row & AttackDisplay)[] {
  const displayRows = rows.map((row) => {
    const player = players.find((p) => p.id === row.id);
    const number = player?.number?.trim() ?? '';
    return {
      ...row,
      number,
      displayName: player?.name?.trim() || (number ? '–' : row.name),
      sortName: player?.name?.trim() ?? '',
    };
  });
  const team = displayRows.filter((row) => row.id === 'team');
  const individuals = displayRows.filter((row) => row.id !== 'team');
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const byName = (a: AttackDisplay, b: AttackDisplay) =>
    Number(!a.sortName) - Number(!b.sortName) || collator.compare(a.sortName, b.sortName);
  const byNumber = (a: AttackDisplay, b: AttackDisplay) => compareJerseys(a.number, b.number);
  const byId = (a: AttackDisplay, b: AttackDisplay) => a.id.localeCompare(b.id);

  const order: Record<AttackSort, () => typeof individuals> = {
    attempts: () => individuals.sort((a, b) => b.line.att - a.line.att),
    efficiency: () => bestFirst(individuals, (row) => row.line),
    number: () => individuals.sort((a, b) => byNumber(a, b) || byName(a, b) || byId(a, b)),
    name: () => individuals.sort((a, b) => byName(a, b) || byNumber(a, b) || byId(a, b)),
  };
  return [...team, ...order[sort]()];
}
