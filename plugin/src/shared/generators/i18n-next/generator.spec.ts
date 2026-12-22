/// <reference types="jest" />
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { assertFirstLine, formatFilesMock, readJsonMock } from '../../tests-utils';
import { runI18nNextGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runI18nNextGenerator', () => {
  let tree: devkit.Tree;

  const templatesDir = path.join(__dirname, 'lib-files');
  const targetDir = 'libs/myapp';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    readJsonMock.mockImplementation((_treeParam, pathParam) => {
      if (pathParam === 'package.json') {
        return { name: '@org/myapp' };
      }

      return {};
    });
  });

  it('should run the i18n-next generator and update files correctly', async () => {
    const options = {
      directory: 'myapp',
      name: 'myapp',
    };

    await runI18nNextGenerator(tree, options);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: 'myapp',
      scope: 'shared',
      type: 'utils',
      name: 'i18n',
      withComponent: false,
    });

    expect(formatFilesMock).toHaveBeenCalledWith(tree);

    assertFirstLine(templatesDir, targetDir, tree);
  });
});
