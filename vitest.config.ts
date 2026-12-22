import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    isolate: true,
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
      exclude: ['src/**/*.d.ts'],
      reporter: ['text', 'json', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      thresholds: {
        statements: 56.9,
        branches: 54.2,
        functions: 49.5,
        lines: 60.7,
      },
    },
  },
});
