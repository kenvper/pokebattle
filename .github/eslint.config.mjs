// Reglas de ESLint para el JavaScript de las entregas: scripts clásicos del navegador (sin módulos),
// tal como piden las consignas (archivos js/ cargados con defer).
import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'script',
      globals: { ...globals.browser },
    },
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always'],
      'no-alert': 'error',
      curly: ['error', 'all'],
      // Los scripts de una práctica comparten el ámbito global entre archivos (storage.js → app.js):
      // las funciones se definen en un archivo y se usan en otro.
      'no-unused-vars': ['error', { vars: 'local', args: 'after-used' }],
    },
  },
];
