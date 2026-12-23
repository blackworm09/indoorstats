import { defineConfig } from 'vitest/config';
import base from './vitest.config';

// IDS-202: focused mutation pilot; the regular Vitest suite keeps its full scope.
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: [
      'tests/unit/scoring.test.ts',
      'tests/unit/rotation.test.ts',
      'tests/unit/statistics.test.ts',
      'tests/unit/domain-properties.test.ts',
      'tests/unit/rally-state-regression.test.ts',
    ],
  },
});
