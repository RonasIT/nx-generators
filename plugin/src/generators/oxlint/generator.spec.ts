import { installPackagesTask, readJson, readNxJson, Tree, updateJson, updateNxJson, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { devDependencies } from '../../shared/dependencies';
import { runNxAddCommand } from '../../shared/utils';
import config from './config';
import oxlintGenerator from './generator';

jest.mock('node:child_process', () => ({
  ...jest.requireActual('node:child_process'),
  execSync: jest.fn(),
}));

jest.mock('@nx/devkit', () => ({
  ...jest.requireActual('@nx/devkit'),
  installPackagesTask: jest.fn(),
}));

describe('oxlintGenerator', () => {
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    writeJson(tree, 'package.json', {
      scripts: {
        lint: 'npx tsc && npx eslint ./',
        'lint:css': 'npx stylelint "**/*.{css,scss}" --fix --allow-empty-input',
        format: 'npx prettier --write . && npm run lint -- --fix && npm run lint:css',
        build: 'nx build web',
      },
      devDependencies: {
        '@nx/eslint': '23.3.1',
        '@nx/eslint-plugin': '23.3.1',
        eslint: '^9.0.0',
        prettier: '^3.0.0',
      },
      'lint-staged': { '*.custom': 'custom-check' },
      eslintConfig: {},
      prettier: {},
    });
    updateNxJson(tree, {
      plugins: [
        '@nx/eslint/plugin',
        { plugin: '@nx/next/plugin' },
        { plugin: '@nx/oxlint', options: { targetName: 'oxlint' } },
      ],
      targetDefaults: { '@nx/eslint:lint': { options: { lintFilePatterns: ['**/*.ts'] } }, build: { cache: true } },
      generators: { '@nx/react': { library: { linter: 'eslint' } } },
    });
    tree.write('.husky/pre-commit', 'npx lint-staged\n');
    tree.write('eslint.config.cjs', 'module.exports = [];');
    tree.write('.eslint.ronasit.cjs', 'module.exports = [];');
    tree.write('.prettierrc.js', 'module.exports = {};');
    tree.write('.oxlintrc.json', '{}');
    tree.write('apps/web/eslint.config.mjs', 'export default [];');
    writeJson(tree, 'apps/web/project.json', {
      name: 'web',
      targets: {
        lint: { executor: '@nx/eslint:lint', options: { lintFilePatterns: ['apps/web/**/*.ts'] } },
        build: { executor: '@nx/next:build' },
      },
    });
  });

  it('replaces the standard checks and removes ESLint and Prettier dependencies', () => {
    oxlintGenerator(tree);

    const pkg = readJson(tree, 'package.json');
    expect(runNxAddCommand).toHaveBeenCalledWith('@nx/oxlint');
    expect(pkg.devDependencies).toEqual(devDependencies.oxlint);
    expect(pkg.eslintConfig).toBeUndefined();
    expect(pkg.prettier).toBeUndefined();
    expect(pkg.scripts).toEqual({
      lint: 'tsc && nx graph --file=.nx/project-graph.json && oxlint .',
      'lint:css': 'npx stylelint "**/*.{css,scss}" --fix --allow-empty-input',
      format: 'oxfmt --write . && npm run lint -- --fix && npm run lint:css',
      build: 'nx build web',
    });
    expect(pkg['lint-staged']).toEqual(config['lint-staged']);
    expect(tree.read('.husky/pre-commit', 'utf-8')).toBe('nx graph --file=.nx/project-graph.json && lint-staged\n');

    for (const file of ['eslint.config.cjs', '.eslint.ronasit.cjs', '.prettierrc.js', 'apps/web/eslint.config.mjs']) {
      expect(tree.exists(file)).toBe(false);
    }

    expect(tree.exists('oxlint.config.mts')).toBe(true);
    expect(tree.read('oxlint.config.mts', 'utf-8')).not.toContain('\r\n');
    expect(tree.exists('oxlint.config.ts')).toBe(false);
    expect(tree.exists('.oxlintrc.json')).toBe(false);
    expect(readJson(tree, '.oxfmtrc.json').$schema).toBe('./node_modules/oxfmt/configuration_schema.json');
    expect(tree.exists('.vscode/extensions.json')).toBe(false);
  });

  it('keeps min-release-age enabled while installing dependencies', () => {
    const previous = process.env.npm_config_min_release_age;
    process.env.npm_config_min_release_age = '3';

    try {
      const callback = oxlintGenerator(tree);

      jest.mocked(installPackagesTask).mockImplementationOnce(() => {
        expect(process.env.npm_config_min_release_age).toBe('3');
      });
      callback();

      expect(installPackagesTask).toHaveBeenCalledWith(tree);
    } finally {
      if (previous === undefined) {
        delete process.env.npm_config_min_release_age;
      } else {
        process.env.npm_config_min_release_age = previous;
      }
    }
  });

  it('adds the project graph command to a plain lint-staged pre-commit hook', () => {
    tree.write('.husky/pre-commit', 'lint-staged\n');

    oxlintGenerator(tree);

    expect(tree.read('.husky/pre-commit', 'utf-8')).toBe('nx graph --file=.nx/project-graph.json && lint-staged\n');
  });

  it('removes ESLint and Prettier recommendations while preserving other extension settings', () => {
    tree.write(
      '.vscode/extensions.json',
      `{
        // Workspace recommendations
        "recommendations": ["nrwl.angular-console", "dbaeumer.vscode-eslint", "esbenp.prettier-vscode",],
        "unwantedRecommendations": ["some.extension"],
      }`,
    );

    oxlintGenerator(tree);

    expect(readJson(tree, '.vscode/extensions.json')).toEqual({
      recommendations: ['nrwl.angular-console'],
      unwantedRecommendations: ['some.extension'],
    });
  });

  it('also removes ESLint and Prettier packages from runtime dependencies without removing unrelated packages', () => {
    updateJson(tree, 'package.json', (packageJson) => {
      packageJson.dependencies = {
        '@nx/eslint': '23.3.1',
        '@nx/eslint-plugin': '23.3.1',
        prettier: '^3.0.0',
        react: '^19.0.0',
      };

      return packageJson;
    });

    oxlintGenerator(tree);

    expect(readJson(tree, 'package.json').dependencies).toEqual({ react: '^19.0.0' });
  });

  it('switches Nx to inferred Oxlint targets instead of translating ESLint options', () => {
    oxlintGenerator(tree);
    expect(readJson(tree, 'apps/web/project.json').targets).toEqual({
      build: { executor: '@nx/next:build' },
    });
    const nx = readNxJson(tree);
    expect(nx?.plugins).toEqual([
      { plugin: '@nx/next/plugin' },
      { plugin: '@nx/oxlint', options: { targetName: 'lint' } },
    ]);
    expect(nx?.targetDefaults).toEqual({
      build: { cache: true },
      lint: { cache: false },
      '@nx/oxlint:lint': { cache: false },
    });
    expect(nx?.generators?.['@nx/react'].library.linter).toBe('none');
  });
});
