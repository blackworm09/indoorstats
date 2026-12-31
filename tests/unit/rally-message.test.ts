import { expect, it } from 'vitest';
import type { RallyMessage } from '../../src/domain/rally/rallyEngine';
import { getLang, setLang } from '../../src/shared/i18n/i18n';
import { rallyMessage } from '../../src/features/live/RallyView';

const nameOf = (id: string) => (id === 'setter' ? '#1 Setter' : '#2 Attacker');
const cases: [string, RallyMessage, string, string?][] = [
  ['ace', { kind: 'serve', code: '#', playerId: 'attacker' }, '#2 Attacker ace \u00B7 +1 us'],
  ['serve error', { kind: 'serve', code: '=', playerId: 'attacker' }, '#2 Attacker serve error \u00B7 +1 them'],
  ['aced', { kind: 'pass', code: '=', playerId: 'attacker' }, '#2 Attacker aced \u00B7 +1 them'],
  [
    'kill with assist',
    { kind: 'attack', code: 'kill', playerId: 'attacker', setterId: 'setter' },
    '#2 Attacker kill \u00B7 assist #1 Setter \u00B7 +1 us',
  ],
  [
    'kill without assist',
    { kind: 'attack', code: 'kill', playerId: 'attacker', setterId: null },
    '#2 Attacker kill \u00B7 +1 us',
  ],
  [
    'attack error',
    { kind: 'attack', code: 'err', playerId: 'attacker', setterId: 'setter' },
    '#2 Attacker error \u00B7 +1 them',
    '#2 Attacker Fehler \u00B7 +1 them',
  ],
  [
    'blocked attack',
    { kind: 'attack', code: 'blk', playerId: 'attacker', setterId: 'setter' },
    '#2 Attacker blocked \u00B7 +1 them',
    '#2 Attacker geblockt \u00B7 +1 them',
  ],
  [
    'opponent error with number',
    { kind: 'oppAttack', code: 'err', number: '12' },
    'Their attack error #12 \u00B7 +1 us',
  ],
  ['opponent error without number', { kind: 'oppAttack', code: 'err', number: '' }, 'Their attack error \u00B7 +1 us'],
  ['own block', { kind: 'oppAttack', code: 'blk', number: '12' }, 'Our block \u00B7 +1 us'],
  ['opponent kill with number', { kind: 'oppAttack', code: 'kill', number: '12' }, 'Their kill #12 \u00B7 +1 them'],
  ['opponent kill without number', { kind: 'oppAttack', code: 'kill', number: '' }, 'Their kill \u00B7 +1 them'],
  ['opponent fault', { kind: 'theirFault' }, 'Their fault \u00B7 +1 us'],
  ['opponent service error', { kind: 'theirServiceError' }, 'Their service error \u00B7 +1 us'],
  ['own fault', { kind: 'ourFault' }, 'Our fault \u00B7 +1 them'],
  ['unforced error', { kind: 'unforcedError', playerId: 'attacker' }, '#2 Attacker unforced error \u00B7 +1 them'],
];

it.each(cases)(
  'preserves the exact rally completion message for %s in EN and DE',
  (_, message, english, german = english) => {
    const previousLang = getLang();
    try {
      setLang('en');
      expect(rallyMessage(message, nameOf)).toBe(english);
      setLang('de');
      expect(rallyMessage(message, nameOf)).toBe(german);
    } finally {
      setLang(previousLang);
    }
  },
);
