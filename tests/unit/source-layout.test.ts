import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps all source files under an owner directory, including application entry points', () => {
  const entries = readdirSync(new URL('../../src/', import.meta.url), { withFileTypes: true });
  expect(entries.filter((entry) => entry.isFile()).map((entry) => entry.name)).toEqual([]);
});
