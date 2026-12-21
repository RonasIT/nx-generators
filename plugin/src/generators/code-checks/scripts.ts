export default {
  lint: 'tsc && eslint ./',
  'lint:css': 'stylelint "**/*.{css,scss}" --fix --allow-empty-input',
  format: 'prettier --write . && npm run lint -- --fix && npm run lint:css',
  prepare: 'husky',
};
