const nx = require('@nx/eslint-plugin');
const baseConfig = require('../../../../../eslint.config.cjs');

module.exports = [
  {
    ignores: ['**/dist'],
  },
  ...baseConfig,
  ...nx.configs['flat/react'],
  {
    ignores: ['.expo', 'web-build', 'cache', 'dist'],
  },
];
