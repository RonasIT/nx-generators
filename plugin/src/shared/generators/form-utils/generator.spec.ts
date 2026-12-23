/// <reference types="jest" />
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { assertFirstLine, addDependenciesMock, formatFilesMock, installPackagesTaskMock } from '../../tests-utils';
import { runFormUtilsGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runFormUtilsGenerator', () => {
  let tree: devkit.Tree;

  const templatesDir = path.join(__dirname, 'lib-files');
  const targetDir = 'libs/myapp';
  const indexFilePath = 'libs/myapp/shared/utils/form/src/index.ts';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    // Create dummy index.ts file that will be overwritten by generator
    tree.write(indexFilePath, 'export {};');
  });

  it('should run the form utils generator and update files correctly', async () => {
    const options = {
      directory: 'myapp',
    };

    await runFormUtilsGenerator(tree, options);

    // Verify the library is generated
    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: options.directory,
      scope: 'shared',
      type: 'utils',
      name: 'form',
    });

    expect(formatFilesMock).toHaveBeenCalledWith(tree);

    assertFirstLine(templatesDir, targetDir, tree);
  });

  it('should add the form dependencies to package.json', async () => {
    const options = {
      directory: 'myapp',
    };

    await runFormUtilsGenerator(tree, options);

    expect(addDependenciesMock).toHaveBeenCalledWith(expect.anything(), dependencies.form, {});
  });

  it('should return a callback that installs packages', async () => {
    const options = {
      directory: 'myapp',
    };

    const callback = await runFormUtilsGenerator(tree, options);
    callback();

    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
  });
});
