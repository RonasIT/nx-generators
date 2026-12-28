/// <reference types="jest" />
import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { assertFirstLine, formatFilesMock, generateFilesMock, readJsonMock } from '../../tests-utils';
import { runAppEnvGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runAppEnvGenerator', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    tree.write('libs/myapp/shared/utils/app-env/src/index.ts', 'export {}');
    tree.write('package.json', JSON.stringify({ name: '@proj/workspace' }, null, 2));

    readJsonMock.mockImplementation((_tree, path) => {
      if (path === 'package.json') {
        return { name: '@proj/workspace' };
      }

      return {};
    });
  });

  it('generates the app-env library with files from the templates', async () => {
    const appName = 'myapp';
    const destDir = 'libs/myapp';
    const options = {
      name: appName,
      directory: appName,
    };

    await runAppEnvGenerator(tree, options);

    // Check the library is generated
    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: appName,
      scope: 'shared',
      type: 'utils',
      name: 'app-env',
    });

    // Check generateFiles called with correct arguments
    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'lib-files'),
      destDir,
      expect.objectContaining({
        name: appName,
        directory: appName,
        libPath: `@proj/${appName}`,
        formatName: expect.any(Function),
        formatAppIdentifier: expect.any(Function),
      }),
    );

    const templateDir = path.join(__dirname, 'lib-files');
    assertFirstLine(templateDir, destDir, tree, {
      placeholders: {
        name: appName,
        directory: appName,
        libPath: `@proj/${appName}`,
        appType: 'EXPO',
      },
    });

    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });
});
