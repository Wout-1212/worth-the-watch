import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      '.output/**',
      '.wxt/**',
      'coverage/**',
      'test-results/**',
      'node_modules/**',
      'prototype/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  pluginVue.configs['flat/recommended'],
  {
    // Parse <script lang="ts"> in .vue files with the TypeScript parser.
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  // Blocks innerHTML / insertAdjacentHTML / document.write with dynamic
  // values: streaming-site and API data must never become HTML.
  noUnsanitized.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ['*.config.{js,ts}', 'scripts/**'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    // Playwright runs these in Node; its fixtures take `({}, use)`.
    files: ['e2e/**'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-empty-pattern': 'off', 'no-unsanitized/property': 'off' },
  },
  // Must stay last: turns off style rules that Prettier handles.
  prettier,
);
