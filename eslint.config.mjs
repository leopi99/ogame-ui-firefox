import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/'] },
  js.configs.recommended,
  {
    files: ['Ogame UI++/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.webextensions }
    }
  },
  {
    files: ['Ogame UI++/main.js', 'Ogame UI++/src/**/*.js'],
    ignores: ['Ogame UI++/src/production/**'],
    languageOptions: {
      globals: { $: 'readonly', resourcesBar: 'readonly' }
    }
  },
  {
    files: ['scripts/**/*.cjs'],
    languageOptions: { globals: globals.node }
  },
  {
    files: ['tests/**/*.cjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  }
];
