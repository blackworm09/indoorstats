import { bestFirst, type AttackRow } from './analysis';
import { compareJerseys } from './roster';
import { ROLES, type Player, type Role } from './types';

export type AttackSort = 'number' | 'name' | 'efficiency';

interface AttackDisplayRow extends AttackRow {
  number: string;
  role?: Role;
  displayName: string;
  sortName: string;
}

// IDS-92: Presentation-only sorting; shared analysis results keep their existing order.
export function sortAttackRows(
  rows: readonly AttackRow[],
  players: readonly Player[],
  sort: AttackSort,
  groupByRole: boolean,
  locale: string,
): AttackDisplayRow[] {
  const displayRows = rows.map((row) => {
    const player = players.find((p) => p.id === row.id);
    const number = player?.number?.trim() ?? '';
    return {
      ...row,
      number,
      role: player && ROLES.includes(player.role) ? player.role : undefined,
      displayName: player?.name?.trim() || (number ? '–' : row.name),
      sortName: player?.name?.trim() ?? '',
    };
  });
  const team = displayRows.filter((row) => row.id === 'team');
  const individuals = displayRows.filter((row) => row.id !== 'team');
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const byName = (a: AttackDisplayRow, b: AttackDisplayRow) =>
    Number(!a.sortName) - Number(!b.sortName) || collator.compare(a.sortName, b.sortName);
  const byNumber = (a: AttackDisplayRow, b: AttackDisplayRow) => compareJerseys(a.number, b.number);
  const byId = (a: AttackDisplayRow, b: AttackDisplayRow) => a.id.localeCompare(b.id);

  const sorted =
    sort === 'efficiency'
      ? bestFirst(individuals, (row) => row.line)
      : individuals.sort(
          sort === 'number'
            ? (a, b) => byNumber(a, b) || byName(a, b) || byId(a, b)
            : (a, b) => byName(a, b) || byNumber(a, b) || byId(a, b),
        );

  if (groupByRole) {
    const roleRank = (row: AttackDisplayRow) => (row.role ? ROLES.indexOf(row.role) : ROLES.length);
    sorted.sort((a, b) => roleRank(a) - roleRank(b));
  }
  return [...team, ...sorted];
}
