/// <reference types="jest" />
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import {
  addDependenciesMock,
  assertFirstLine,
  existsSyncMock,
  formatFilesMock,
  generateFilesMock,
  readJsonMock,
} from '../../tests-utils';
import * as configUtils from '../../utils/config-utils';
import { runRNStylesGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runRNStylesGenerator', () => {
  let tree: devkit.Tree;
  const options = {
    name: 'my-styles',
    directory: 'myapp',
  };
  const stylesDependencies = dependencies['rn-styles'];

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    tree.write('libs/myapp/shared/ui/styles/src/index.ts', 'export {};');

    readJsonMock.mockImplementation((_tree, path) => {
      if (path === 'package.json') {
        return { name: '@org/myapp' };
      }

      return {};
    });
  });

  it('generates the library with files from the templates and adds dependencies', async () => {
    existsSyncMock.mockReturnValue(true);
    await runRNStylesGenerator(tree, options);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: 'myapp',
      scope: 'shared',
      type: 'ui',
      name: 'styles',
      withComponent: false,
    });

    expect(generateFilesMock).toHaveBeenCalled();

    const templateDir = path.join(__dirname, 'lib-files');
    const targetDir = `libs/${options.directory}`;
    assertFirstLine(templateDir, targetDir, tree, {
      ignoreFiles: ['*.ttf'],
    });

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, stylesDependencies, {});
    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      stylesDependencies,
      {},
      `apps/${options.directory}/package.json`,
    );
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  it('removes the jsx option from the library, as it has no components', async () => {
    const removeJsxOption = jest.spyOn(configUtils, 'removeJsxOption');

    await runRNStylesGenerator(tree, options);

    expect(removeJsxOption).toHaveBeenCalledWith(tree, 'libs/myapp/shared/ui/styles/tsconfig.json');
  });

  it('skips app package dependency if package.json missing', async () => {
    existsSyncMock.mockReturnValue(false);
    await runRNStylesGenerator(tree, options);

    expect(addDependenciesMock).toHaveBeenCalledTimes(1);
    expect(addDependenciesMock).toHaveBeenCalledWith(tree, stylesDependencies, {});
  });
});
