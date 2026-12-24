import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'node_modules/**', 'next-env.d.ts', 'public/**', 'packages/**', 'apps/*/plugins/**']),
  {
    rules: {
      // the database driver is imported in one module only (src/lib/db/repo.ts)
      'no-restricted-imports': ['error', { paths: [{ name: 'postgres', message: 'Use src/lib/db/repo.ts.' }] }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-eval': 'error', 'no-implied-eval': 'error', 'no-new-func': 'error'
    }
  },
  // React Native: an Animated.Value held in a ref and read while rendering is the documented pattern; the web compiler rule "refs" does not apply to the native app.
  { files: ['apps/boook-native/**'], rules: { 'react-hooks/refs': 'off' } },
  { files: ['apps/boook-native/scripts/preview/**'], rules: { 'import/no-anonymous-default-export': 'off', 'react-hooks/exhaustive-deps': 'off' } },
  { files: ['scripts/**', 'apps/*/scripts/**', 'tests/**', 'emails/**', 'src/**/*.test.ts'], rules: { 'no-console': 'off' } },
  { files: ['src/lib/db/repo.ts', 'tests/**', 'scripts/**'], rules: { 'no-restricted-imports': 'off' } }
]);
