import * as path from 'node:path';
import { NX_VERSION, Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { BaseGeneratorType } from '../../shared/enums';
import { runAuthGenerator } from '../../shared/generators/auth';
import {
  readJsonMock,
  confirmMock,
  assertFirstLine,
  execSyncMock,
  ensurePackageMock,
  installPackagesTaskMock,
  generateFilesMock,
} from '../../shared/tests-utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { reactLibGenerator } from '../react-lib/generator';
import { sentryGenerator } from '../sentry/generator';
import expoAppGenerator from './generator';

jest.mock('../../shared/generators/auth', () => ({ runAuthGenerator: jest.fn() }));
jest.mock('../lib-tags/generator', () => ({ libTagsGenerator: jest.fn() }));
jest.mock('../sentry/generator', () => ({ sentryGenerator: jest.fn() }));
jest.mock('../react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

const appName = 'myapp';
const directory = 'mobile';

describe('expoAppGenerator integration with file content checks', () => {
  let tree: Tree;

  const expoApplicationGenerator = jest.fn();

  beforeEach(() => {
    ensurePackageMock.mockReturnValue({ expoApplicationGenerator });
    expoApplicationGenerator.mockResolvedValue(jest.fn());
    jest.mocked(reactLibGenerator).mockResolvedValue(jest.fn());
    jest.mocked(runAuthGenerator).mockResolvedValue(jest.fn());
    jest.mocked(sentryGenerator).mockResolvedValue(jest.fn());
    tree = createTreeWithEmptyWorkspace();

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

    readJsonMock.mockImplementation((_tree, filePath) => {
      if (filePath.endsWith('package.json')) {
        return { scripts: { dev: 'old-dev' } };
      }

      if (filePath.endsWith('eslint.constraints.json')) {
        return [{ sourceTag: `app:${appName}` }];
      }

      return {};
    });
  });

  it('generates files whose first lines match the templates when app already exists', async () => {
    tree.write(`apps/${directory}/package.json`, '{}');

    await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    const appFilesDir = path.join(__dirname, 'app-files');
    const i18nDir = path.join(__dirname, 'i18n');

    assertFirstLine(appFilesDir, `apps/${directory}`, tree, {
      placeholders: {
        libPath: `@proj/${directory}`,
      },
    });
    assertFirstLine(path.join(i18nDir, 'app'), `i18n/${directory}/app`, tree);
    assertFirstLine(path.join(i18nDir, 'shared'), `i18n/${directory}/shared`, tree);

    // Verify .easignore was generated with app-specific entries
    const easignore = tree.read('.easignore', 'utf-8');
    expect(easignore).toContain(`!apps/${directory}`);
    expect(easignore).toContain(`!libs/${directory}`);
    expect(easignore).toContain(`!i18n/${directory}`);

    expect(ensurePackageMock).not.toHaveBeenCalled();
  });

  it('defaults optional feature flags before rendering templates', async () => {
    tree.write(`apps/${directory}/package.json`, '{}');

    await expoAppGenerator(tree, { name: appName, directory });

    expect(generateFilesMock).toHaveBeenCalledWith(
      tree,
      path.join(__dirname, 'app-files'),
      `apps/${directory}`,
      expect.objectContaining({
        withStore: false,
        withUiKit: false,
        withFormUtils: false,
        withSentry: false,
      }),
    );
    expect(sentryGenerator).not.toHaveBeenCalled();
  });

  it('preserves existing e2e tests', async () => {
    const e2eRoot = `apps/${directory}-e2e`;
    tree.write(`${e2eRoot}/src/app.spec.ts`, 'existing test');

    await expoAppGenerator(tree, { name: appName, directory });

    expect(tree.read(`${e2eRoot}/src/app.spec.ts`, 'utf-8')).toBe('existing test');
  });

  it('generates new app if it does not exist', async () => {
    await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    expect(ensurePackageMock).toHaveBeenCalledWith('@nx/expo', NX_VERSION);
    expect(expoApplicationGenerator).toHaveBeenCalledWith(tree, {
      directory: `apps/${directory}`,
      tags: `app:${directory}, type:app`,
      linter: 'none',
      unitTestRunner: 'none',
      e2eTestRunner: 'none',
      skipFormat: true,
      js: false,
    });
  });

  it('aligns the app dependencies with the root after generation', async () => {
    const task = jest.fn();
    expoApplicationGenerator.mockResolvedValueOnce(task);
    const previous = process.env.npm_config_legacy_peer_deps;
    installPackagesTaskMock.mockImplementationOnce(() => {
      expect(process.env.npm_config_legacy_peer_deps).toBe('true');
    });
    const callback = await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    expect(task).not.toHaveBeenCalled();
    await callback();
    expect(process.env.npm_config_legacy_peer_deps).toBe(previous);
    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree, true);
    expect(installPackagesTaskMock.mock.invocationCallOrder[0]).toBeLessThan(task.mock.invocationCallOrder[0]);
    expect(task.mock.invocationCallOrder[0]).toBeLessThan(execSyncMock.mock.invocationCallOrder[0]);

    const alignmentCalls = execSyncMock.mock.calls.filter(
      ([command]) => command === 'npx expo install --fix' || command === 'npm dedupe',
    );

    expect(alignmentCalls).toEqual([
      ['npx expo install --fix', { stdio: 'inherit' }],
      ['npx expo install --fix', { stdio: 'inherit', cwd: `apps/${directory}` }],
      ['npm dedupe', { stdio: 'inherit' }],
    ]);
  });

  it('restores npm settings and stops the remaining tasks if installation fails', async () => {
    const env = { ...process.env, npm_config_min_release_age: '3', npm_config_legacy_peer_deps: 'false' };
    jest.replaceProperty(process, 'env', env);
    installPackagesTaskMock.mockImplementationOnce(() => {
      expect(env.npm_config_min_release_age).toBe('0');
      expect(env.npm_config_legacy_peer_deps).toBe('true');
      throw new Error('Installation failed');
    });

    const post = await expoAppGenerator(tree, { name: appName, directory });

    await expect(post()).rejects.toThrow('Installation failed');
    expect(env.npm_config_min_release_age).toBe('3');
    expect(env.npm_config_legacy_peer_deps).toBe('false');
    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it('lints and formats with Oxlint and Oxfmt in Oxlint workspaces', async () => {
    tree.write('oxlint.config.mts', 'export default {};');

    const callback = await expoAppGenerator(tree, {
      name: appName,
      directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    await callback();

    expect(execSyncMock).toHaveBeenLastCalledWith(
      'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .',
      { stdio: 'inherit' },
    );
  });

  it('merges app-specific entries into existing .easignore for second app', async () => {
    tree.write(`apps/${directory}/package.json`, '{}');

    // Generate first app
    await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: false,
      withFormUtils: false,
      withUiKit: false,
      withSentry: false,
    });

    const easignoreAfterFirst = tree.read('.easignore', 'utf-8');
    expect(easignoreAfterFirst).toContain(`!apps/${directory}`);

    // Generate second app
    const secondDirectory = 'tablet';
    tree.write(`apps/${secondDirectory}/package.json`, '{}');

    await expoAppGenerator(tree, {
      name: 'tabletapp',
      directory: secondDirectory,
      withStore: false,
      withFormUtils: false,
      withUiKit: false,
      withSentry: false,
    });

    const easignoreAfterSecond = tree.read('.easignore', 'utf-8') as string;

    // Should contain both apps
    expect(easignoreAfterSecond).toContain(`!apps/${directory}`);
    expect(easignoreAfterSecond).toContain(`!apps/${secondDirectory}`);
    expect(easignoreAfterSecond).toContain(`!libs/${secondDirectory}`);
    expect(easignoreAfterSecond).toContain(`!i18n/${secondDirectory}`);

    // Common lines should appear only once
    const packageJsonMatches = easignoreAfterSecond.match(/!package\.json/g);
    expect(packageJsonMatches).toHaveLength(1);

    const sharedLibsMatches = easignoreAfterSecond.match(/!libs\/shared\n/g);
    expect(sharedLibsMatches).toHaveLength(1);
  });

  it('creates api client and auth libs when withApiClient and withAuth are true without prompting', async () => {
    await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: true,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
      withApiClient: true,
      withAuth: true,
    });

    expect(confirmMock).not.toHaveBeenCalled();

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });

    expect(runAuthGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      directory,
      type: BaseGeneratorType.EXPO_APP,
    });
  });

  it('calls the sub-generators when all options are true', async () => {
    await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: true,
      withUiKit: true,
      withFormUtils: true,
      withSentry: true,
    });

    // Verify nx expo app generator was called
    expect(ensurePackageMock).toHaveBeenCalledWith('@nx/expo', NX_VERSION);
    expect(expoApplicationGenerator).toHaveBeenCalledWith(tree, {
      directory: `apps/${directory}`,
      tags: `app:${directory}, type:app`,
      linter: 'none',
      unitTestRunner: 'none',
      e2eTestRunner: 'none',
      skipFormat: true,
      js: false,
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'utils',
      name: 'app-env',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'store',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'utils',
      name: 'form',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'utils',
      name: 'navigation',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'ui',
      name: 'styles',
      withComponent: false,
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      skipFormat: true,
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'storage',
    });

    expect(sentryGenerator).toHaveBeenCalledWith(tree, { skipFormat: true, directory: `apps/${directory}` });
    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipFormat: true, skipRepoCheck: true });

    const [authOrder] = jest.mocked(runAuthGenerator).mock.invocationCallOrder;
    const [sentryOrder] = jest.mocked(sentryGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(authOrder).toBeLessThan(sentryOrder);
    expect(sentryOrder).toBeLessThan(libTagsOrder);
  });
});
