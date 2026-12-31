import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { useRosterDialogFocus } from '../../src/shared/ui/rosterDialogFocus';

type Effect = { run: () => void | (() => void); deps: readonly unknown[] };
const hooks = vi.hoisted(() => ({
  effects: [] as Effect[],
  ref: { current: null as HTMLElement | null },
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useRef: () => hooks.ref,
  useLayoutEffect: (run: Effect['run'], deps: Effect['deps']) => hooks.effects.push({ run, deps }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  hooks.effects.length = 0;
  hooks.ref.current = null;
});

it('keeps the original opener across roster and lineup screens and restores it only on close', async () => {
  const document = { body: {}, activeElement: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  class Control {
    isConnected = true;
    tabIndex = 0;
    matches = () => false;
    closest = () => null;
    getClientRects = () => [{}];
    focus = vi.fn(() => {
      document.activeElement = this;
    });
  }
  const original = new Control();
  const secondOpener = new Control();
  const addPlayer = new Control();
  const closeLineup = new Control();
  let controls = [addPlayer];
  const dialog = Object.assign(new Control(), {
    querySelectorAll: () => controls,
    contains: (element: Control) => controls.includes(element),
  });
  let mounted: Array<Effect & { cleanup?: () => void }> = [];
  vi.stubGlobal('document', document);
  vi.stubGlobal('HTMLElement', Control);
  hooks.ref.current = dialog as unknown as HTMLElement;

  function FocusHarness({ screen }: { screen: string }) {
    useRosterDialogFocus(true, screen);
    return null;
  }

  function show(screen: string, firstControl: Control) {
    controls = [firstControl];
    renderToStaticMarkup(createElement(FocusHarness, { screen }));
    // Apply effect cleanup only when its dependencies change, as on a React commit.
    mounted = hooks.effects.splice(0).map((effect, index) => {
      const previous = mounted[index];
      if (previous && effect.deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return previous;
      previous?.cleanup?.();
      return { ...effect, cleanup: effect.run() || undefined };
    });
  }
  async function close() {
    document.activeElement = document.body;
    for (const effect of mounted) effect.cleanup?.();
    mounted = [];
    await Promise.resolve();
  }

  document.activeElement = original;
  show('roster', addPlayer);
  expect(document.activeElement).toBe(addPlayer);
  show('lineup', closeLineup);
  await Promise.resolve();
  expect(document.activeElement).toBe(closeLineup);
  expect(original.focus).not.toHaveBeenCalled();
  show('roster', addPlayer);
  expect(document.activeElement).toBe(addPlayer);
  show('lineup', closeLineup);
  await close();
  expect(document.activeElement).toBe(original);
  expect(original.focus).toHaveBeenCalledTimes(1);

  document.activeElement = secondOpener;
  show('roster', addPlayer);
  expect(document.activeElement).toBe(addPlayer);
  await close();
  expect(document.activeElement).toBe(secondOpener);
  expect(original.focus).toHaveBeenCalledTimes(1);
});
