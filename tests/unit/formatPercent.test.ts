import { describe, expect, it } from 'vitest';
import { formatPercent } from '../../src/shared/ui/formatPercent';

describe('formatPercent', () => {
  it.each<[number | null, string]>([
    [null, '–'],
    [-1, '−100%'],
    [-0.2, '−20%'],
    [-0.006, '−1%'],
    [-0.005, '0%'],
    [-0.003, '0%'],
    [-0, '0%'],
    [0, '0%'],
    [0.003, '0%'],
    [0.005, '1%'],
    [0.375, '38%'],
    [1, '100%'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatPercent(value)).toBe(expected);
  });
});
