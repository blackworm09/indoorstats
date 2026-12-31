import { COURT_LAYOUT } from '../../contracts/lineup';

type Columns = Partial<Record<string, number>>; // short role -> column (0 left, 1 middle, 2 right)

// IDS-132: presentation only. A schematic attack order by role, not an observed position;
// rotation, player identity, events and statistics keep using the real court position.
const FRONT_COLUMN: Columns = { OH: 0, MB: 1, OPP: 2, S: 2 };
// Without a libero on court (e.g. the middle serves), the back-row middle takes the libero's place.
const BACK_COLUMN: Columns = { L: 0, MB: 0, OH: 1, OPP: 2, S: 2 };

function orderRow(row: number[], roles: readonly (string | null)[], columns: Columns): number[] {
  const ordered: number[] = [];
  for (const pos of row) {
    const role = roles[pos - 1];
    const column = role ? columns[role] : undefined;
    // Unusual row (missing role, or two players for one place): keep the rotation order.
    if (column === undefined || ordered[column] !== undefined) return row;
    ordered[column] = pos;
  }
  return ordered;
}

// roles = who is on court at P1..P6, libero applied. Returns rows of court positions like COURT_LAYOUT.
export function attackLayout(roles: readonly (string | null)[]): number[][] {
  const [front, back] = COURT_LAYOUT;
  return [orderRow(front, roles, FRONT_COLUMN), orderRow(back, roles, BACK_COLUMN)];
}
