import tseslint from 'typescript-eslint';

const allowOnly = (regex, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ regex, message }] }],
});

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/*.mjs'] },
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      'max-params': ['error', 3],
      'max-lines-per-function': ['warn', { max: 40, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: allowOnly('^(?!@sim/shared$|\\.{1,2}/)', 'engine may import only @sim/shared'),
  },
  {
    files: ['apps/api/src/application/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: allowOnly('^(?!@sim/(shared|engine)$|\\.{1,2}/)|/(http|db)/', 'application uses ports, not adapters'),
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: allowOnly('^@sim/(engine|ai)', 'web may import only @sim/shared'),
  },
  { files: ['**/*.test.ts'], rules: { 'max-lines-per-function': 'off' } },
);
