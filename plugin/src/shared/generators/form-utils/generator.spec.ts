import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { assertFirstLine, addDependenciesMock, installPackagesTaskMock } from '../../tests-utils';
import { runFormUtilsGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runFormUtilsGenerator', () => {
  let tree: devkit.Tree;

  const templatesDir = path.join(__dirname, 'lib-files');
  const targetDir = 'libs/myapp';
  const indexFilePath = 'libs/myapp/shared/utils/form/src/index.ts';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    jest.mocked(reactLibGenerator).mockResolvedValue(jest.fn());

    // Create dummy index.ts file that will be overwritten by generator
    tree.write(indexFilePath, 'export {};');
  });

  it('generates the form library with files from the templates', async () => {
    const options = {
      directory: 'myapp',
    };

    await runFormUtilsGenerator(tree, options);

    // Verify the library is generated
    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: options.directory,
      scope: 'shared',
      type: 'utils',
      name: 'form',
    });

    assertFirstLine(templatesDir, targetDir, tree);
  });

  it('adds the form dependencies to package.json', async () => {
    const options = {
      directory: 'myapp',
    };

    await runFormUtilsGenerator(tree, options);

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, dependencies.form, {});
  });

  it('returns a callback that installs packages', async () => {
    const options = {
      directory: 'myapp',
    };

    const callback = await runFormUtilsGenerator(tree, options);
    await callback();

    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
  });
});
