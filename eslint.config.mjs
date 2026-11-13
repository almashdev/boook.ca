import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'node_modules/**', 'next-env.d.ts', 'public/**', 'packages/**']),
  {
    rules: {
      // the database driver is imported in one module only (src/lib/db/repo.ts)
      'no-restricted-imports': ['error', { paths: [{ name: 'postgres', message: 'Use src/lib/db/repo.ts.' }] }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-eval': 'error', 'no-implied-eval': 'error', 'no-new-func': 'error'
    }
  },
  { files: ['scripts/**', 'apps/*/scripts/**', 'tests/**', 'emails/**', 'src/**/*.test.ts'], rules: { 'no-console': 'off' } },
  { files: ['src/lib/db/repo.ts', 'tests/**', 'scripts/**'], rules: { 'no-restricted-imports': 'off' } }
]);
