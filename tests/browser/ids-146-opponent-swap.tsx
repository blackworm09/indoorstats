import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { OppLineup, OpponentRosterPlayer } from '../../src/types';
import type { OppLineupDraft } from '../../src/resumeContext';

const result = document.getElementById('result')!;
const mount = document.getElementById('mount')!;
const memory = new Map<string, string>();

const syntheticStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memory.set(key, String(value));
  },
  removeItem: (key: string) => { memory.delete(key); },
  clear: () => { memory.clear(); },
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() { return memory.size; },
};

const roles = [
  'setter', 'outside', 'middle', 'opposite',
  'outside', 'middle', 'outside', 'libero',
] as const;

const roster: OpponentRosterPlayer[] = roles.map((role, i) => ({
  id: `synthetic-opp-${i + 1}`,
  number: String(i + 1),
  name: `Player ${i + 1}`,
  role,
}));

function fixture(full: boolean): OppLineup {
  return {
    nums: ['1', '2', '3', '4', full ? '5' : '', '6'],
    roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
    libero: {
      mode: 'one', rec: '8', def: '', replaces: [2, 5],
    },
  };
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function equal(actual: unknown, expected: unknown, message: string) {
  expect(JSON.stringify(actual) === JSON.stringify(expected),
    message + ': ' + JSON.stringify(actual));
}

function click(selector: string) {
  const el = mount.querySelector(selector);
  expect(el instanceof HTMLButtonElement && !el.disabled,
    'Unavailable button: ' + selector);
  flushSync(() => el.click());
}

function card(number: number) {
  return mount.querySelector<HTMLButtonElement>(
    `button[data-lineup-player-card="opponent"]:has([title="Player ${number}"])`,
  );
}

function clickCard(number: number) {
  const el = card(number);
  expect(el && !el.disabled, 'Unavailable player ' + number);
  flushSync(() => el.click());
}

function pos(position: number) {
  return mount.querySelector(`[data-opp-pos="${position}"]`)?.textContent ?? '';
}

async function main() {
  if (location.hostname !== '127.0.0.1' || location.port !== '41731') {
    throw new Error('STOP: dedicated loopback origin required');
  }

  const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
  Object.defineProperty(window, 'localStorage', {
    configurable: true, value: syntheticStorage,
  });

  let root: Root | undefined;

  function unmount() {
    if (root) {
      flushSync(() => root!.unmount());
      root = undefined;
    }
  }

  try {
    expect(window.localStorage === syntheticStorage, 'Storage isolation failed');

    const [
      { OppLineupSheet },
      { setLang },
      { validOpponentLineup },
    ] = await Promise.all([
      import('../../src/OppViews'),
      import('../../src/i18n'),
      import('../../src/opponentRoster'),
    ]);

    const captured: {
      draft?: OppLineupDraft;
      saved?: OppLineup;
    } = {};

    function render(initial: OppLineup, editor?: OppLineupDraft, current = false) {
      unmount();
      captured.draft = undefined;
      captured.saved = undefined;

      root = createRoot(mount);
      flushSync(() => root!.render(
        <OppLineupSheet
          setNum={2}
          initial={initial}
          roster={roster}
          editor={editor}
          current={current}
          onClose={() => {}}
          onPause={draft => { captured.draft = structuredClone(draft); }}
          onSave={lineup => { captured.saved = structuredClone(lineup); }}
        />,
      ));
    }

    const cases = [
      {
        name: 'occupied suggested player visible and selectable',
        run() {
          render(fixture(false));

          const occupied = card(2);
          expect(occupied, 'Occupied OH missing');
          expect(occupied.dataset.lineupSuggested === '1', 'OH not suggested');
          expect(occupied.classList.contains('opacity-35'), 'Not dimmed');
          expect(occupied.textContent?.includes('P2'), 'Position label missing');
          expect(!occupied.disabled, 'Occupied player disabled');
          expect(card(5), 'Free OH missing');

          clickCard(2);

          expect(pos(5).includes('Player 2'), 'Player not moved');
          expect(!pos(2).includes('Player 2'), 'Duplicate player');
        },
      },
      {
        name: 'move and serialized draft resume',
        run() {
          const initial = fixture(false);
          render(initial);

          clickCard(3);

          expect(pos(5).includes('Player 3'), 'Middle not moved');
          expect(!pos(3).includes('Player 3'), 'Old position not freed');

          click('[data-pause-home]');
          expect(captured.draft, 'Draft unavailable');

          const restored = JSON.parse(
            JSON.stringify(captured.draft),
          ) as OppLineupDraft;

          equal(restored.lineup.libero.replaces, [4, 5],
            'Replacement reference lost');

          render(initial, restored);

          expect(pos(5).includes('Player 3'), 'Moved player lost on resume');
          expect(!pos(3).includes('Player 3'), 'Old position restored incorrectly');

          clickCard(7);
          click('[data-opp-go]');

          expect(captured.saved, 'Lineup not saved');
          equal(captured.saved.nums, ['1', '2', '7', '4', '3', '6'],
            'Wrong saved lineup');
          equal(captured.saved.libero.replaces, [4, 5],
            'Wrong replacement slots');
          expect(validOpponentLineup(captured.saved, roster),
            'Invalid confirmed lineup');
        },
      },
      {
        name: 'swap occupied positions with roles and libero reference',
        run() {
          const initial = fixture(true);
          render(initial, {
            lineup: initial,
            slot: 1,
            number: '',
            liberoNumber: '',
            pending: null,
            phase: null,
            reapplyReplacements: false,
          });

          expect(card(2)?.getAttribute('aria-pressed') === 'true',
            'Edited player not selected');

          clickCard(3);
          click('[data-opp-go]');

          expect(captured.saved, 'Swapped lineup not saved');
          equal(captured.saved.nums, ['1', '3', '2', '4', '5', '6'],
            'Wrong swapped positions');
          equal(captured.saved.roles, ['S', 'MB', 'OH', 'OPP', 'OH', 'MB'],
            'Roles not swapped');
          equal(captured.saved.libero.replaces, [1, 5],
            'Libero reference not moved');
          expect(validOpponentLineup(captured.saved, roster),
            'Invalid swapped lineup');
        },
      },
      {
        name: 'CONTROL current court unchanged',
        run() {
          render(fixture(false), undefined, true);
          expect(!card(2), 'Occupied player exposed in current-court mode');
          expect(card(5), 'Available replacement missing');
        },
      },
    ];

    const lines: string[] = [];
    let pass = 0;
    let fail = 0;

    for (const lang of ['en', 'de'] as const) {
      setLang(lang);

      for (const test of cases) {
        try {
          test.run();
          lines.push(`PASS ${lang} ${test.name}`);
          pass++;
        } catch (error) {
          lines.push(`FAIL ${lang} ${test.name}: ${String(error)}`);
          fail++;
        } finally {
          unmount();
          result.textContent = lines.join('\n');
        }
      }
    }

    result.textContent = lines.join('\n') +
      `\n\n${pass === 8 && fail === 0 ? 'MANUAL-B05 BROWSER GREEN PASS' : 'STOP'}: ${pass} pass, ${fail} fail`;
  } finally {
    unmount();

    if (original) {
      Object.defineProperty(window, 'localStorage', original);
    } else {
      Reflect.deleteProperty(window, 'localStorage');
    }
  }
}

main().catch(error => {
  result.textContent = 'STOP: ' + String(error);
});