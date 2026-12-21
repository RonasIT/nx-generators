const nx = require('@nx/eslint-plugin');
const baseConfig = require('../../../../../eslint.config.cjs');

module.exports = [
  ...nx.configs['flat/react'],
  ...baseConfig,
];
