import { readJson, Tree, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { removeInheritedCompilerOptions } from './config-utils';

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
