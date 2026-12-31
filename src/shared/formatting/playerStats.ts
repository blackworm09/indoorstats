import type { Player } from '../../contracts/lineup';
import type { Skill } from '../../contracts/events';

export function playerLabel(p: Player, idx?: number): string {
  const name = p.name.trim();
  const num = p.number.trim();
  if (name && num) return `#${num} ${name}`;
  if (name) return name;
  if (num) return `#${num}`;
  const n = p.slot ?? (idx !== undefined ? idx + 1 : undefined);
  return `Player ${n ?? ''}`.trim();
}

export function formatValue(skill: Skill, value: number | null): string {
  if (value === null) return '–';
  return `${(value * 100).toFixed(0)}%`;
}
