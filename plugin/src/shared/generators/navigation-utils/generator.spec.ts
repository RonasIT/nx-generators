/// <reference types="jest" />
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { assertFirstLine, generateFilesMock } from '../../tests-utils';
import * as utils from '../../utils';
import { runNavigationUtilsGenerator } from './generator';

jest.mock('../../utils', () => ({
  ...jest.requireActual('../../utils'),
  appendFileContent: jest.fn(),
}));

const appendFileContentMock = jest.mocked(utils.appendFileContent);

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runNavigationUtilsGenerator', () => {
  let tree: devkit.Tree;
  const libsPath = 'libs/myapp';
  const navigationLibFiles = 'navigation-lib-files';
  const indexFilePath = 'libs/myapp/shared/utils/navigation/src/index.ts';
  const appDirectory = 'myapp';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    // Create dummy index.ts file that should be overwritten
    tree.write(indexFilePath, 'export {};');
  });

  it('should return the callback that installs the packages of the library', async () => {
    const install = jest.fn();
    jest.mocked(reactLibGenerator).mockResolvedValue(install);

    expect(await runNavigationUtilsGenerator(tree, { appDirectory })).toBe(install);
  });

  it('should run react-lib generation and generate common files', async () => {
    await runNavigationUtilsGenerator(tree, { appDirectory });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: appDirectory,
      scope: 'shared',
      type: 'utils',
      name: 'navigation',
    });

    expect(generateFilesMock).toHaveBeenCalledWith(tree, path.join(__dirname, `/${navigationLibFiles}`), libsPath, {});
    expect(appendFileContentMock).not.toHaveBeenCalled();
  });

  it('should validate first lines of generated files against templates', async () => {
    await runNavigationUtilsGenerator(tree, { appDirectory });

    assertFirstLine(path.join(__dirname, navigationLibFiles), libsPath, tree);
  });
});
