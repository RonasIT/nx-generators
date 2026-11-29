/// <reference types="jest" />
import { getProjects, output, readCachedProjectGraph, readJson, Tree, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { nextTestsGenerator } from './generator';

jest.mock('@nx/devkit', () => ({
  ...jest.requireActual('@nx/devkit'),
  getProjects: jest.fn(() => new Map()),
  readCachedProjectGraph: jest.fn(),
  workspaceRoot: '/virtual',
}));

const appRoot = 'apps/web';
const e2eRoot = 'apps/web-e2e';
const uiRoot = 'libs/web/shared/ui/ui-kit';
const uiName = 'web/shared/ui/ui-kit';

describe('next-tests with stale project discovery', () => {
  let tree: Tree;

  function addMantineKit(): void {
    writeJson(tree, `${uiRoot}/project.json`, { name: uiName, projectType: 'library', targets: {} });
    tree.write(`${uiRoot}/tsconfig.lib.json`, '{}');
    tree.write(`${uiRoot}/src/lib/button/component.tsx`, '');
    tree.write(`${uiRoot}/src/lib/theme.tsx`, '');
    tree.write('libs/web/shared/ui/styles/global.scss', '');
  }

  function addApp(): void {
    writeJson(tree, `${appRoot}/project.json`, { name: 'web', projectType: 'application', targets: {} });
    tree.write(`${appRoot}/next.config.mjs`, 'export default {};');
    tree.write(`${appRoot}/tsconfig.json`, '{}');
  }

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    writeJson(tree, 'package.json', { devDependencies: { nx: '23.0.1' } });
    (getProjects as jest.Mock).mockImplementation(() => new Map());
    jest.mocked(readCachedProjectGraph).mockReturnValue({ nodes: {}, dependencies: {} });
    jest.spyOn(output, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('supports app and UI-kit projects missing from the Nx project map', async () => {
    addApp();
    addMantineKit();

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(tree.exists(`${appRoot}/tests/example.spec.tsx`)).toBe(true);
    expect(tree.exists(`${uiRoot}/tests/button.spec.tsx`)).toBe(true);
    expect(readJson(tree, `${e2eRoot}/project.json`).implicitDependencies).toEqual(['web']);
    expect(output.warn).not.toHaveBeenCalled();
  });

  it('checks inferred target collisions without writing inferred targets to project.json', async () => {
    addApp();
    addMantineKit();
    jest.mocked(readCachedProjectGraph).mockReturnValue({
      nodes: {
        web: { name: 'web', type: 'app', data: { root: appRoot, targets: { test: {}, e2e: {} } } },
        [uiName]: { name: uiName, type: 'lib', data: { root: uiRoot, targets: { build: {} } } },
      },
      dependencies: {},
    });

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(tree.exists(`${appRoot}/vite.config.mts`)).toBe(false);
    expect(tree.exists(`${e2eRoot}/playwright.config.mts`)).toBe(false);
    expect(readJson(tree, `${uiRoot}/project.json`).targets).toEqual({ test: { cache: false } });
    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining('inferred Nx target web:test') });
    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining('target web:e2e') });
  });
});
