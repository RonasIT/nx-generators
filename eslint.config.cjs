const eslintConfigPrettier = require('eslint-config-prettier');
const ronasitConfig = require('./.eslint.ronasit.cjs');
const baseConfig = require('./eslint.base.cjs');
const constraints = require('./eslint.constraints.json');

module.exports = [
  {
    ignores: [
      '**/node_modules',
      'e2e/.workspace/**',
      '**/dist',
      '**/.next/**',
      '**/.nx/**',
      '**/*.js',
      '**/*.cjs',
      '**/*.mjs',
      'apps/*/app.config.ts',
      'src/lib/nx-generators.ts',
    ],
  },
  ...baseConfig,
  ...ronasitConfig,
  {
    files: ['vite.config.ts'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.spec.json',
      },
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: ['i18n/**'],
          depConstraints: constraints,
        },
      ],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@stylistic/array-bracket-newline': 'off',
      '@stylistic/implicit-arrow-linebreak': 'off',
      '@stylistic/indent': 'off',
      '@stylistic/jsx-indent': 'off',
      '@stylistic/indent-binary-ops': 'off',
      '@stylistic/newline-per-chained-call': 'off',
      '@stylistic/function-paren-newline': 'off',
      '@stylistic/function-call-argument-newline': 'off',
    },
  },
  eslintConfigPrettier,
];
