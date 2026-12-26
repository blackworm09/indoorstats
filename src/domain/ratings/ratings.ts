import type { Grade, RatingCode, ScaleCode, Skill } from '../../types';

// Stored as a serve stat: THEIR_PASS_TO_SERVE maps their pass to our serve code; oppPass keeps the exact pass.
export const THEIR_PASS_TO_SERVE: Record<string, ScaleCode> = {
  '=': '#',
  '/': '/',
  '-': '+',
  '!': '!',
  '+': '-',
  '#': '-',
};

// Coarse grade for the existing reports (stage 4 replaces these with the full scale)
export function gradeFor(skill: Skill, code: RatingCode): Grade {
  if (skill === 'attack' || skill === 'set')
    return code === 'kill' ? 'plus' : code === 'err' || code === 'blk' ? 'minus' : 'zero';
  if (skill === 'serve') return code === '#' ? 'plus' : code === '=' ? 'minus' : 'zero';
  return code === '#' || code === '+' ? 'plus' : code === '=' || code === '/' ? 'minus' : 'zero'; // pass
}
