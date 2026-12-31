import { describe, expect, it } from 'vitest';
import { isExpectedReceiver } from '../../src/domain/rally/receptionGuidance';

describe('Reception guidance', () => {
  it('uses the same role rule for both teams', () => {
    expect(isExpectedReceiver(true, 'outside', true)).toBe(true);
    expect(isExpectedReceiver(true, 'OH', true)).toBe(true);
    expect(isExpectedReceiver(true, 'libero', true)).toBe(true);
  });

  it('does not highlight other roles', () => {
    expect(isExpectedReceiver(true, 'middle', true)).toBe(false);
    expect(isExpectedReceiver(true, 'MB', true)).toBe(false);
    expect(isExpectedReceiver(true, 'setter', true)).toBe(false);
    expect(isExpectedReceiver(true, 'S', true)).toBe(false);
    expect(isExpectedReceiver(true, 'opposite', true)).toBe(false);
    expect(isExpectedReceiver(true, 'OPP', true)).toBe(false);
  });

  it('does not highlight outside reception or without an occupant', () => {
    expect(isExpectedReceiver(false, 'outside', true)).toBe(false);
    expect(isExpectedReceiver(false, 'OH', true)).toBe(false);
    expect(isExpectedReceiver(false, 'libero', true)).toBe(false);
    expect(isExpectedReceiver(true, 'OH', false)).toBe(false);
    expect(isExpectedReceiver(true, 'libero', false)).toBe(false);
    expect(isExpectedReceiver(true, undefined, true)).toBe(false);
  });
});
