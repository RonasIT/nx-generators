import { execSync } from 'node:child_process';
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { scaffoldTestSuite } from '../../shared/generators/next-tests/suites';
import { configureTestWorkspace } from '../../shared/generators/next-tests/workspace';
import { assertFirstLine, mockGenerateFiles } from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
import { addNxScopeTag, removeAssetTypings, removeJsxOption } from '../../shared/utils';
import { reactLibGenerator } from './generator';
import type { ReactLibGeneratorSchema } from './schema';

jest.mock('node:child_process', () => ({
  ...jest.requireActual('node:child_process'),
  execSync: jest.fn(),
}));

jest.mock('../../shared/generators/next-tests/workspace', () => ({ configureTestWorkspace: jest.fn() }));
jest.mock('../../shared/generators/next-tests/suites', () => ({ scaffoldTestSuite: jest.fn() }));

jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  addNxScopeTag: jest.fn(),
  removeAssetTypings: jest.fn(),
  removeJsxOption: jest.fn(),
}));

jest.mock('@nx/devkit', () => ({
  generateFiles: jest.fn((tree, src, dest, vars) => {
    mockGenerateFiles(tree, src, dest, vars);
  }),
  formatFiles: jest.fn(),
  output: {
    log: jest.fn(),
    warn: jest.fn(),
    bold: (text: string) => text,
  },
  readJson: jest.fn(),
  writeJson: jest.fn(),
  addDependenciesToPackageJson: jest.fn(),
  installPackagesTask: jest.fn(),
  readProjectConfiguration: jest.fn(() => ({ name: 'myapp', tags: [] })),
  getProjects: jest.fn(),
  Tree: jest.fn(),
}));

describe('reactLibGenerator', () => {
  let tree: devkit.Tree;

  beforeEach(() => {
    setEnvironment();
    tree = createTreeWithEmptyWorkspace();
    tree.write(
      'eslint.constraints.json',
      JSON.stringify(
        [
          { sourceTag: 'app:shared', onlyDependOnLibsWithTags: ['app:shared'] },
          { sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] },
        ],
        null,
        2,
      ),
    );
    jest.mocked(devkit.readJson).mockImplementation((tree, filePath) => {
      if (filePath.endsWith('eslint.constraints.json')) {
        const content = tree.read(filePath, 'utf-8');

        return content ? JSON.parse(content) : [];
      }

      if (filePath.endsWith('tsconfig.json')) {
        return { include: [] };
      }

      return {};
    });
  });

  it('removes the empty ESLint entries and Babel plugins list that @nx/react:library adds', async () => {
    const libPath = 'libs/myapp/myscope/ui/mylib';
    jest.mocked(execSync).mockImplementationOnce(() => {
      tree.write(
        `${libPath}/eslint.config.cjs`,
        [
          "const baseConfig = require('../../../../../eslint.config.cjs');",
          '',
          'module.exports = [',
          '  ...baseConfig,',
          '  {',
          "    files: ['**/*.ts', '**/*.tsx'],",
          '    // Override or add rules here',
          '    rules: {},',
          '  },',
          '  {',
          "    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],",
          '    // Override or add rules here',
          '    rules: {},',
          '  },',
          '  {',
          "    files: ['**/*.js'],",
          "    rules: { 'no-console': 'error' },",
          '  },',
          '];',
          '',
        ].join('\n'),
      );
      tree.write(`${libPath}/.babelrc`, JSON.stringify({ presets: ['@nx/react/babel'], plugins: [] }));

      return Buffer.from('');
    });

    await reactLibGenerator(tree, { app: 'myapp', scope: 'myscope', type: 'ui', name: 'mylib', withComponent: false });

    const eslintConfig = tree.read(`${libPath}/eslint.config.cjs`, 'utf-8');
    expect(eslintConfig).not.toContain('rules: {}');
    expect(eslintConfig).toContain("rules: { 'no-console': 'error' }");
    expect(JSON.parse(tree.read(`${libPath}/.babelrc`, 'utf-8') ?? '')).toEqual({ presets: ['@nx/react/babel'] });
  });

  it.each([
    ['data-access', true],
    ['utils', true],
    ['features', false],
    ['ui', false],
  ])('removes asset typings only from libraries without UI (%s: %s)', async (type, isRemoved) => {
    await reactLibGenerator(tree, {
      app: 'myapp',
      scope: 'myscope',
      type: type as ReactLibGeneratorSchema['type'],
      name: 'mylib',
      withComponent: false,
    });

    if (isRemoved) {
      expect(removeAssetTypings).toHaveBeenCalledWith(tree, `libs/myapp/myscope/${type}/mylib/tsconfig.lib.json`);
    } else {
      expect(removeAssetTypings).not.toHaveBeenCalled();
    }
  });

  it.each([
    ['data-access', false, true],
    ['utils', false, true],
    ['utils', true, false],
    ['features', false, false],
    ['ui', false, false],
  ])(
    'removes the jsx option only from libraries without components (%s, with component: %s: %s)',
    async (type, withComponent, isRemoved) => {
      await reactLibGenerator(tree, {
        app: 'myapp',
        scope: 'myscope',
        type: type as ReactLibGeneratorSchema['type'],
        name: 'mylib',
        withComponent,
      });

      if (isRemoved) {
        expect(removeJsxOption).toHaveBeenCalledWith(tree, `libs/myapp/myscope/${type}/mylib/tsconfig.json`);
      } else {
        expect(removeJsxOption).not.toHaveBeenCalled();
      }
    },
  );

  it.each([
    ['removes empty targets with their comment', {}, { name: 'mylib', tags: ['type:ui'] }],
    [
      'keeps targets that are set',
      { build: { cache: true } },
      { name: 'mylib', tags: ['type:ui'], '// targets': 'comment', targets: { build: { cache: true } } },
    ],
  ])('%s in the project.json that @nx/react:library adds', async (_, targets, expected) => {
    const projectConfigPath = 'libs/myapp/myscope/ui/mylib/project.json';
    jest.mocked(execSync).mockImplementationOnce(() => {
      tree.write(
        projectConfigPath,
        JSON.stringify({ name: 'mylib', tags: ['type:ui'], '// targets': 'comment', targets }),
      );

      return Buffer.from('');
    });

    await reactLibGenerator(tree, { app: 'myapp', scope: 'myscope', type: 'ui', name: 'mylib', withComponent: false });

    expect(JSON.parse(tree.read(projectConfigPath, 'utf-8') ?? '')).toEqual(expected);
  });

  it.each([true, false])('does not prompt for withComponent when it is explicitly %s', async (withComponent) => {
    const { Confirm } = require('enquirer');

    await reactLibGenerator(tree, {
      app: 'myapp',
      scope: 'shared',
      type: 'features',
      name: 'mylib',
      withComponent,
    });

    expect(Confirm).not.toHaveBeenCalled();
  });

  it('generates library with minimal options and no component', async () => {
    const { AutoComplete, Input, Confirm } = require('enquirer');

    jest
      .mocked(devkit.getProjects)
      .mockReturnValue(new Map([['myapp', { root: 'apps/myapp', projectType: 'application' }]]) as any);
    jest.mocked(AutoComplete).mockReturnValueOnce({ run: jest.fn().mockResolvedValue('myapp (apps/myapp)') });
    jest.mocked(Input).mockReturnValueOnce({ run: jest.fn().mockResolvedValue('myscope') });
    jest.mocked(Confirm).mockReturnValueOnce({ run: jest.fn().mockResolvedValue(false) });

    const options = {
      dryRun: false,
      name: 'mylib',
      type: 'ui' as const,
      withComponent: undefined,
      app: undefined,
      scope: undefined,
    };

    await reactLibGenerator(tree, options);

    expect(AutoComplete).toHaveBeenCalledWith({
      name: 'project',
      message: 'Select the application: ',
      limit: 10,
      choices: ['myapp (apps/myapp)', 'shared (shared)'],
    });
    expect(Input).toHaveBeenCalledWith({
      message: "Enter the scope (e.g: profile) or 'shared': ",
      initial: undefined,
    });
    expect(Confirm).toHaveBeenCalledWith({
      name: 'question',
      message: 'Generate component inside lib folder?',
    });
    expect(execSync).toHaveBeenCalledWith(expect.stringContaining('npx nx g @nx/react:library'), { stdio: 'inherit' });
    expect(devkit.generateFiles).toHaveBeenCalledTimes(1);
    expect(devkit.generateFiles).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'files/base'),
      'libs/myapp/myscope/ui/mylib',
      expect.objectContaining({ libName: 'myapp/myscope/ui/mylib' }),
    );

    expect(addNxScopeTag).toHaveBeenCalledWith(tree, 'myscope');
    expect(devkit.formatFiles).toHaveBeenCalledWith(tree);
  });

  it('generates library without prompting in non-interactive mode', async () => {
    const { AutoComplete, Input, Confirm } = require('enquirer');
    setEnvironment({ interactive: false });

    await reactLibGenerator(tree, {
      name: 'mylib',
      type: 'features',
      app: 'myapp',
      scope: 'shared',
    });

    expect(AutoComplete).not.toHaveBeenCalled();
    expect(Input).not.toHaveBeenCalled();
    expect(Confirm).not.toHaveBeenCalled();
    expect(devkit.generateFiles).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'files/base'),
      'libs/myapp/shared/features/mylib',
      expect.objectContaining({ withComponent: false }),
    );
  });

  it('requires scope in non-interactive mode for a non-shared library', async () => {
    const { Input } = require('enquirer');
    setEnvironment({ interactive: false });

    await expect(
      reactLibGenerator(tree, {
        name: 'mylib',
        type: 'ui',
        app: 'myapp',
      }),
    ).rejects.toThrow(
      'Missing required option --scope in non-interactive mode for a non-shared library. Specify a scope or use --app=shared.',
    );

    expect(Input).not.toHaveBeenCalled();
  });

  it('uses an empty scope for shared libraries without prompting', async () => {
    const { Input } = require('enquirer');

    await reactLibGenerator(tree, {
      name: 'mylib',
      type: 'ui',
      app: 'shared',
      withComponent: false,
    });

    expect(Input).not.toHaveBeenCalled();
    expect(devkit.generateFiles).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'files/base'),
      'libs/shared/ui/mylib',
      expect.any(Object),
    );
  });

  it('generates library with component', async () => {
    const libPath = 'libs/myapp/shared/features/mylib';

    await reactLibGenerator(tree, {
      name: 'mylib',
      type: 'features',
      withComponent: true,
      app: 'myapp',
      scope: 'shared',
    });

    expect(devkit.generateFiles).toHaveBeenCalledTimes(2);
    expect(devkit.generateFiles).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'files/base'),
      libPath,
      expect.objectContaining({ libName: 'myapp/shared/features/mylib' }),
    );

    expect(addNxScopeTag).toHaveBeenCalledWith(tree, 'shared');
    expect(devkit.formatFiles).toHaveBeenCalledWith(tree);

    // Verify generated files first line against templates
    assertFirstLine(path.join(__dirname, 'files/base'), libPath, tree, {
      placeholders: { libName: 'myapp/shared/features/mylib' },
    });
    assertFirstLine(path.join(__dirname, 'files/component'), libPath, tree, {
      placeholders: { name: 'Mylib' },
    });
  });

  it.each([
    ['web', false],
    ['web', true],
    ['mobile', false],
  ])('configures jsdom only for the Next.js library (%s, oxlint: %s)', async (app, oxlint) => {
    tree.write('apps/web/next.config.mjs', 'export default {};');
    tree.write('apps/mobile/metro.config.js', 'module.exports = {};');

    if (oxlint) {
      tree.write('oxlint.config.mts', 'export default {};');
    }

    const lib = `${app}/shared/utils/test-example`;
    const project = { root: `libs/${lib}` };

    jest.mocked(devkit.getProjects).mockReturnValue(new Map([[lib, project]]));
    jest.mocked(scaffoldTestSuite).mockReturnValue(true);

    await reactLibGenerator(tree, { app, scope: 'shared', type: 'utils', name: 'test-example' });

    expect(execSync).toHaveBeenCalledWith(expect.stringContaining(`--linter=${oxlint ? 'none' : 'eslint'}`), {
      stdio: 'inherit',
    });

    if (app === 'web') {
      expect(scaffoldTestSuite).toHaveBeenCalledWith(tree, {
        suite: 'unit',
        root: project.root,
        projectName: lib,
        project,
      });
      expect(configureTestWorkspace).toHaveBeenCalledWith(tree, ['unit']);
    } else {
      expect(scaffoldTestSuite).not.toHaveBeenCalled();
      expect(configureTestWorkspace).not.toHaveBeenCalled();
    }
  });
});
