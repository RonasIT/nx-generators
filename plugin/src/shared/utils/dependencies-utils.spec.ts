import { readJson, Tree, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { addRootAndAppDependencies } from './dependencies-utils';

describe('addRootAndAppDependencies', () => {
  const appRoot = 'apps/mobile';
  const appPackagePath = `${appRoot}/package.json`;
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('adds the packages to the root and app package.json', () => {
    writeJson(tree, appPackagePath, { name: 'mobile' });

    addRootAndAppDependencies(tree, appRoot, { axios: '1.0.0' }, { jest: '30.0.0' });

    for (const packagePath of ['package.json', appPackagePath]) {
      expect(readJson(tree, packagePath)).toMatchObject({
        dependencies: { axios: '1.0.0' },
        devDependencies: { jest: '30.0.0' },
      });
    }
  });

  it('adds the packages only to the root package.json when the app has none', () => {
    addRootAndAppDependencies(tree, appRoot, { axios: '1.0.0' });

    expect(readJson(tree, 'package.json').dependencies).toEqual({ axios: '1.0.0' });
    expect(tree.exists(appPackagePath)).toBe(false);
  });
});
