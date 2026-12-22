/// <reference types="jest" />
import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { BaseGeneratorType } from '../../shared/enums';
import * as sharedGenerators from '../../shared/generators';
import {
  addDependenciesMock,
  assertFirstLine,
  confirmMock,
  execSyncMock,
  existsSyncMock,
  formatFilesMock,
  generateFilesMock,
  installPackagesTaskMock,
  readJsonMock,
  writeJsonMock,
} from '../../shared/tests-utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { nextTestsGenerator } from '../next-tests/generator';
import * as nuqsGenerator from '../nuqs';
import { sentryGenerator } from '../sentry/generator';
import { nextAppGenerator } from './generator';

jest.mock('../../shared/generators', () => {
  const actual = jest.requireActual('../../shared/generators');

  return {
    ...actual,
    runApiClientGenerator: jest.fn(),
    runAuthGenerator: jest.fn(),
    runI18nNextGenerator: jest.fn(),
    runNavigationUtilsGenerator: jest.fn(),
    runStoreGenerator: jest.fn(),
    runFormUtilsGenerator: jest.fn(),
    runMantineGenerator: jest.fn(),
  };
});

jest.mock('../nuqs', () => {
  const actual = jest.requireActual('../nuqs');

  return {
    ...actual,
    runNuqsGenerator: jest.fn(),
  };
});

jest.mock('../lib-tags/generator', () => ({ libTagsGenerator: jest.fn() }));
jest.mock('../sentry/generator', () => ({ sentryGenerator: jest.fn() }));
jest.mock('../next-tests/generator', () => ({ nextTestsGenerator: jest.fn() }));

describe('nextAppGenerator with file content checks', () => {
  let tree: any;

  const optionsBase = {
    name: 'testapp',
    directory: 'web',
    withStore: false,
    withApiClient: false,
    withFormUtils: false,
    withSentry: false,
    withNuqs: false,
    withMantine: false,
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    jest.spyOn(tree, 'write');
    jest.spyOn(tree, 'delete');
    tree.write(
      'eslint.constraints.json',
      JSON.stringify(
        [
          { sourceTag: 'app:shared', onlyDependOnLibsWithTags: ['app:shared'] },
          { sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] },
        ],
        null,
        2,
      ),
    );
    readJsonMock.mockImplementation((tree, filePath) => {
      if (filePath.endsWith('eslint.constraints.json')) {
        const content = tree.read(filePath, 'utf-8');

        return content ? JSON.parse(content) : [];
      }

      if (filePath.endsWith('tsconfig.json')) {
        return { include: [] };
      }

      return {};
    });
  });

  it('should install @nx/next plugin and generate app if app folder does not exist', async () => {
    existsSyncMock.mockReturnValue(false);
    confirmMock.mockResolvedValue(true);

    await nextAppGenerator(tree, optionsBase);

    const tags = `app:${optionsBase.directory}, type:app`;
    const expectedCommand =
      `npx nx g @nx/next:app ${optionsBase.name} ` +
      `--directory=apps/${optionsBase.directory} ` +
      `--tags="${tags}" ` +
      `--linter=none --appDir=true --style=scss --src=false ` +
      `--unitTestRunner=none --e2eTestRunner=none`;

    expect(execSyncMock).toHaveBeenCalledWith(expectedCommand, { stdio: 'inherit' });
    expect(sharedGenerators.runI18nNextGenerator).toHaveBeenCalled();
    expect(sharedGenerators.runNavigationUtilsGenerator).toHaveBeenCalled();
  });

  it('should skip api client creation if withApiClient is false', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, { ...optionsBase, withStore: true, withApiClient: false });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(sharedGenerators.runApiClientGenerator).not.toHaveBeenCalled();
  });

  it('should create api client when withApiClient is true without prompting', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, { ...optionsBase, withStore: true, withApiClient: true });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(sharedGenerators.runApiClientGenerator).toHaveBeenCalledWith(expect.anything(), {
      ...optionsBase,
      withStore: true,
      withApiClient: true,
      type: BaseGeneratorType.NEXT_APP,
    });
  });

  it('should run auth generator before mantine when withAuth is true', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, {
      ...optionsBase,
      withStore: true,
      withApiClient: true,
      withAuth: true,
      withMantine: true,
    });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(sharedGenerators.runAuthGenerator).toHaveBeenCalledWith(tree, {
      directory: optionsBase.directory,
      type: BaseGeneratorType.NEXT_APP,
    });

    const [authOrder] = jest.mocked(sharedGenerators.runAuthGenerator).mock.invocationCallOrder;
    const [mantineOrder] = jest.mocked(sharedGenerators.runMantineGenerator).mock.invocationCallOrder;
    expect(authOrder).toBeLessThan(mantineOrder);
  });

  it('should delete files and update tsconfig include', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, optionsBase);

    const appRoot = `apps/${optionsBase.directory}`;

    expect(tree.delete).toHaveBeenCalledWith(`${appRoot}/public/.gitkeep`);
    expect(tree.delete).toHaveBeenCalledWith(`${appRoot}/app/api`);
    expect(tree.delete).toHaveBeenCalledWith(`${appRoot}/app/page.tsx`);

    expect(writeJsonMock).toHaveBeenCalledWith(
      expect.anything(),
      `${appRoot}/tsconfig.json`,
      expect.objectContaining({
        include: expect.arrayContaining(['.next/types/**/*.ts']),
      }),
    );
  });

  it('should generate files, add dependencies, and run formatFiles', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, optionsBase);

    expect(generateFilesMock).toHaveBeenCalled();
    expect(addDependenciesMock).toHaveBeenCalled();
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  it('should disable Next.js managed agent files in generated next.config.js', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, optionsBase);

    const nextConfig = tree.read(`apps/${optionsBase.directory}/next.config.js`, 'utf-8');

    expect(nextConfig).toContain('agentRules: false');
  });

  it('should run post install tasks correctly', async () => {
    existsSyncMock.mockReturnValue(true);

    const post = await nextAppGenerator(tree, optionsBase);
    post?.();

    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
    expect(execSyncMock).toHaveBeenLastCalledWith('npx eslint ./ --fix', { stdio: 'inherit' });
  });

  it('should set up Sentry and check the tags before the files are written', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, { ...optionsBase, withSentry: true });

    expect(sentryGenerator).toHaveBeenCalledWith(tree, { directory: `apps/${optionsBase.directory}` });
    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [sentryOrder] = jest.mocked(sentryGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(sentryOrder).toBeLessThan(libTagsOrder);
  });

  it('should lint and format in Oxlint workspaces', async () => {
    existsSyncMock.mockReturnValue(true);
    tree.write('oxlint.config.mts', 'export default {};');

    const post = await nextAppGenerator(tree, optionsBase);
    post();

    expect(execSyncMock).toHaveBeenLastCalledWith(
      'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .',
      { stdio: 'inherit' },
    );
  });

  it('should generate files and validate their first line against templates', async () => {
    await nextAppGenerator(tree, {
      name: optionsBase.name,
      directory: optionsBase.directory,
      withStore: false,
      withApiClient: false,
      withFormUtils: false,
      withSentry: false,
      withNuqs: false,
      withMantine: false,
    });

    const templatesDir = path.join(__dirname, 'files');
    const targetRoot = `apps/${optionsBase.directory}`;

    assertFirstLine(templatesDir, targetRoot, tree, {
      ignoreFiles: ['providers.tsx.template'],
      placeholders: {
        libPath: `@proj/${optionsBase.directory}`,
      },
    });
  });

  it('should call all shared generators with correct arguments when all features enabled', async () => {
    existsSyncMock.mockReturnValue(false);
    confirmMock.mockResolvedValue(true); // for api client prompt

    const options = {
      name: 'testapp',
      directory: 'web',
      withStore: true,
      withApiClient: undefined, // triggers prompt
      withFormUtils: true,
      withSentry: true,
      withNuqs: true,
      withMantine: true,
    };

    await nextAppGenerator(tree, options);

    // Check that runI18nNextGenerator is called with tree + options
    expect(sharedGenerators.runI18nNextGenerator).toHaveBeenCalledWith(expect.anything(), options);

    // Check that runNavigationUtilsGenerator is called with correct appDirectory
    expect(sharedGenerators.runNavigationUtilsGenerator).toHaveBeenCalledWith(expect.anything(), {
      appDirectory: options.directory,
    });

    // Check runStoreGenerator called with extended options (only if withStore)
    expect(sharedGenerators.runStoreGenerator).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        ...options,
        baseGeneratorType: BaseGeneratorType.NEXT_APP,
      }),
    );

    // Confirm runApiClientGenerator called (prompt triggered)
    expect(sharedGenerators.runApiClientGenerator).toHaveBeenCalledWith(expect.anything(), {
      ...options,
      type: BaseGeneratorType.NEXT_APP,
    });

    // Confirm runFormUtilsGenerator called (because withFormUtils: true)
    expect(sharedGenerators.runFormUtilsGenerator).toHaveBeenCalledWith(expect.anything(), options);

    // Confirm runNuqsGenerator called (because withNuqs: true)
    expect(nuqsGenerator.runNuqsGenerator).toHaveBeenCalledWith(expect.anything(), { directory: options.directory });

    // Confirm runMantineGenerator called (because withMantine: true), with form components enabled (because withFormUtils: true)
    expect(sharedGenerators.runMantineGenerator).toHaveBeenCalledWith(expect.anything(), {
      directory: options.directory,
      withFormComponents: true,
    });
    expect(nextTestsGenerator).toHaveBeenCalledWith(tree, { directory: options.directory });
    expect(jest.mocked(nextTestsGenerator).mock.invocationCallOrder[0]).toBeGreaterThan(
      jest.mocked(sharedGenerators.runMantineGenerator).mock.invocationCallOrder[0],
    );
  });

  it('should not run nuqs generator when withNuqs is false', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, optionsBase);

    expect(nuqsGenerator.runNuqsGenerator).not.toHaveBeenCalled();
  });

  it('should not run mantine generator when withMantine is false', async () => {
    existsSyncMock.mockReturnValue(true);

    await nextAppGenerator(tree, optionsBase);

    expect(sharedGenerators.runMantineGenerator).not.toHaveBeenCalled();
  });

  it('should disable no-raw-text rule for the generated app and its libs', async () => {
    existsSyncMock.mockReturnValue(true);
    tree.write('.eslint.ronasit.cjs', 'module.exports = [{}];\n');

    await nextAppGenerator(tree, { ...optionsBase, directory: 'admin' });
    await nextAppGenerator(tree, { ...optionsBase, directory: 'admin' });

    const eslintConfig = tree.read('.eslint.ronasit.cjs', 'utf-8') as string;

    expect(eslintConfig).toContain("'apps/admin/**/*.{ts,tsx}'");
    expect(eslintConfig).toContain("'libs/admin/**/*.{ts,tsx}'");
    expect(eslintConfig).toContain("'react-native/no-raw-text': 'off'");
    expect(eslintConfig.match(/apps\/admin/g)).toHaveLength(1);
  });
});
