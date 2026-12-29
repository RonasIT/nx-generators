import * as path from 'node:path';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { BaseGeneratorType } from '../../shared/enums';
import { runAuthGenerator } from '../../shared/generators/auth';
import {
  readJsonMock,
  confirmMock,
  assertFirstLine,
  existsSyncMock,
  execSyncMock,
  generateFilesMock,
} from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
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
    setEnvironment();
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

  it('generates files whose first lines match the templates when app already exists', async () => {
    // Simulate apps/mobile exists
    existsSyncMock.mockImplementation((filePath) => String(filePath).includes(`apps/${directory}`));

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

    // Should not call nx g
    expect(execSyncMock).not.toHaveBeenCalledWith(expect.stringContaining(`npx nx g @nx/expo:app`), expect.any(Object));
  });

  it('defaults optional feature flags before rendering templates', async () => {
    existsSyncMock.mockReturnValue(true);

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

  it('generates new app if it does not exist', async () => {
    // Simulate apps/mobile does NOT exist
    existsSyncMock.mockReturnValue(false);

    await expoAppGenerator(tree, {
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
  });

  it('aligns the app dependencies with the root after generation', async () => {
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

    const alignmentCalls = execSyncMock.mock.calls.filter(
      ([command]) => command === 'npx expo install --fix' || command === 'npm dedupe',
    );

    expect(alignmentCalls).toEqual([
      ['npx expo install --fix', { stdio: 'inherit' }],
      ['npx expo install --fix', { stdio: 'inherit', cwd: `apps/${directory}` }],
      ['npm dedupe', { stdio: 'inherit' }],
    ]);
  });

  it('lints and formats with Oxlint and Oxfmt in Oxlint workspaces', async () => {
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

  it('merges app-specific entries into existing .easignore for second app', async () => {
    existsSyncMock.mockImplementation((filePath) => String(filePath).includes(`apps/${directory}`));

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

  it('does not prompt for api client or auth in non-interactive mode', async () => {
    existsSyncMock.mockReturnValue(true);
    setEnvironment({ interactive: false });

    await expoAppGenerator(tree, {
      name: appName,
      directory,
      withStore: true,
      withUiKit: false,
      withFormUtils: false,
      withSentry: false,
    });

    expect(confirmMock).not.toHaveBeenCalled();
    expect(reactLibGenerator).not.toHaveBeenCalledWith(tree, {
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });
    expect(runAuthGenerator).not.toHaveBeenCalled();
  });

  it('creates api client and auth libs when withApiClient and withAuth are true without prompting', async () => {
    existsSyncMock.mockReturnValue(false);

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
      app: directory,
      scope: 'shared',
      type: 'data-access',
      name: 'api-client',
    });

    expect(runAuthGenerator).toHaveBeenCalledWith(tree, { directory, type: BaseGeneratorType.EXPO_APP });
  });

  it('calls the sub-generators and CLI commands when all options are true', async () => {
    existsSyncMock.mockReturnValue(false);

    await expoAppGenerator(tree, {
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

    expect(sentryGenerator).toHaveBeenCalledWith(tree, { directory: `apps/${directory}` });
    expect(libTagsGenerator).toHaveBeenCalledWith(tree, { skipRepoCheck: true });

    const [authOrder] = jest.mocked(runAuthGenerator).mock.invocationCallOrder;
    const [sentryOrder] = jest.mocked(sentryGenerator).mock.invocationCallOrder;
    const [libTagsOrder] = jest.mocked(libTagsGenerator).mock.invocationCallOrder;
    expect(authOrder).toBeLessThan(sentryOrder);
    expect(sentryOrder).toBeLessThan(libTagsOrder);
  });
});
