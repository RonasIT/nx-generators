/// <reference types="jest" />
import { addProjectConfiguration, output, Tree, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { nextTestsGenerator } from './generator';

const appRoot = 'apps/web';
const e2eRoot = 'apps/web-e2e';
const uiRoot = 'libs/web/shared/ui/ui-kit';
const appName = 'customer-portal';
const uiName = 'web/shared/ui/ui-kit';

const generatedFiles = [
  `${appRoot}/vite.config.mts`,
  `${appRoot}/tsconfig.spec.json`,
  `${appRoot}/tests/setup.ts`,
  `${appRoot}/tests/example.spec.tsx`,
  `${uiRoot}/vite.config.mts`,
  `${uiRoot}/tsconfig.spec.json`,
  `${uiRoot}/tests/setup.ts`,
  `${uiRoot}/tests/global.scss`,
  `${uiRoot}/tests/expect-screenshot.ts`,
  `${uiRoot}/tests/button.spec.tsx`,
  `${e2eRoot}/playwright.config.mts`,
  `${e2eRoot}/serve.mjs`,
  `${e2eRoot}/tests/home.spec.ts`,
  'vitest.config.mts',
];

describe('next-tests no-change rerun', () => {
  let tree: Tree;
  let log: jest.SpyInstance;

  function addMantineKit(): void {
    addProjectConfiguration(tree, uiName, { root: uiRoot, projectType: 'library', targets: {} });
    tree.write(`${uiRoot}/tsconfig.lib.json`, '{}');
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
    log = jest.spyOn(output, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('preserves existing files and lists skipped files on a no-change rerun', async () => {
    addMantineKit();
    await nextTestsGenerator(tree, { directory: 'web' });
    tree.write(`${appRoot}/tests/example.spec.tsx`, 'export const custom = 1;\r\n');
    tree.write(`${appRoot}/tests/setup.ts`, "import './custom-setup';\r\n");
    tree.write(`${appRoot}/tests/custom.test.ts`, 'export const existing = 1;\r\n');
    tree.write(`${uiRoot}/tests/__screenshots__/button.png`, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const changes = tree.listChanges();
    log.mockClear();

    await nextTestsGenerator(tree, { directory: 'web' });

    const keptFiles = log.mock.calls.flatMap(([entry]) => entry.bodyLines ?? []);

    expect(keptFiles).toEqual(expect.arrayContaining(generatedFiles));
    expect(tree.listChanges()).toEqual(changes);
  });
});
