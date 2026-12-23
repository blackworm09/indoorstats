import { describe, expect, it } from 'vitest';
import { mayCompareFormattedBase } from '../../scripts/fallow-audit.mjs';

const base = 'a'.repeat(40);
const formatted = [{ file: 'src/Legacy.ts' }];

function rawReport() {
  return {
    kind: 'audit',
    schema_version: 15,
    verdict: 'fail',
    base_ref: base,
    attribution: {
      gate: 'new-only',
      worsened: 'error',
      dead_code_introduced: 0,
      styling_introduced: 0,
      diff_risk_introduced: 0,
    },
    gate_outcomes: {
      'audit-verdict': { status: 'fail', enforced: true },
      'parse-error': { status: 'pass', enforced: true },
    },
    complexity: { findings: [{ path: formatted[0].file, attribution: 'worsened' }] },
    duplication: { clone_groups: [{ introduced: true, instances: [{ file: formatted[0].file }] }] },
  };
}

describe('formatting-aware Fallow audit retry', () => {
  it('allows a second audit of formatting-related candidates on the original PR base', () => {
    expect(mayCompareFormattedBase(rawReport(), base, formatted)).toBe(true);
  });

  it.each(['dead_code_introduced', 'styling_introduced', 'diff_risk_introduced'] as const)(
    'blocks a retry when %s is nonzero',
    (category) => {
      const report = rawReport();
      report.attribution[category] = 1;
      expect(mayCompareFormattedBase(report, base, formatted)).toBe(false);
    },
  );

  it('blocks a different base, schema or gate configuration', () => {
    const report = rawReport();
    expect(mayCompareFormattedBase(report, 'b'.repeat(40), formatted)).toBe(false);
    expect(mayCompareFormattedBase({ ...report, schema_version: 16 }, base, formatted)).toBe(false);
    report.attribution.worsened = 'warn';
    expect(mayCompareFormattedBase(report, base, formatted)).toBe(false);
  });

  it('blocks another failing gate even if formatting candidates exist', () => {
    const report = rawReport();
    report.gate_outcomes['parse-error'].status = 'fail';
    expect(mayCompareFormattedBase(report, base, formatted)).toBe(false);
  });

  it('blocks a complexity finding in a file outside the retired baseline', () => {
    const report = rawReport();
    report.complexity.findings.push({ path: 'src/New.ts', attribution: 'introduced' });
    expect(mayCompareFormattedBase(report, base, formatted)).toBe(false);
  });

  it('blocks an introduced clone group without a formatted file', () => {
    const report = rawReport();
    report.duplication.clone_groups.push({ introduced: true, instances: [{ file: 'src/New.ts' }] });
    expect(mayCompareFormattedBase(report, base, formatted)).toBe(false);
  });
});
