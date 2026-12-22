/// <reference types="jest" />
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies, devDependencies } from '../../dependencies';
import { BaseGeneratorType } from '../../enums';
import { assertFirstLine, addDependenciesMock, existsSyncMock } from '../../tests-utils';
import runAuthGenerator from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('auth generator (integration, mocked Nx + addDependenciesMock)', () => {
  let tempDir: string;
  let tree: Tree;

  const appName = 'my-app';
  const libsRoot = `libs/${appName}`;
  const appsRoot = `apps/${appName}`;
  const projAlias = '@proj';
  const storePath = `${libsRoot}/shared/data-access/store/src`;
  const apiPath = `${libsRoot}/shared/data-access/api/src`;
  const authPath = `${libsRoot}/shared/data-access/auth/src`;

  beforeAll(() => {
    // Create a temp directory for Nx workspace
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nx-gen-test-'));

    fs.mkdirSync(path.join(tempDir, appsRoot), { recursive: true });
    fs.mkdirSync(path.join(tempDir, apiPath), { recursive: true });
    fs.mkdirSync(path.join(tempDir, authPath), { recursive: true });

    fs.writeFileSync(
      path.join(tempDir, 'package.json'),
      JSON.stringify({ name: projAlias, devDependencies: { '@nx/devkit': '^3.0.0' } }),
    );

    fs.writeFileSync(
      path.join(tempDir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          baseUrl: '.',
          paths: {
            [`${projAlias}/${appName}/shared/data-access/api/src`]: [apiPath],
            [`${projAlias}/${appName}/shared/data-access/auth/src`]: [authPath],
            [`${projAlias}/${appName}/shared/data-access/store/src`]: [storePath],
          },
        },
      }),
    );
  });

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    tree.write(`${storePath}/store.ts`, `export const rootReducer = {}; export const middlewares = [];`);
  });

  afterAll(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (err: any) {
      if (err.code === 'EBUSY') {
        setTimeout(() => {
          try {
            fs.rmSync(tempDir, { recursive: true, force: true });
          } catch (err) {
            if (process.env.DEBUG) {
              console.warn('Cleanup failed:', err);
            }
          }
        }, 100);
      } else {
        throw err;
      }
    }
  });

  it('should generate shared libs (Expo) and add auth dependencies', async () => {
    await runAuthGenerator(tree, { directory: appName, type: BaseGeneratorType.EXPO_APP }, tempDir);

    assertFirstLine(path.join(__dirname, 'common-files'), libsRoot, tree, { placeholders: { appName } });

    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      expect.objectContaining(dependencies.auth),
      expect.objectContaining(devDependencies.auth),
    );
  });

  it('should add the auth reducers and middlewares to the store', async () => {
    await runAuthGenerator(tree, { directory: appName, type: BaseGeneratorType.EXPO_APP }, tempDir);

    const store = tree.read(`${storePath}/store.ts`, 'utf-8');

    expect(store).toContain(`from '${projAlias}/${appName}/shared/data-access/auth/src'`);
    expect(store).toContain('[authReducerPath]: authReducer');
    expect(store).toContain('authListenerMiddleware.middleware');
  });

  it('should fail when the store library is missing', async () => {
    tree.delete(`${storePath}/store.ts`);

    await expect(
      runAuthGenerator(tree, { directory: appName, type: BaseGeneratorType.EXPO_APP }, tempDir),
    ).rejects.toThrow('Could not find Store library.');
  });

  it('should generate Next-specific libs/files and add root + app dependencies', async () => {
    existsSyncMock.mockImplementation((filePath) => {
      return String(filePath) === `${appsRoot}/package.json`;
    });

    await runAuthGenerator(tree, { directory: appName, type: BaseGeneratorType.NEXT_APP }, tempDir);

    assertFirstLine(path.join(__dirname, 'common-files'), libsRoot, tree, { placeholders: { appName } });

    for (const name of ['api', 'auth', 'cookie']) {
      expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
        app: appName,
        scope: 'shared',
        type: 'data-access',
        name,
      });
    }

    assertFirstLine(path.join(__dirname, 'next-libs-files'), libsRoot, tree, { placeholders: { appName } });
    assertFirstLine(path.join(__dirname, 'next-app-files'), appsRoot, tree, {
      placeholders: { appName, libPath: `${projAlias}/${appName}` },
    });

    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      expect.objectContaining(dependencies.auth),
      expect.objectContaining(devDependencies.auth),
    );
    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      expect.objectContaining(dependencies['next-auth']),
      expect.objectContaining(devDependencies['next-auth']),
    );

    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      expect.objectContaining(dependencies.auth),
      expect.objectContaining(devDependencies.auth),
      `${appsRoot}/package.json`,
    );
    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      expect.objectContaining(dependencies['next-auth']),
      expect.objectContaining(devDependencies['next-auth']),
      `${appsRoot}/package.json`,
    );
  });
});
