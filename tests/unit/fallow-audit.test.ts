import { describe, expect, it } from 'vitest';
import { mayCompareFormattedBase, movedFindings, sourceMoves } from '../../scripts/fallow-audit.mjs';

const base = 'a'.repeat(40);
const formatted = [{ file: 'src/Legacy.ts' }];

describe('IDS-167 source relocation audit', () => {
  const path = 'src/features/live/Legacy.ts';
  const row = `:100644 100644 ${'b'.repeat(40)} ${'c'.repeat(40)} R084\tsrc/Legacy.ts\t${path}`;
  const moves = sourceMoves(row);
  const raw = rawReport();
  const report = {
    ...raw,
    attribution: {
      ...raw.attribution,
      duplication_introduced: 0,
      complexity_introduced: 0,
      complexity_worsened: 1,
      styling_introduced: 1,
    },
    duplication: { clone_groups: [] },
    complexity: {
      findings: [{ path, attribution: 'worsened' }],
      styling_findings: [{ path, introduced: true }],
    },
  };

  it('uses the original blob once for a moved file with multiple findings', () => {
    expect(moves.get(path)).toEqual({ old: 'src/Legacy.ts', blob: 'b'.repeat(40) });
    expect(movedFindings(report, base, moves)).toEqual([path]);
  });

  it('accepts omitted styling details only when Fallow reports no new styling', () => {
    const complexity = { findings: report.complexity.findings };
    const attribution = { ...report.attribution, styling_introduced: 0 };
    expect(movedFindings({ ...report, complexity }, base, moves)).toEqual([]);
    expect(movedFindings({ ...report, complexity, attribution }, base, moves)).toEqual([path]);
  });

  it('rejects copies, symlinks, different names and unrelated files', () => {
    for (const invalid of ['C084', 'A', 'D']) expect(sourceMoves(row.replace('R084', invalid)).size).toBe(0);
    expect(sourceMoves(row.replace('100644', '120000')).size).toBe(0);
    expect(sourceMoves(row.replace(path, 'src/features/New.ts')).size).toBe(0);
    expect(sourceMoves(row.replace(path, 'src/../Legacy.ts')).size).toBe(0);
    expect(movedFindings(report, base, new Map())).toEqual([]);
  });

  it('rejects incomplete evidence and mixed changes', () => {
    for (const key of [
      'dead_code_introduced',
      'duplication_introduced',
      'diff_risk_introduced',
      'complexity_introduced',
    ]) {
      const attribution = { ...report.attribution, [key]: 1 };
      expect(movedFindings({ ...report, attribution }, base, moves)).toEqual([]);
    }
    const complexity = { ...report.complexity, styling_findings: [{ path: 'src/new.css', introduced: true }] };
    expect(movedFindings({ ...report, complexity }, base, moves)).toEqual([]);
    expect(movedFindings(report, 'wrong-base', moves)).toEqual([]);
  });
});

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
