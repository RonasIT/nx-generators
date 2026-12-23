/// <reference types="jest" />
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { BaseGeneratorType } from '../../enums';
import {
  addDependenciesMock,
  assertFirstLine,
  existsSyncMock,
  formatFilesMock,
  generateFilesMock,
  readJsonMock,
} from '../../tests-utils';
import { runStoreGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runStoreGenerator', () => {
  let tree: devkit.Tree;
  const appDirectory = 'myapp';
  const optionsNext = {
    directory: appDirectory,
    baseGeneratorType: BaseGeneratorType.NEXT_APP,
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    readJsonMock.mockImplementation((_tree, path) => {
      if (path === 'package.json') {
        return { name: '@org/myapp' }; // mocked name for getImportPathPrefix
      }

      return {};
    });
  });

  it('should return the callback that installs the packages of the library', async () => {
    const install = jest.fn();
    jest.mocked(reactLibGenerator).mockResolvedValue(install);

    expect(await runStoreGenerator(tree, optionsNext)).toBe(install);
  });

  it('should generate the library with react-lib', async () => {
    await runStoreGenerator(tree, optionsNext);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: appDirectory,
      scope: 'shared',
      type: 'data-access',
      name: 'store',
    });
  });

  it('should replace index.ts file with content from template', async () => {
    const indexPath = `libs/${appDirectory}/shared/data-access/store/src/index.ts`;

    // Write dummy content to simulate previous file
    tree.write(indexPath, '// old index file');
    expect(tree.exists(indexPath)).toBe(true);

    await runStoreGenerator(tree, optionsNext);

    // Check that the file was replaced (exists + has expected content)
    expect(tree.exists(indexPath)).toBe(true);

    const content = tree.read(indexPath, 'utf-8');
    const templatePath = path.join(__dirname, 'next-app/lib-files/shared/data-access/store/src/index.ts.template');
    const templateContent = fs.readFileSync(templatePath, 'utf8');

    const expectedFirstLine = templateContent.split('\n')[0].trim();
    const actualFirstLine = content?.split('\n')[0].trim();

    expect(actualFirstLine).toBe(expectedFirstLine);
  });

  it('should call generateFiles with correct arguments', async () => {
    await runStoreGenerator(tree, optionsNext);

    expect(generateFilesMock).toHaveBeenCalledTimes(1);
    const [calledTree, calledSourcePath, calledDestPath, calledVars] = generateFilesMock.mock.calls[0];

    expect(calledTree).toBe(tree);
    expect(calledSourcePath).toBe(path.join(__dirname, `${optionsNext.baseGeneratorType}/lib-files`));
    expect(calledDestPath).toBe(`libs/${optionsNext.directory}`);

    expect(calledVars).toMatchObject({
      directory: optionsNext.directory,
      baseGeneratorType: optionsNext.baseGeneratorType,
      formatName: expect.any(Function),
      formatAppIdentifier: expect.any(Function),
      libPath: expect.any(String),
    });
  });

  it('should add dependencies', async () => {
    existsSyncMock.mockReturnValue(false);
    await runStoreGenerator(tree, optionsNext);

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, expect.any(Object), {});
    expect(addDependenciesMock).toHaveBeenCalledTimes(1);
  });

  it('should add dependencies to app package.json if exists', async () => {
    existsSyncMock.mockReturnValue(true);
    await runStoreGenerator(tree, optionsNext);

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, expect.any(Object), {}, `apps/${appDirectory}/package.json`);
  });

  it('should call formatFiles once', async () => {
    await runStoreGenerator(tree, optionsNext);
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  const generatorTypes = [BaseGeneratorType.NEXT_APP, BaseGeneratorType.EXPO_APP];

  generatorTypes.forEach((baseGeneratorType) => {
    it(`should match first lines of generated files with templates for baseGeneratorType=${baseGeneratorType}`, async () => {
      const options = {
        directory: appDirectory,
        baseGeneratorType,
      };

      await runStoreGenerator(tree, options);

      const templateDir = path.join(__dirname, baseGeneratorType, 'lib-files');
      const destDir = `libs/${options.directory}`;

      assertFirstLine(templateDir, destDir, tree);
    });
  });
});
