import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { BaseGeneratorType } from '../../shared/enums';
import * as sharedGenerators from '../../shared/generators';
import {
  addDependenciesMock,
  assertFirstLine,
  confirmMock,
  execSyncMock,
  formatFilesMock,
  generateFilesMock,
  installPackagesTaskMock,
  readJsonMock,
  writeJsonMock,
} from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
import { libTagsGenerator } from '../lib-tags/generator';
import { nextTestsGenerator } from '../next-tests/generator';
import * as nuqsGenerator from '../nuqs';
import { sentryGenerator } from '../sentry/generator';
import { nextAppGenerator } from './generator';

jest.mock('../../shared/generators', () => ({
  ...jest.requireActual('../../shared/generators'),
  runApiClientGenerator: jest.fn(),
  runAuthGenerator: jest.fn(),
  runI18nNextGenerator: jest.fn(),
  runNavigationUtilsGenerator: jest.fn(),
  runStoreGenerator: jest.fn(),
  runFormUtilsGenerator: jest.fn(),
  runMantineGenerator: jest.fn(),
}));

jest.mock('../nuqs', () => ({
  ...jest.requireActual('../nuqs'),
  runNuqsGenerator: jest.fn(),
}));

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
    setEnvironment();
    tree = createTreeWithEmptyWorkspace();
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

  it('installs @nx/next plugin and generates app if app folder does not exist', async () => {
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

  it('skips app generation when the app already exists in the tree', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, optionsBase);

    expect(execSyncMock).not.toHaveBeenCalledWith(expect.stringContaining('npx nx g @nx/next:app'), expect.any(Object));
  });

  it('defaults optional feature flags before rendering templates', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, { name: optionsBase.name, directory: optionsBase.directory });

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'files'),
      `apps/${optionsBase.directory}`,
      expect.objectContaining({
        withStore: false,
        withFormUtils: false,
        withSentry: false,
        withNuqs: false,
        withMantine: false,
      }),
    );
  });

  it('skips api client creation if withApiClient is false', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, { ...optionsBase, withStore: true });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(sharedGenerators.runApiClientGenerator).not.toHaveBeenCalled();
  });

  it('does not prompt for api client or auth in non-interactive mode', async () => {
    setEnvironment({ interactive: false });

    await nextAppGenerator(tree, { ...optionsBase, withStore: true });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(sharedGenerators.runApiClientGenerator).not.toHaveBeenCalled();
    expect(sharedGenerators.runAuthGenerator).not.toHaveBeenCalled();
  });

  it('creates api client when withApiClient is true without prompting', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, { ...optionsBase, withStore: true, withApiClient: true });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(sharedGenerators.runApiClientGenerator).toHaveBeenCalledWith(tree, {
      ...optionsBase,
      withStore: true,
      withApiClient: true,
      type: BaseGeneratorType.NEXT_APP,
    });
  });

  it('runs auth generator before mantine when withAuth is true', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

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

  it('deletes files and updates tsconfig include', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, optionsBase);

    const appRoot = `apps/${optionsBase.directory}`;

    expect(tree.delete).toHaveBeenCalledWith(`${appRoot}/public/.gitkeep`);
    expect(tree.delete).toHaveBeenCalledWith(`${appRoot}/app/api`);
    expect(tree.delete).toHaveBeenCalledWith(`${appRoot}/app/page.tsx`);

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      `${appRoot}/tsconfig.json`,
      expect.objectContaining({
        include: expect.arrayContaining(['.next/types/**/*.ts']),
      }),
    );
  });

  it('drops the default forceConsistentCasingInFileNames from the app tsconfig and keeps the other options', async () => {
    const tsconfigPath = `apps/${optionsBase.directory}/tsconfig.json`;

    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');
    readJsonMock.mockImplementation((tree, filePath) => JSON.parse(tree.read(filePath, 'utf-8') ?? '{}'));
    tree.write(
      tsconfigPath,
      JSON.stringify({ compilerOptions: { forceConsistentCasingInFileNames: true, incremental: true }, include: [] }),
    );

    await nextAppGenerator(tree, optionsBase);

    expect(writeJsonMock).toHaveBeenCalledWith(
      tree,
      tsconfigPath,
      expect.objectContaining({ compilerOptions: { incremental: true } }),
    );
  });

  it('generates files, adds dependencies, and runs formatFiles', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, optionsBase);

    expect(generateFilesMock).toHaveBeenCalled();
    expect(addDependenciesMock).toHaveBeenCalled();
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  it('disables Next.js managed agent files in generated next.config.js', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, optionsBase);

    const nextConfig = tree.read(`apps/${optionsBase.directory}/next.config.js`, 'utf-8');

    expect(nextConfig).toContain('agentRules: false');
  });

  it('installs packages and runs ESLint in the callback', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    const post = await nextAppGenerator(tree, optionsBase);
    post?.();

    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
    expect(execSyncMock).toHaveBeenLastCalledWith('npx eslint ./ --fix', { stdio: 'inherit' });
  });

  it('sets up Sentry and checks the tags before the files are written', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, { ...optionsBase, withSentry: true });

    expect(sentryGenerator).toHaveBeenCalledWith(tree, { directory: `apps/${optionsBase.directory}` });
    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [sentryOrder] = jest.mocked(sentryGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(sentryOrder).toBeLessThan(libTagsOrder);
  });

  it('lints and formats with Oxlint and Oxfmt in Oxlint workspaces', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');
    tree.write('oxlint.config.mts', 'export default {};');

    const post = await nextAppGenerator(tree, optionsBase);
    post();

    expect(execSyncMock).toHaveBeenLastCalledWith(
      'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .',
      { stdio: 'inherit' },
    );
  });

  it('generates files whose first lines match the templates', async () => {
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

  it('calls all shared generators when all features are enabled', async () => {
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

    expect(sharedGenerators.runI18nNextGenerator).toHaveBeenCalledWith(tree, options);

    expect(sharedGenerators.runNavigationUtilsGenerator).toHaveBeenCalledWith(tree, {
      appDirectory: options.directory,
    });

    expect(sharedGenerators.runStoreGenerator).toHaveBeenCalledWith(
      tree,
      expect.objectContaining({
        ...options,
        baseGeneratorType: BaseGeneratorType.NEXT_APP,
      }),
    );

    expect(sharedGenerators.runApiClientGenerator).toHaveBeenCalledWith(tree, {
      ...options,
      type: BaseGeneratorType.NEXT_APP,
    });

    expect(sharedGenerators.runFormUtilsGenerator).toHaveBeenCalledWith(tree, options);

    expect(nuqsGenerator.runNuqsGenerator).toHaveBeenCalledWith(tree, { directory: options.directory });

    expect(sharedGenerators.runMantineGenerator).toHaveBeenCalledWith(tree, {
      directory: options.directory,
      withFormComponents: true, // because withFormUtils: true
    });
    expect(nextTestsGenerator).toHaveBeenCalledWith(tree, { directory: options.directory });
    expect(jest.mocked(nextTestsGenerator).mock.invocationCallOrder[0]).toBeGreaterThan(
      jest.mocked(sharedGenerators.runMantineGenerator).mock.invocationCallOrder[0],
    );
  });

  it('does not run nuqs generator when withNuqs is false', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, optionsBase);

    expect(nuqsGenerator.runNuqsGenerator).not.toHaveBeenCalled();
  });

  it('does not run mantine generator when withMantine is false', async () => {
    tree.write(`apps/${optionsBase.directory}/package.json`, '{}');

    await nextAppGenerator(tree, optionsBase);

    expect(sharedGenerators.runMantineGenerator).not.toHaveBeenCalled();
  });

  it('disables no-raw-text rule for the generated app and its libs', async () => {
    tree.write('apps/admin/package.json', '{}');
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
