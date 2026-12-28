import { NxJsonConfiguration, readJson, readNxJson, Tree, updateNxJson, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import {
  removeAssetTypings,
  removeDefaultPluginOptions,
  removeEmptyInclude,
  removeInheritedCompilerOptions,
  removeJsPatterns,
  removeJsxOption,
  removeMissingJestConfigExcludes,
} from './config-utils';

describe('removeInheritedCompilerOptions', () => {
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    writeJson(tree, 'tsconfig.base.json', {
      compilerOptions: { strict: true, allowJs: true, esModuleInterop: false, lib: ['dom'], baseUrl: '.' },
    });
  });

  it('removes listed options with the same value as tsconfig.base.json and keeps the rest', () => {
    writeJson(tree, 'libs/a/tsconfig.json', {
      extends: '../../tsconfig.base.json',
      compilerOptions: {
        strict: true,
        allowJs: false,
        esModuleInterop: false,
        lib: ['dom'],
        jsx: 'react-jsx',
        baseUrl: '.',
      },
    });

    removeInheritedCompilerOptions(tree, 'libs/a/tsconfig.json');

    expect(readJson(tree, 'libs/a/tsconfig.json').compilerOptions).toEqual({
      allowJs: false,
      lib: ['dom'],
      jsx: 'react-jsx',
      baseUrl: '.',
    });
  });

  it('leaves a config that does not extend tsconfig.base.json untouched', () => {
    writeJson(tree, 'libs/a/tsconfig.json', { extends: './other.json', compilerOptions: { strict: true } });

    removeInheritedCompilerOptions(tree, 'libs/a/tsconfig.json');

    expect(readJson(tree, 'libs/a/tsconfig.json').compilerOptions).toEqual({ strict: true });
  });

  it('leaves the config untouched when tsconfig.base.json extends another config', () => {
    writeJson(tree, 'tsconfig.base.json', {
      extends: '@example/config/tsconfig.json',
      compilerOptions: { strict: true },
    });
    writeJson(tree, 'libs/a/tsconfig.json', { extends: '../../tsconfig.base.json', compilerOptions: { strict: true } });

    removeInheritedCompilerOptions(tree, 'libs/a/tsconfig.json');

    expect(readJson(tree, 'libs/a/tsconfig.json').compilerOptions).toEqual({ strict: true });
  });
});

describe('removeEmptyInclude', () => {
  const tsconfigPath = 'libs/a/tsconfig.json';
  const tsconfig = { extends: '../../tsconfig.base.json', files: [], references: [{ path: './tsconfig.lib.json' }] };
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    writeJson(tree, 'tsconfig.base.json', { compilerOptions: {} });
  });

  it('removes an empty include next to files and keeps the rest', () => {
    writeJson(tree, tsconfigPath, { ...tsconfig, include: [] });

    removeEmptyInclude(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual(tsconfig);
  });

  it.each([
    ['include has entries', { ...tsconfig, include: ['src/**/*.ts'] }],
    ['files is not set', { extends: tsconfig.extends, include: [] }],
    ['it does not extend tsconfig.base.json', { ...tsconfig, extends: './other.json', include: [] }],
  ])('leaves the config untouched when %s', (_, config) => {
    writeJson(tree, tsconfigPath, config);

    removeEmptyInclude(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual(config);
  });

  it.each([{ include: ['src'] }, { extends: '@example/config/tsconfig.json' }])(
    'keeps an empty include that can override an inherited one (%j)',
    (baseConfig) => {
      writeJson(tree, 'tsconfig.base.json', baseConfig);
      writeJson(tree, tsconfigPath, { ...tsconfig, include: [] });

      removeEmptyInclude(tree, tsconfigPath);

      expect(readJson(tree, tsconfigPath).include).toEqual([]);
    },
  );

  it('ignores a missing config', () => {
    removeEmptyInclude(tree, tsconfigPath);

    expect(tree.exists(tsconfigPath)).toBe(false);
  });
});

describe('removeMissingJestConfigExcludes', () => {
  const tsconfigPath = 'libs/a/tsconfig.lib.json';
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('removes Jest configs the project does not have and keeps the rest', () => {
    writeJson(tree, tsconfigPath, {
      exclude: ['node_modules', 'jest.config.ts', 'jest.config.cts', 'src/**/*.spec.ts'],
      include: ['src/**/*.ts'],
    });

    removeMissingJestConfigExcludes(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual({
      exclude: ['node_modules', 'src/**/*.spec.ts'],
      include: ['src/**/*.ts'],
    });
  });

  it('keeps a Jest config the project has', () => {
    tree.write('libs/a/jest.config.cts', '');
    writeJson(tree, tsconfigPath, { exclude: ['jest.config.ts', 'jest.config.cts'] });

    removeMissingJestConfigExcludes(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath).exclude).toEqual(['jest.config.cts']);
  });

  it('leaves a config without excludes untouched', () => {
    writeJson(tree, tsconfigPath, { include: ['src/**/*.ts'] });

    removeMissingJestConfigExcludes(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual({ include: ['src/**/*.ts'] });
  });

  it('ignores a missing config', () => {
    removeMissingJestConfigExcludes(tree, tsconfigPath);

    expect(tree.exists(tsconfigPath)).toBe(false);
  });
});

describe('removeAssetTypings', () => {
  const tsconfigPath = 'libs/a/tsconfig.lib.json';
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('removes the style and image typings and keeps the rest', () => {
    writeJson(tree, tsconfigPath, {
      compilerOptions: {
        outDir: '../../dist/out-tsc',
        types: ['node', '@nx/react/typings/cssmodule.d.ts', '@nx/react/typings/image.d.ts'],
      },
      include: ['src/**/*.ts'],
    });

    removeAssetTypings(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual({
      compilerOptions: { outDir: '../../dist/out-tsc', types: ['node'] },
      include: ['src/**/*.ts'],
    });
  });

  it('leaves a config without types untouched', () => {
    writeJson(tree, tsconfigPath, { include: ['src/**/*.ts'] });

    removeAssetTypings(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual({ include: ['src/**/*.ts'] });
  });

  it('ignores a missing config', () => {
    removeAssetTypings(tree, tsconfigPath);

    expect(tree.exists(tsconfigPath)).toBe(false);
  });
});

describe('removeJsxOption', () => {
  const tsconfigPath = 'libs/a/tsconfig.json';
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('removes jsx and keeps the other options', () => {
    writeJson(tree, tsconfigPath, { compilerOptions: { jsx: 'react-jsx', allowJs: false }, files: [] });

    removeJsxOption(tree, tsconfigPath);

    expect(readJson(tree, tsconfigPath)).toEqual({ compilerOptions: { allowJs: false }, files: [] });
  });

  it.each([[{ files: [] }], [{ compilerOptions: { allowJs: false } }]])(
    'leaves a config without jsx untouched (%j)',
    (config) => {
      writeJson(tree, tsconfigPath, config);

      removeJsxOption(tree, tsconfigPath);

      expect(readJson(tree, tsconfigPath)).toEqual(config);
    },
  );

  it('ignores a missing config', () => {
    removeJsxOption(tree, tsconfigPath);

    expect(tree.exists(tsconfigPath)).toBe(false);
  });
});

describe('removeJsPatterns', () => {
  const projectRoot = 'libs/a';
  const tsconfigPath = `${projectRoot}/tsconfig.json`;
  const libTsconfigPath = `${projectRoot}/tsconfig.lib.json`;
  const libTsconfig = {
    extends: './tsconfig.json',
    exclude: ['src/**/*.spec.ts', 'src/**/*.test.tsx', 'src/**/*.spec.js', 'src/**/*.test.jsx'],
    include: ['src/**/*.js', 'src/**/*.jsx', 'src/**/*.ts', 'src/**/*.tsx'],
  };
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('removes JavaScript patterns when allowJs is off', () => {
    writeJson(tree, tsconfigPath, { compilerOptions: { allowJs: false } });
    writeJson(tree, libTsconfigPath, libTsconfig);

    removeJsPatterns(tree, projectRoot);

    expect(readJson(tree, libTsconfigPath)).toEqual({
      extends: './tsconfig.json',
      exclude: ['src/**/*.spec.ts', 'src/**/*.test.tsx'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
    });
  });

  it.each([
    ['is on', { allowJs: true }, {}],
    ['is not set', {}, {}],
    ['is turned back on for the library', { allowJs: false }, { compilerOptions: { allowJs: true } }],
  ])('keeps JavaScript patterns when allowJs %s', (_, compilerOptions, libOptions) => {
    writeJson(tree, tsconfigPath, { compilerOptions });
    writeJson(tree, libTsconfigPath, { ...libTsconfig, ...libOptions });

    removeJsPatterns(tree, projectRoot);

    expect(readJson(tree, libTsconfigPath)).toEqual({ ...libTsconfig, ...libOptions });
  });

  it('ignores a missing config', () => {
    writeJson(tree, tsconfigPath, { compilerOptions: { allowJs: false } });

    removeJsPatterns(tree, projectRoot);

    expect(tree.exists(libTsconfigPath)).toBe(false);
  });
});

describe('removeDefaultPluginOptions', () => {
  let tree: Tree;

  const cleanPlugins = (plugins: NxJsonConfiguration['plugins']): NxJsonConfiguration['plugins'] => {
    updateNxJson(tree, { analytics: false, plugins });
    removeDefaultPluginOptions(tree);

    return readNxJson(tree)?.plugins;
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('lists a plugin by name when all its options are defaults', () => {
    expect(
      cleanPlugins([
        { plugin: '@nx/eslint/plugin', options: { targetName: 'lint' } },
        { plugin: '@nx/next/plugin', options: { startTargetName: 'start', devTargetName: 'dev' } },
      ]),
    ).toEqual(['@nx/eslint/plugin', '@nx/next/plugin']);
    expect(readNxJson(tree)?.analytics).toBe(false);
  });

  it('keeps the options that differ from the defaults, and the include and exclude patterns', () => {
    expect(
      cleanPlugins([
        { plugin: '@nx/expo/plugin', options: { startTargetName: 'expo:start', buildTargetName: 'build' } },
        { plugin: '@nx/eslint/plugin', include: ['apps/**'], options: { targetName: 'lint' } },
      ]),
    ).toEqual([
      { plugin: '@nx/expo/plugin', options: { startTargetName: 'expo:start' } },
      { plugin: '@nx/eslint/plugin', include: ['apps/**'] },
    ]);
  });

  it('leaves other plugins and nx.json without plugins untouched', () => {
    const plugins = [
      '@nx/vitest',
      { plugin: '@nx/js/typescript', options: { typecheck: { targetName: 'typecheck' } } },
      { plugin: '@nx/playwright/plugin', options: { ciTargetName: '' } },
    ];

    expect(cleanPlugins(plugins)).toEqual(plugins);

    updateNxJson(tree, { analytics: false });
    removeDefaultPluginOptions(tree);

    expect(readNxJson(tree)).toEqual({ analytics: false });
  });
});
