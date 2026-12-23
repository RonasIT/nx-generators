/// <reference types="jest" />
import * as path from 'node:path';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { BaseGeneratorType } from '../../shared/enums';
import { runAuthGenerator } from '../../shared/generators/auth';
import {
  readJsonMock,
  readProjectConfigurationMock,
  confirmMock,
  assertFirstLine,
  existsSyncMock,
  execSyncMock,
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

  beforeEach(() => {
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

    confirmMock.mockResolvedValue(true);
  });

  it('should generate files and validate their first line when app already exists', async () => {
    // Simulate apps/mobile exists
    existsSyncMock.mockImplementation((filePath) => String(filePath).includes(`apps/${directory}`));

    readProjectConfigurationMock.mockReturnValue({
      name: appName,
      root: `apps/${directory}`,
      sourceRoot: `apps/${directory}/src`,
      projectType: 'application',
      tags: [],
      targets: {},
    });

    const callback = await expoAppGenerator(tree, {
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

    expect(callback).toBeInstanceOf(Function);

    // Should not call nx g
    expect(execSyncMock).not.toHaveBeenCalledWith(expect.stringContaining(`npx nx g @nx/expo:app`), expect.any(Object));
  });

  it('should generate new app if it does not exist', async () => {
    // Simulate apps/mobile does NOT exist
    existsSyncMock.mockReturnValue(false);

    const callback = await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    expect(execSyncMock).toHaveBeenCalledWith(
      expect.stringContaining(
        `npx nx g @nx/expo:app ${appName} --directory=apps/${directory} --tags="app:${directory}, type:app"`,
      ),
      { stdio: 'inherit' },
    );

    expect(callback).toBeInstanceOf(Function);
  });

  it('should align the app dependencies with the root after generation', async () => {
    existsSyncMock.mockReturnValue(false);

    const callback = await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    callback();

    const alignmentCalls = execSyncMock.mock.calls
      .map(([command, options]) => [command, options])
      .filter(([command]) => command === 'npx expo install --fix' || command === 'npm dedupe');

    expect(alignmentCalls).toEqual([
      ['npx expo install --fix', { stdio: 'inherit' }],
      ['npx expo install --fix', { stdio: 'inherit', cwd: `apps/${directory}` }],
      ['npm dedupe', { stdio: 'inherit' }],
    ]);
  });

  it('should lint and format in Oxlint workspaces', async () => {
    existsSyncMock.mockReturnValue(false);
    tree.write('oxlint.config.mts', 'export default {};');

    const callback = await expoAppGenerator(tree, {
      name: appName,
      directory,
      withStore: false,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    callback();

    expect(execSyncMock).toHaveBeenLastCalledWith(
      'npx nx graph --file=.nx/project-graph.json && npx oxlint --fix . && npx oxfmt --write .',
      { stdio: 'inherit' },
    );
  });

  it('should merge app-specific entries into existing .easignore for second app', async () => {
    existsSyncMock.mockImplementation((filePath) => String(filePath).includes(`apps/${directory}`));

    readProjectConfigurationMock.mockReturnValue({
      name: appName,
      root: `apps/${directory}`,
      sourceRoot: `apps/${directory}/src`,
      projectType: 'application',
      tags: [],
      targets: {},
    });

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
    existsSyncMock.mockImplementation((filePath) => String(filePath).includes(`apps/${secondDirectory}`));

    readProjectConfigurationMock.mockReturnValue({
      name: 'tabletapp',
      root: `apps/${secondDirectory}`,
      sourceRoot: `apps/${secondDirectory}/src`,
      projectType: 'application',
      tags: [],
      targets: {},
    });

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

  it('should create api client and auth libs when withApiClient and withAuth are true without prompting', async () => {
    existsSyncMock.mockReturnValue(false);

    const callback = await expoAppGenerator(tree, {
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
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });

    expect(runAuthGenerator).toHaveBeenCalledWith(tree, { directory, type: BaseGeneratorType.EXPO_APP });
    expect(callback).toBeInstanceOf(Function);
  });

  it('should call expected sub-generators and CLI commands when all options are true', async () => {
    existsSyncMock.mockReturnValue(false);

    const callback = await expoAppGenerator(tree, {
      name: appName,
      directory: directory,
      withStore: true,
      withUiKit: true,
      withFormUtils: true,
      withSentry: true,
    });

    // Verify nx expo app generator was called
    expect(execSyncMock).toHaveBeenCalledWith(
      expect.stringContaining(
        `npx nx g @nx/expo:app ${appName} --directory=apps/${directory} --tags="app:${directory}, type:app"`,
      ),
      { stdio: 'inherit' },
    );

    // Verify all shared generators CLI commands were called
    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'utils',
      name: 'app-env',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'store',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'utils',
      name: 'form',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'utils',
      name: 'navigation',
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'ui',
      name: 'styles',
      withComponent: false,
    });

    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'storage',
    });

    // Callback returned should be a function
    expect(callback).toEqual(expect.any(Function));

    expect(sentryGenerator).toHaveBeenCalledWith(tree, { directory: `apps/${directory}` });
    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [authOrder] = jest.mocked(runAuthGenerator).mock.invocationCallOrder;
    const [sentryOrder] = jest.mocked(sentryGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(authOrder).toBeLessThan(sentryOrder);
    expect(sentryOrder).toBeLessThan(libTagsOrder);
  });
});
