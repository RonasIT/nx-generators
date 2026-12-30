import * as fs from 'node:fs';
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { BaseGeneratorType } from '../../enums';
import {
  addDependenciesMock,
  assertFirstLine,
  formatFilesMock,
  generateFilesMock,
  installPackagesTaskMock,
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
    jest.mocked(reactLibGenerator).mockResolvedValue(jest.fn());
  });

  it('awaits the library task and installs packages when run standalone', async () => {
    const calls: Array<string> = [];
    const install = jest.fn(async () => {
      await Promise.resolve();
      calls.push('library');
    });
    jest.mocked(reactLibGenerator).mockResolvedValue(install);
    installPackagesTaskMock.mockImplementation(() => {
      calls.push('install');
    });

    const post = await runStoreGenerator(tree, optionsNext);

    expect(calls).toEqual([]);
    await post();
    expect(calls).toEqual(['library', 'install']);
    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
  });

  it('generates the library with react-lib', async () => {
    await runStoreGenerator(tree, optionsNext);

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: appDirectory,
      scope: 'shared',
      type: 'data-access',
      name: 'store',
    });
  });

  it('replaces index.ts file with content from template', async () => {
    const indexPath = `libs/${appDirectory}/shared/data-access/store/src/index.ts`;

    // Write dummy content to simulate previous file
    tree.write(indexPath, '// old index file');

    await runStoreGenerator(tree, optionsNext);

    // Check that the file was replaced
    const content = tree.read(indexPath, 'utf-8');
    const templatePath = path.join(__dirname, 'next-app/lib-files/shared/data-access/store/src/index.ts.template');
    const templateContent = fs.readFileSync(templatePath, 'utf8');

    const expectedFirstLine = templateContent.split('\n')[0].trim();
    const actualFirstLine = content?.split('\n')[0].trim();

    expect(actualFirstLine).toBe(expectedFirstLine);
  });

  it('generates files from the templates of the app type', async () => {
    await runStoreGenerator(tree, optionsNext);

    expect(generateFilesMock).toHaveBeenCalledTimes(1);
    const [calledTree, calledSourcePath, calledDestPath, calledVars] = generateFilesMock.mock.calls[0];

    expect(calledTree).toBe(tree);
    expect(calledSourcePath).toBe(path.join(__dirname, `${optionsNext.baseGeneratorType}/lib-files`));
    expect(calledDestPath).toBe(`libs/${optionsNext.directory}`);

    expect(calledVars).toEqual({});
  });

  it('adds dependencies', async () => {
    await runStoreGenerator(tree, optionsNext);

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, expect.any(Object), {});
    expect(addDependenciesMock).toHaveBeenCalledTimes(1);
  });

  it('adds dependencies to app package.json if exists', async () => {
    tree.write(`apps/${appDirectory}/package.json`, '{}');
    await runStoreGenerator(tree, optionsNext);

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, expect.any(Object), {}, `apps/${appDirectory}/package.json`);
  });

  it('calls formatFiles once', async () => {
    await runStoreGenerator(tree, optionsNext);
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  const generatorTypes = [BaseGeneratorType.NEXT_APP, BaseGeneratorType.EXPO_APP];

  generatorTypes.forEach((baseGeneratorType) => {
    it(`generates files whose first lines match the templates for baseGeneratorType=${baseGeneratorType}`, async () => {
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
