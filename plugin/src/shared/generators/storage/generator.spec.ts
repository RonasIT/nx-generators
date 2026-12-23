/// <reference types="jest" />
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { assertFirstLine, formatFilesMock, generateFilesMock, readJsonMock } from '../../tests-utils';
import { runStorageGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runStorageGenerator', () => {
  let tree: devkit.Tree;
  const options = { name: 'my-storage', directory: 'myapp' };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    readJsonMock.mockImplementation((_tree, path) => {
      if (path === 'package.json') {
        return { name: '@org/myapp' };
      }

      return {};
    });
  });

  it('should generate the library with react-lib', async () => {
    await runStorageGenerator(tree, options);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: options.directory,
      scope: 'shared',
      type: 'data-access',
      name: 'storage',
    });
  });

  it('should generate files with correct parameters and verify generated content', async () => {
    await runStorageGenerator(tree, options);

    expect(generateFilesMock).toHaveBeenCalledTimes(1);
    const [calledTree, calledSourcePath, calledDestPath, calledVars] = generateFilesMock.mock.calls[0];

    expect(calledTree).toBe(tree);
    expect(calledSourcePath).toBe(path.join(__dirname, 'lib-files'));
    expect(calledDestPath).toBe(`libs/${options.directory}`);

    expect(calledVars).toMatchObject({
      name: options.name,
      directory: options.directory,
      formatName: expect.any(Function),
      formatAppIdentifier: expect.any(Function),
      libPath: expect.any(String),
    });

    assertFirstLine(calledSourcePath, calledDestPath, tree);
  });

  it('should call formatFiles once', async () => {
    await runStorageGenerator(tree, options);

    expect(formatFilesMock).toHaveBeenCalledTimes(1);
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });
});
