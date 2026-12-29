import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { assertFirstLine } from '../../shared/tests-utils';
import * as sharedUtils from '../../shared/utils';
import { reactComponentGenerator } from './generator';

jest.mock('../../shared/utils', () => {
  const actual = jest.requireActual('../../shared/utils');

  return {
    ...actual,
    getNxLibsPaths: jest.fn(() => ['libs/shared/ui']),
  };
});

describe('reactComponentGenerator', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(['libs/shared/ui']);
  });

  it('generates component files and updates component index when subcomponent is true', async () => {
    const options = { name: 'MyComponent', subcomponent: true };
    const componentRoot = 'libs/shared/ui/lib/components/my-component';

    await reactComponentGenerator(tree, options);

    // Check generated files exist
    expect(tree.exists(`${componentRoot}/index.ts`)).toBe(true);

    // Assert first line correctness from templates with placeholders
    const templatesDir = path.join(__dirname, 'files');
    assertFirstLine(templatesDir, componentRoot, tree, {
      placeholders: { fileName: 'my-component' },
    });

    const componentsIndex = tree.read(`${componentRoot}/../index.ts`, 'utf-8');

    expect(componentsIndex).toContain("export * from './my-component'");
  });

  it('exports each level once when components are generated one after another in the same tree', async () => {
    tree.write('libs/shared/ui/index.ts', '');

    await reactComponentGenerator(tree, { name: 'FirstComponent', subcomponent: true });
    await reactComponentGenerator(tree, { name: 'SecondComponent', subcomponent: true });

    expect(tree.read('libs/shared/ui/index.ts', 'utf-8')).toBe(`export * from './lib';\n`);
    expect(tree.read('libs/shared/ui/lib/index.ts', 'utf-8')).toBe(`export * from './components';\n`);
    expect(tree.read('libs/shared/ui/lib/components/index.ts', 'utf-8')).toBe(
      `export * from './first-component';\nexport * from './second-component';\n`,
    );
  });

  it('generates component files without updating index when subcomponent is false', async () => {
    const options = { name: 'MainFeature', subcomponent: false };
    const libRoot = 'libs/shared/ui/lib';

    await reactComponentGenerator(tree, options);

    // Check expected files generated
    expect(tree.exists(`${libRoot}/component.tsx`)).toBe(true);
    expect(tree.exists(`${libRoot}/index.ts`)).toBe(true);

    // Assert first line correctness from templates with placeholders
    const templatesDir = path.join(__dirname, 'files');
    assertFirstLine(templatesDir, libRoot, tree, {
      placeholders: { fileName: 'main-feature' },
    });
  });

  it('uses an explicit library path when several libraries are available', async () => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(['libs/shared/ui', 'libs/shared/features']);

    await reactComponentGenerator(tree, { name: 'MainFeature', libPath: 'libs/shared/features' });

    expect(tree.exists('libs/shared/features/lib/component.tsx')).toBe(true);
  });

  it('rejects an explicit library path that is not available', async () => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(['libs/shared/ui', 'libs/shared/features']);

    await expect(
      reactComponentGenerator(tree, { name: 'MainFeature', libPath: 'libs/shared/missing' }),
    ).rejects.toThrow('Invalid value "libs/shared/missing" for --libPath.');
  });
});
