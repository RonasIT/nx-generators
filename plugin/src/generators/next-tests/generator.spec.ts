import {
  addProjectConfiguration,
  getProjects,
  installPackagesTask,
  output,
  readJson,
  readNxJson,
  Tree,
  updateNxJson,
  writeJson,
} from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { nextTestsGenerator } from './generator';

jest.mock('@nx/devkit', () => ({
  ...jest.requireActual('@nx/devkit'),
  installPackagesTask: jest.fn(),
}));

const appRoot = 'apps/web';
const e2eRoot = 'apps/web-e2e';
const uiRoot = 'libs/web/shared/ui/ui-kit';
const appName = 'customer-portal';
const uiName = 'web/shared/ui/ui-kit';
const ignoredTestArtifacts = [
  '.vitest-attachments/',
  '.vitest/',
  'vitest.config.*.timestamp*',
  'test-output/',
  'coverage/',
];

describe('next-tests', () => {
  let tree: Tree;

  function addMantineKit(): void {
    addProjectConfiguration(tree, uiName, { root: uiRoot, projectType: 'library', targets: {} });
    tree.write(`${uiRoot}/tsconfig.lib.json`, '{}');
    tree.write(`${uiRoot}/eslint.config.cjs`, 'module.exports = [];');
    tree.write(`${uiRoot}/src/lib/button/component.tsx`, '');
    tree.write(`${uiRoot}/src/lib/theme.tsx`, '');
    tree.write('libs/web/shared/ui/styles/global.scss', '');
  }

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    writeJson(tree, 'package.json', { devDependencies: { nx: '23.0.1' } });
    addProjectConfiguration(tree, appName, { root: appRoot, projectType: 'application', targets: {} });
    tree.write(`${appRoot}/next.config.mjs`, 'export default {};');
    tree.write(`${appRoot}/tsconfig.json`, '{}');
    jest.spyOn(output, 'warn').mockImplementation(() => undefined);
  });

  it('uses the project declared in a pending package.json', async () => {
    tree.delete(`${appRoot}/project.json`);
    writeJson(tree, `${appRoot}/package.json`, { name: appName, nx: { projectType: 'application' } });

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(getProjects(tree).get('web-e2e')?.implicitDependencies).toEqual([appName]);
  });

  it('resolves the actual Nx project and creates all three setups without baselines', async () => {
    addMantineKit();
    writeJson(tree, 'package.json', {
      devDependencies: { nx: '23.0.1', vitest: '4.0.18', '@playwright/test': '1.60.0' },
    });

    await nextTestsGenerator(tree, { directory: 'web' });

    const projects = getProjects(tree);

    expect(tree.read(`${appRoot}/vite.config.mts`, 'utf-8')).toContain(`name: "${appName}"`);
    expect(tree.exists(`${appRoot}/tests/example.spec.tsx`)).toBe(true);
    expect(tree.exists(`${uiRoot}/tests/button.spec.tsx`)).toBe(true);
    expect(tree.exists(`${e2eRoot}/tests/home.spec.ts`)).toBe(true);
    expect(tree.read(`${e2eRoot}/serve.mjs`, 'utf-8')).toContain(`const appName = "${appName}"`);
    expect(projects.get('web-e2e')?.implicitDependencies).toEqual([appName]);
    expect(projects.get('web-e2e')?.targets?.e2e?.cache).toBe(false);
    expect(projects.get(uiName)?.targets?.test?.cache).toBe(false);
    expect(tree.read(`${uiRoot}/eslint.config.cjs`, 'utf-8')).toContain("files: ['tests/**/*.{ts,tsx}']");
    expect(readJson(tree, 'package.json').devDependencies).toEqual(
      expect.objectContaining({
        '@nx/vitest': expect.any(String),
        '@nx/playwright': expect.any(String),
        vite: '8.4.2',
        vitest: '4.0.18',
        '@vitest/browser-playwright': '4.0.18',
        '@playwright/test': '1.60.0',
        playwright: '1.60.0',
      }),
    );
    expect(readNxJson(tree)?.plugins).toEqual([
      '@nx/vitest',
      { plugin: '@nx/playwright/plugin', options: { ciTargetName: '' } },
    ]);
    expect(tree.listChanges().some(({ path }) => path.endsWith('.png'))).toBe(false);
    expect(tree.exists('eslint.config.cjs')).toBe(false);
    expect(output.warn).not.toHaveBeenCalled();

    const gitignore = tree.read('.gitignore', 'utf-8');

    for (const entry of ignoredTestArtifacts) {
      expect(gitignore).toContain(entry);
    }
  });

  it('skips browser testing for a non-Mantine app and does not retrofit libraries', async () => {
    addProjectConfiguration(tree, uiName, { root: uiRoot, projectType: 'library' });
    tree.write(`${uiRoot}/src/index.ts`, '');
    const customTest = `${appRoot}/tests/custom.test.ts`;
    const content = 'export const custom = 1;\r\n';
    tree.write(customTest, content);

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(tree.read(customTest)).toEqual(Buffer.from(content));
    expect(tree.exists(`${appRoot}/vite.config.mts`)).toBe(true);
    expect(tree.exists(`${uiRoot}/vite.config.mts`)).toBe(false);
    expect(readJson(tree, 'package.json').devDependencies['@vitest/browser-playwright']).toBeUndefined();
    expect(tree.exists(`${appRoot}/tests/example.spec.tsx`)).toBe(true);
    expect(tree.exists(`${e2eRoot}/tests/home.spec.ts`)).toBe(true);
  });

  it('preserves custom configs and tests byte-for-byte, and only fills unaffected setups', async () => {
    addMantineKit();
    const log = jest.spyOn(output, 'log').mockImplementation(() => undefined);
    const protectedFiles = {
      [`${appRoot}/vitest.config.cts`]: 'module.exports = {test:{environment:"node"}};\r\n',
      [`${appRoot}/tests/custom.test.ts`]: 'export const custom= 1;\r\n',
      [`${e2eRoot}/playwright.config.cjs`]: 'module.exports={ testDir: "specs" };\r\n',
      'vite.config.cjs': 'module.exports = {};\r\n',
    };

    for (const [path, content] of Object.entries(protectedFiles)) {
      tree.write(path, content);
    }

    await nextTestsGenerator(tree, { directory: 'web' });

    for (const [path, content] of Object.entries(protectedFiles)) {
      expect(tree.read(path)).toEqual(Buffer.from(content));
    }

    expect(tree.exists(`${uiRoot}/tests/button.spec.tsx`)).toBe(true);
    expect(tree.exists(`${appRoot}/vite.config.mts`)).toBe(false);
    expect(tree.exists('vitest.config.mts')).toBe(false);
    expect(tree.exists(`${e2eRoot}/project.json`)).toBe(false);
    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining(`${appRoot}/vitest.config.cts`) });
    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining(e2eRoot) });
    expect(log).toHaveBeenCalledWith({
      title: expect.stringContaining('Keeping the existing root test runner config'),
      bodyLines: ['vite.config.cjs'],
    });
  });

  it('keeps plugin options and ESLint config intact, and repairs a missing generated setup on rerun', async () => {
    addMantineKit();
    const plugins = [
      { plugin: '@nx/vitest', include: ['apps/**', 'libs/**'], options: { testTargetName: 'unit-test' } },
      { plugin: '@nx/playwright/plugin', options: { targetName: 'browser-e2e', ciTargetName: 'existing-ci' } },
    ];
    const eslint = "module.exports = [{ rules: { 'react-native/no-raw-text': 'error' } }];\n";

    updateNxJson(tree, { plugins });
    tree.write('eslint.config.cjs', eslint);
    tree.write('.eslint.ronasit.cjs', eslint);

    await nextTestsGenerator(tree, { directory: 'web' });
    const setupPath = `${appRoot}/tests/setup.ts`;
    const setup = tree.read(setupPath);

    expect(setup).not.toBeNull();
    tree.delete(setupPath);

    const install = await nextTestsGenerator(tree, { directory: 'web' });

    expect(install).toBeUndefined();
    expect(tree.read(setupPath)).toEqual(setup);
    expect(readNxJson(tree)?.plugins).toEqual(plugins);
    expect(getProjects(tree).get('web-e2e')?.targets).toEqual({ 'browser-e2e': { cache: false } });
    expect(getProjects(tree).get(uiName)?.targets?.['unit-test']?.cache).toBe(false);
    expect(tree.read('eslint.config.cjs', 'utf-8')).toBe(eslint);
    expect(tree.read('.eslint.ronasit.cjs', 'utf-8')).toBe(eslint);
    expect(output.warn).not.toHaveBeenCalled();
  });

  it('installs test dependencies with min-release-age disabled and restores it afterwards', async () => {
    const previous = process.env.npm_config_min_release_age;
    process.env.npm_config_min_release_age = '3';

    try {
      const callback = await nextTestsGenerator(tree, { directory: 'web' });

      jest.mocked(installPackagesTask).mockImplementationOnce(() => {
        expect(process.env.npm_config_min_release_age).toBe('0');
      });
      await callback?.();

      expect(installPackagesTask).toHaveBeenCalledWith(tree);
      expect(process.env.npm_config_min_release_age).toBe('3');
    } finally {
      if (previous === undefined) {
        delete process.env.npm_config_min_release_age;
      } else {
        process.env.npm_config_min_release_age = previous;
      }
    }
  });

  it('respects plugin scopes without changing existing registrations', async () => {
    addMantineKit();
    const plugins = [
      { plugin: '@nx/vitest', include: ['apps/other/**'], options: { testTargetName: 'other-test' } },
      { plugin: '@nx/vitest', include: ['libs/**'], options: { testTargetName: 'screenshots' } },
      { plugin: '@nx/playwright/plugin', exclude: ['apps/web-e2e/**'] },
    ];
    updateNxJson(tree, { plugins });

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(tree.exists(`${appRoot}/vite.config.mts`)).toBe(false);
    expect(tree.exists(`${uiRoot}/vite.config.mts`)).toBe(true);
    expect(getProjects(tree).get(uiName)?.targets?.screenshots).toEqual({ cache: false });
    expect(tree.exists(`${e2eRoot}/playwright.config.mts`)).toBe(false);
    expect(readNxJson(tree)?.plugins).toEqual(plugins);
    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining(`${appRoot}/vite.config.mts`) });
    expect(output.warn).toHaveBeenCalledWith({
      title: expect.stringContaining(`${e2eRoot}/playwright.config.mts`),
    });
  });

  it('fills missing setup while preserving existing configs, tests, and unrelated files', async () => {
    const existing = {
      [`${appRoot}/vite.config.mts`]: 'export default { test: { environment: "node" } };\r\n',
      [`${appRoot}/tsconfig.spec.json`]: '{ "compilerOptions": { "strict": false } }\r\n',
      [`${appRoot}/tests/example.spec.tsx`]: 'export const custom = 1;\r\n',
      [`${appRoot}/app/component.test.tsx`]: 'export const existing = 1;\r\n',
      [`${e2eRoot}/README.md`]: '# Web E2E\n',
    };

    for (const [path, content] of Object.entries(existing)) {
      tree.write(path, content);
    }

    await nextTestsGenerator(tree, { directory: 'web' });

    for (const [path, content] of Object.entries(existing)) {
      expect(tree.read(path)).toEqual(Buffer.from(content));
    }

    expect(tree.exists(`${appRoot}/tests/setup.ts`)).toBe(true);
    expect(tree.exists(`${e2eRoot}/playwright.config.mts`)).toBe(true);
    expect(tree.exists(`${e2eRoot}/tests/home.spec.ts`)).toBe(true);
    expect(readJson(tree, `${e2eRoot}/project.json`).name).toBe('web-e2e');
    expect(output.warn).not.toHaveBeenCalled();
  });

  it('reports occupied Nx target and project names', async () => {
    writeJson(tree, `${appRoot}/package.json`, { scripts: { test: 'node custom-test.js' } });
    addProjectConfiguration(tree, 'web-e2e', { root: 'apps/other' });

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining('already defines the "test" script') });
    expect(output.warn).toHaveBeenCalledWith({ title: expect.stringContaining('name is already used at apps/other') });
    expect(tree.exists(`${appRoot}/vite.config.mts`)).toBe(false);
    expect(tree.exists(`${e2eRoot}/playwright.config.mts`)).toBe(false);
    expect(readJson(tree, 'package.json').devDependencies).toEqual({ nx: '23.0.1' });
    expect(readNxJson(tree)?.plugins ?? []).toEqual([]);
    expect(tree.exists('vitest.config.mts')).toBe(false);
  });

  it.each(['e2e', 'browser-e2e'])('checks the configured E2E target rather than the default (%s)', async (target) => {
    updateNxJson(tree, {
      plugins: [{ plugin: '@nx/playwright/plugin', options: { targetName: 'browser-e2e' } }],
    });
    writeJson(tree, `${appRoot}/project.json`, {
      name: appName,
      projectType: 'application',
      targets: { [target]: { executor: 'nx:run-commands', options: { command: 'node custom-e2e.js' } } },
    });

    await nextTestsGenerator(tree, { directory: 'web' });

    expect(tree.exists(`${e2eRoot}/playwright.config.mts`)).toBe(target !== 'browser-e2e');

    if (target === 'browser-e2e') {
      expect(output.warn).toHaveBeenCalledWith({
        title: expect.stringContaining(`target ${appName}:browser-e2e`),
      });
    } else {
      expect(output.warn).not.toHaveBeenCalled();
    }
  });

  it('rejects missing and non-Next projects', async () => {
    addProjectConfiguration(tree, 'mobile', { root: 'apps/mobile', projectType: 'application' });

    await expect(nextTestsGenerator(tree, { directory: 'missing' })).rejects.toThrow('No Nx project');
    await expect(nextTestsGenerator(tree, { directory: 'mobile' })).rejects.toThrow('not a Next.js application');
  });
});
