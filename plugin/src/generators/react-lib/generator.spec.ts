import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { scaffoldTestSuite } from '../../shared/generators/next-tests/suites';
import { configureTestWorkspace } from '../../shared/generators/next-tests/workspace';
import { assertFirstLine, mockGenerateFiles } from '../../shared/tests-utils';
import {
  addNxScopeTag,
  selectProject,
  confirm,
  askQuestion,
  removeAssetTypings,
  removeJsxOption,
} from '../../shared/utils';
import { reactLibGenerator } from './generator';
import type { ReactLibGeneratorSchema } from './schema';

jest.mock('enquirer', () => ({
  AutoComplete: jest.fn().mockReturnValue({
    run: jest.fn(),
  }),
}));

jest.mock('../../shared/generators/next-tests/workspace', () => ({ configureTestWorkspace: jest.fn() }));
jest.mock('../../shared/generators/next-tests/suites', () => ({ scaffoldTestSuite: jest.fn() }));

jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  confirm: jest.fn(),
  askQuestion: jest.fn(),
  selectProject: jest.fn(),
}));

jest.mock('@nx/devkit', () => ({
  generateFiles: jest.fn((tree, src, dest, vars) => {
    mockGenerateFiles(tree, src, dest, vars);
  }),
  ensurePackage: jest.fn(),
  NX_VERSION: jest.requireActual('@nx/devkit').NX_VERSION,
  runTasksInSerial: jest.requireActual('@nx/devkit').runTasksInSerial,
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
}));

describe('reactLibGenerator', () => {
  let tree: devkit.Tree;

  const AutoCompleteMock = require('enquirer').AutoComplete;

  const libraryGenerator = jest.fn();

  beforeEach(() => {
    jest.mocked(devkit.ensurePackage).mockReturnValue({ libraryGenerator });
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
    jest.spyOn(require('../../shared/utils'), 'addNxScopeTag');
    jest.spyOn(require('../../shared/utils'), 'removeAssetTypings');
    jest.spyOn(require('../../shared/utils'), 'removeJsxOption');
  });

  it('removes the empty ESLint entries and Babel plugins list that @nx/react:library adds', async () => {
    const libPath = 'libs/myapp/myscope/ui/mylib';
    libraryGenerator.mockImplementationOnce(() => {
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
    libraryGenerator.mockImplementationOnce(() => {
      tree.write(
        projectConfigPath,
        JSON.stringify({ name: 'mylib', tags: ['type:ui'], '// targets': 'comment', targets }),
      );
    });

    await reactLibGenerator(tree, { app: 'myapp', scope: 'myscope', type: 'ui', name: 'mylib', withComponent: false });

    expect(JSON.parse(tree.read(projectConfigPath, 'utf-8') ?? '')).toEqual(expected);
  });

  it('generates library with minimal options and no component', async () => {
    jest.mocked(selectProject).mockResolvedValue({ name: 'myapp', path: 'apps/myapp' });
    jest.mocked(askQuestion).mockResolvedValue('myscope');
    jest.mocked(AutoCompleteMock).mockReturnValue({ run: jest.fn().mockResolvedValue('ui') });
    jest.mocked(confirm).mockResolvedValue(false);

    const options = {
      name: 'mylib',
      withComponent: false,
      app: undefined,
      scope: undefined,
      type: undefined,
    };

    await reactLibGenerator(tree, options);

    expect(selectProject).toHaveBeenCalledWith(tree, 'application', expect.any(String));
    expect(askQuestion).toHaveBeenCalledWith("Enter the scope (e.g: profile) or 'shared': ");
    expect(AutoCompleteMock).toHaveBeenCalled();
    expect(devkit.ensurePackage).toHaveBeenCalledWith('@nx/react', devkit.NX_VERSION);
    expect(devkit.addDependenciesToPackageJson).toHaveBeenCalledWith(tree, {}, { '@nx/react': devkit.NX_VERSION });
    expect(libraryGenerator).toHaveBeenCalledWith(tree, {
      name: 'myapp/myscope/ui/mylib',
      directory: 'libs/myapp/myscope/ui/mylib',
      tags: 'app:myapp, scope:myscope, type:ui',
      skipPackageJson: true,
      skipFormat: true,
      unitTestRunner: 'none',
      linter: 'eslint',
      component: false,
      bundler: 'none',
      style: 'scss',
      strict: true,
      compiler: 'babel',
    });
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

  it('generates library with component', async () => {
    const libPath = 'libs/myapp/shared/features/mylib';
    jest.mocked(AutoCompleteMock).mockReturnValue({ run: jest.fn().mockResolvedValue('features') });

    await reactLibGenerator(tree, {
      name: 'mylib',
      withComponent: true,
      app: 'myapp',
      scope: 'shared',
    });

    expect(askQuestion).not.toHaveBeenCalled();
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

  it('leaves formatting to the parent generator when requested', async () => {
    await reactLibGenerator(tree, { app: 'web', scope: 'shared', type: 'utils', name: 'example', skipFormat: true });

    expect(devkit.formatFiles).not.toHaveBeenCalled();
  });

  it('installs packages before running the library callback', async () => {
    tree.write('apps/web/next.config.js', '');
    jest.mocked(devkit.getProjects).mockReturnValue(new Map());
    jest.mocked(scaffoldTestSuite).mockReturnValue(true);
    const calls: Array<string> = [];
    const previous = process.env.npm_config_min_release_age;
    process.env.npm_config_min_release_age = '3';
    libraryGenerator.mockResolvedValueOnce(async () => {
      await Promise.resolve();
      expect(process.env.npm_config_min_release_age).toBe('3');
      calls.push('library');
    });
    jest.mocked(configureTestWorkspace).mockReturnValueOnce(true);
    jest.mocked(devkit.installPackagesTask).mockImplementationOnce(() => {
      expect(process.env.npm_config_min_release_age).toBe('0');
      calls.push('install');
    });

    try {
      const post = await reactLibGenerator(tree, { app: 'web', scope: 'shared', type: 'utils', name: 'example' });

      expect(calls).toEqual([]);
      await post();
      expect(calls).toEqual(['install', 'library']);
      expect(configureTestWorkspace).toHaveBeenCalledWith(tree, ['unit']);
      expect(devkit.installPackagesTask).toHaveBeenCalledWith(tree);
      expect(process.env.npm_config_min_release_age).toBe('3');
    } finally {
      if (previous === undefined) {
        delete process.env.npm_config_min_release_age;
      } else {
        process.env.npm_config_min_release_age = previous;
      }
    }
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

    expect(libraryGenerator).toHaveBeenCalledWith(
      tree,
      expect.objectContaining({ linter: oxlint ? 'none' : 'eslint' }),
    );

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
