import { addProjectConfiguration, readJson, Tree, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { libTagsGenerator } from '../lib-tags/generator';
import { libMoveGenerator } from './generator';

jest.mock('../lib-tags/generator', () => ({ libTagsGenerator: jest.fn() }));

describe('libMoveGenerator integration', () => {
  const projectName = 'app-scope-type-old-lib';
  const oldRoot = 'libs/app/scope/type/old-lib';
  const newRoot = 'libs/shared/utils/new-lib';

  const createTree = (workspaces: Array<string>): Tree => {
    const tree = createTreeWithEmptyWorkspace({ formatter: 'none' });

    writeJson(tree, 'package.json', {
      name: '@proj/source',
      dependencies: {},
      devDependencies: {},
      workspaces,
    });
    writeJson(tree, 'tsconfig.base.json', {
      compilerOptions: {
        paths: {
          '@proj/app/scope/type/old-lib': [`${oldRoot}/src/index.ts`],
        },
      },
    });
    addProjectConfiguration(tree, projectName, {
      root: oldRoot,
      sourceRoot: `${oldRoot}/src`,
      projectType: 'library',
      tags: [],
    });
    tree.write(`${oldRoot}/src/index.ts`, 'export const value = 1;\n');

    return tree;
  };

  it('returns undefined when the destination is already covered by package manager workspaces', async () => {
    const tree = createTree(['libs/**']);

    const task = await libMoveGenerator(tree, {
      srcLibName: projectName,
      app: 'shared',
      type: 'utils',
      name: 'new-lib',
    });

    expect(task).toBeUndefined();
    expect(tree.exists(`${newRoot}/src/index.ts`)).toBe(true);
    expect(readJson(tree, `${newRoot}/project.json`).name).toBe('shared-utils-new-lib');
    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });
  });

  it('returns the install callback when the destination is added to package manager workspaces', async () => {
    const tree = createTree([oldRoot]);

    const task = await libMoveGenerator(tree, {
      srcLibName: projectName,
      app: 'shared',
      type: 'utils',
      name: 'new-lib',
    });

    expect(typeof task).toBe('function');
    expect(tree.exists(`${newRoot}/src/index.ts`)).toBe(true);
    expect(readJson(tree, 'package.json').workspaces).toContain(newRoot);
  });
});
