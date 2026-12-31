import type { Grade, RatingCode, ScaleCode, Skill } from '../../contracts/events';

// Stored as a serve stat: THEIR_PASS_TO_SERVE maps their pass to our serve code; oppPass keeps the exact pass.
export const THEIR_PASS_TO_SERVE: Record<string, ScaleCode> = {
  '=': '#',
  '/': '/',
  '-': '+',
  '!': '!',
  '+': '-',
  '#': '-',
};

const ATTACK_GRADES = new Map<RatingCode, Grade>([
  ['kill', 'plus'],
  ['err', 'minus'],
  ['blk', 'minus'],
]);
const SERVE_GRADES = new Map<RatingCode, Grade>([
  ['#', 'plus'],
  ['=', 'minus'],
]);
const PASS_GRADES = new Map<RatingCode, Grade>([
  ['#', 'plus'],
  ['+', 'plus'],
  ['=', 'minus'],
  ['/', 'minus'],
]);

// Coarse grade for the existing reports (stage 4 replaces these with the full scale)
export function gradeFor(skill: Skill, code: RatingCode): Grade {
  const grades = skill === 'attack' || skill === 'set' ? ATTACK_GRADES : skill === 'serve' ? SERVE_GRADES : PASS_GRADES;
  return grades.get(code) ?? 'zero';
}
