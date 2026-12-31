import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { useRosterSort } from '../../src/features/roster/rosterSort';

const hooks = vi.hoisted(() => ({
  effects: [] as Array<() => void | (() => void)>,
  refs: [] as Array<{ current: unknown }>,
}));

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return {
    ...react,
    useLayoutEffect: (run: () => void | (() => void)) => hooks.effects.push(run),
    useRef: <T>(initial: T) => {
      const ref = { current: initial };
      hooks.refs.push(ref);
      return ref;
    },
  };
});

afterEach(() => {
  hooks.effects.length = 0;
  hooks.refs.length = 0;
  vi.unstubAllGlobals();
});

it('restores focus, selection and row visibility once after the keyed roster changes order', () => {
  class Input {
    isConnected = true;
    focus = vi.fn();
    setSelectionRange = vi.fn();
  }
  const input = new Input();
  const row = { isConnected: true, scrollIntoView: vi.fn() };
  const body = {};
  vi.stubGlobal('HTMLInputElement', Input);
  vi.stubGlobal('document', { body, documentElement: {}, activeElement: body });

  function Harness() {
    useRosterSort([], true, 'synthetic-team');
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  const restore = hooks.refs.at(-1)!;
  restore.current = { focus: input, row, selection: [1, 2] };
  const afterSort = hooks.effects.at(-1)!;
  afterSort();
  expect(input.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  expect(input.setSelectionRange).toHaveBeenCalledExactlyOnceWith(1, 2);
  expect(row.scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' });
  expect(restore.current).toBeNull();
  afterSort();
  expect(input.focus).toHaveBeenCalledOnce();
  expect(row.scrollIntoView).toHaveBeenCalledOnce();
});
