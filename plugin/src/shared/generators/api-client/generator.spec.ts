/// <reference types="jest" />
import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { BaseGeneratorType } from '../../enums';
import {
  addDependenciesMock,
  assertFirstLine,
  existsSyncMock,
  formatFilesMock,
  generateFilesMock,
} from '../../tests-utils';
import { runApiClientGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runApiClientGenerator', () => {
  let tree: any;
  let fileMap: Record<string, string>;
  const appName = 'my-app';
  const deps = dependencies['api-client'];

  beforeEach(() => {
    fileMap = {};
    tree = createTreeWithEmptyWorkspace();

    tree.write = jest.fn((filePath: string, content: string) => {
      fileMap[filePath.replace(/\\/g, '/')] = content;
    });

    tree.read = jest.fn((filePath: string, encoding?: BufferEncoding) => {
      const content = fileMap[filePath.replace(/\\/g, '/')];

      if (!content) {
        return null;
      }

      return encoding ? content : Buffer.from(content);
    });

    tree.exists = jest.fn((filePath: string) => {
      const normalized = filePath.replace(/\\/g, '/');

      return Object.prototype.hasOwnProperty.call(fileMap, normalized);
    });

    tree.delete = jest.fn();
  });

  it('should generate the react-lib and delete index.ts', async () => {
    existsSyncMock.mockReturnValue(true);
    const appLibs = `libs/${appName}`;

    await runApiClientGenerator(tree, { name: appName, directory: appName, type: BaseGeneratorType.EXPO_APP });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: appName,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, '/lib-files'),
      appLibs,
      expect.objectContaining({
        name: appName,
        libPath: `@proj/${appName}`,
      }),
    );

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, deps, {});
    expect(addDependenciesMock).toHaveBeenCalledWith(tree, deps, {}, `apps/${appName}/package.json`);

    expect(formatFilesMock).toHaveBeenCalledWith(tree);

    assertFirstLine(path.join(__dirname, 'lib-files'), appLibs, tree, {
      placeholders: {
        libPath: `@proj/${appName}`,
        name: appName,
      },
    });
  });

  it('should not add app package.json dependencies if package.json does not exist', async () => {
    existsSyncMock.mockReturnValue(false);

    await runApiClientGenerator(tree, { name: 'test', directory: appName, type: BaseGeneratorType.EXPO_APP });

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, deps, {});
    expect(addDependenciesMock).not.toHaveBeenCalledWith(tree, deps, {}, expect.any(String));
  });
});
