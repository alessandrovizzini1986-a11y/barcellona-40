import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';

const VIETATI = [
  { selector: 'CatchClause[body.body.length=0]', message: 'Catch vuoto: usa annota() o tenta().' },
  { selector: "CallExpression[callee.property.name='catch'] > ArrowFunctionExpression[body.type='BlockStatement'][body.body.length=0]",
    message: '.catch(() => {}) vuoto: usa tentaAsync().' },
  { selector: "CallExpression[callee.object.name='console'][callee.property.name='log']",
    message: 'Niente console.log: usa annota().' },
  { selector: 'TSEnumDeclaration', message: 'Niente enum: usa unioni di stringhe.' },
  { selector: 'StaticBlock', message: 'Niente blocchi static: non ci sono prima di Safari 16.4 (§5.6).' },
  { selector: "ExportDefaultDeclaration", message: 'Niente export default fuori dalle config.' },
];

export default defineConfig(
  globalIgnores(['dist/**', 'coverage/**', 'test-results/**', 'playwright-report/**', 'tests/oracolo-v1/**']),
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser },
    },
    rules: {
      'no-restricted-syntax': ['error', ...VIETATI],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  { files: ['*.config.ts'], rules: { 'no-restricted-syntax': ['error', ...VIETATI.slice(0, 5)] } },
  { files: ['scripts/**/*.ts', 'scripts/**/*.mjs', 'build/**/*.ts', 'e2e/**/*.ts', '*.config.ts', 'tests/**/*.ts'],
    languageOptions: { globals: { ...globals.node } } },
  { files: ['scripts/**/*.mjs'], extends: [js.configs.recommended],
    languageOptions: { sourceType: 'module', globals: { ...globals.node } } },
  { files: ['src/sw/**/*.ts'], languageOptions: { globals: { ...globals.serviceworker } }, rules: { 'no-console': 'error' } },
  { files: ['public/sentinella.js'], extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 5, sourceType: 'script', globals: { ...globals.browser } } },
);
