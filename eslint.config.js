import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import react from '@eslint-react/eslint-plugin';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';

export default defineConfig(
  globalIgnores([
    'dist/',
    'coverage/',
    'test-results/',
    'playwright-report/',
    'local-exports/',
    '.secrets/',
    '.fallow/',
  ]),
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    extends: [js.configs.recommended],
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [react.configs['recommended-typescript']],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/exhaustive-deps': 'error',
      // Use the official Hooks plugin for overlapping React lifecycle rules.
      '@eslint-react/exhaustive-deps': 'off',
      '@eslint-react/rules-of-hooks': 'off',
      '@eslint-react/purity': 'off',
      '@eslint-react/set-state-in-effect': 'off',
      // Naming conventions are outside the initial correctness gate.
      '@eslint-react/naming-convention-ref-name': 'off',
      '@eslint-react/use-state': 'off',
      '@eslint-react/no-array-index-key': 'error',
      '@eslint-react/jsx-no-children-prop': 'error',
    },
  },
  {
    files: ['**/*.tsx'],
    extends: [jsxA11y.configs.recommended],
  },
  {
    // The named scroll region must remain keyboard reachable.
    files: ['src/features/analysis/QuickPlayerTable.tsx'],
    rules: { 'jsx-a11y-x/no-noninteractive-tabindex': ['error', { roles: ['region'] }] },
  },
  {
    // WebKit can drop the native list role when list styling is removed.
    files: ['src/features/live/PointHistory.tsx'],
    rules: { 'jsx-a11y-x/no-redundant-roles': ['error', { ol: ['list'] }] },
  },
  {
    // Historical browser harnesses require synchronous DOM updates for imperative assertions.
    // Keep this exception file-specific so production and new tests retain the rule.
    files: [
      'tests/browser/ids-136-set-preparation.tsx',
      'tests/browser/ids-138-live-corrections.tsx',
      'tests/browser/ids-139-investigation.tsx',
      'tests/browser/ids-146-draft-protection.tsx',
      'tests/browser/ids-146-final-fix.tsx',
      'tests/browser/ids-146-opponent-next-set.tsx',
      'tests/browser/ids-146-opponent-swap.tsx',
      'tests/browser/ids-146-resume-live.tsx',
      'tests/browser/ids-146-resume.tsx',
      'tests/browser/ids-146-set-end.tsx',
      'tests/browser/ids-146-team-resume.tsx',
      'tests/browser/ids-156-rally.tsx',
      // Shared implementation of the same synchronous IDS-146 harness steps.
      'tests/browser/ids146ResumeHarness.tsx',
    ],
    rules: {
      '@eslint-react/dom-no-flush-sync': 'off',
    },
  },
  {
    files: ['tests/browser/**/*.cjs'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        URL: 'readonly',
      },
    },
  },
);
