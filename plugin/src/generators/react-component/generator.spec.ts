import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { assertFirstLine } from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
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
  const templatesDir = path.join(__dirname, 'files');

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(['libs/shared/ui']);
  });

  it('generates subcomponent files and updates every index level', async () => {
    const componentRoot = 'libs/shared/ui/lib/components/my-component';

    await reactComponentGenerator(tree, { name: 'MyComponent', subcomponent: true });

    assertFirstLine(templatesDir, componentRoot, tree, {
      placeholders: { fileName: 'my-component' },
    });

    expect(tree.read(`${componentRoot}/index.ts`, 'utf-8')).toBe(`export * from './component';\n`);
    expect(tree.read('libs/shared/ui/index.ts', 'utf-8')).toBe(`export * from './lib';\n`);
    expect(tree.read('libs/shared/ui/lib/index.ts', 'utf-8')).toBe(`export * from './components';\n`);
    expect(tree.read('libs/shared/ui/lib/components/index.ts', 'utf-8')).toBe(`export * from './my-component';\n`);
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
    expect(tree.read('libs/shared/ui/lib/components/first-component/index.ts', 'utf-8')).toBe(
      `export * from './component';\n`,
    );
    expect(tree.read('libs/shared/ui/lib/components/second-component/index.ts', 'utf-8')).toBe(
      `export * from './component';\n`,
    );
  });

  it('generates main component files and creates index files when they are missing', async () => {
    const libRoot = 'libs/shared/ui/lib';

    await reactComponentGenerator(tree, { name: 'MainFeature', subcomponent: false });

    assertFirstLine(templatesDir, libRoot, tree, {
      placeholders: { fileName: 'main-feature' },
    });

    expect(tree.read(`${libRoot}/index.ts`, 'utf-8')).toBe(`export * from './component';\n`);
    expect(tree.read('libs/shared/ui/index.ts', 'utf-8')).toBe(`export * from './lib';\n`);
  });

  it('keeps subcomponent exports when the main component is generated afterwards', async () => {
    await reactComponentGenerator(tree, { name: 'Child', subcomponent: true });
    await reactComponentGenerator(tree, { name: 'Parent', subcomponent: false });

    expect(tree.read('libs/shared/ui/index.ts', 'utf-8')).toBe(`export * from './lib';\n`);
    expect(tree.read('libs/shared/ui/lib/index.ts', 'utf-8')).toBe(
      `export * from './components';\nexport * from './component';\n`,
    );
    expect(tree.read('libs/shared/ui/lib/components/index.ts', 'utf-8')).toBe(`export * from './child';\n`);
    expect(tree.read('libs/shared/ui/lib/components/child/index.ts', 'utf-8')).toBe(`export * from './component';\n`);
    expect(tree.read('libs/shared/ui/lib/component.tsx', 'utf-8')).toContain('export function Parent(');
    expect(tree.read('libs/shared/ui/lib/components/child/component.tsx', 'utf-8')).toContain('export function Child(');
  });

  it('keeps main component exports when a subcomponent is generated afterwards', async () => {
    await reactComponentGenerator(tree, { name: 'Parent', subcomponent: false });
    await reactComponentGenerator(tree, { name: 'Child', subcomponent: true });

    expect(tree.read('libs/shared/ui/index.ts', 'utf-8')).toBe(`export * from './lib';\n`);
    expect(tree.read('libs/shared/ui/lib/index.ts', 'utf-8')).toBe(
      `export * from './component';\nexport * from './components';\n`,
    );
    expect(tree.read('libs/shared/ui/lib/components/index.ts', 'utf-8')).toBe(`export * from './child';\n`);
    expect(tree.read('libs/shared/ui/lib/components/child/index.ts', 'utf-8')).toBe(`export * from './component';\n`);
  });

  it('preserves custom exports and comments when generating the main component', async () => {
    const libIndexPath = 'libs/shared/ui/lib/index.ts';
    const existingLibIndex = `// Keep custom exports\nexport * from './custom';\nexport { helper } from './helper';`;

    tree.write(libIndexPath, existingLibIndex);

    await reactComponentGenerator(tree, { name: 'Parent', subcomponent: false });

    expect(tree.read(libIndexPath, 'utf-8')).toBe(`${existingLibIndex}\nexport * from './component';\n`);
    expect(tree.read('libs/shared/ui/index.ts', 'utf-8')).toBe(`export * from './lib';\n`);
    expect(tree.exists('libs/shared/ui/lib/component.tsx')).toBe(true);
  });

  it('preserves custom exports and comments in existing indexes when generating a subcomponent', async () => {
    const srcIndexPath = 'libs/shared/ui/index.ts';
    const libIndexPath = 'libs/shared/ui/lib/index.ts';
    const componentsIndexPath = 'libs/shared/ui/lib/components/index.ts';
    const existingSrcIndex = `// src exports\nexport * from './custom';\n`;
    const existingLibIndex = `// lib exports\nexport * from './custom';\n`;
    const existingComponentsIndex = `// components exports\nexport * from './existing';\n`;

    tree.write(srcIndexPath, existingSrcIndex);
    tree.write(libIndexPath, existingLibIndex);
    tree.write(componentsIndexPath, existingComponentsIndex);

    await reactComponentGenerator(tree, { name: 'Child', subcomponent: true });

    expect(tree.read(srcIndexPath, 'utf-8')).toBe(`${existingSrcIndex}export * from './lib';\n`);
    expect(tree.read(libIndexPath, 'utf-8')).toBe(`${existingLibIndex}export * from './components';\n`);
    expect(tree.read(componentsIndexPath, 'utf-8')).toBe(`${existingComponentsIndex}export * from './child';\n`);
    expect(tree.read('libs/shared/ui/lib/components/child/index.ts', 'utf-8')).toBe(`export * from './component';\n`);
  });

  it('does not duplicate exports that already reference the generated modules', async () => {
    const srcIndexPath = 'libs/shared/ui/index.ts';
    const libIndexPath = 'libs/shared/ui/lib/index.ts';
    const componentsIndexPath = 'libs/shared/ui/lib/components/index.ts';

    tree.write(srcIndexPath, `export * from "./lib"; // keep inline comment\n`);
    tree.write(libIndexPath, `// keep comment\nexport * from './component';\n`);
    tree.write(componentsIndexPath, `export * from './child';\n`);

    await reactComponentGenerator(tree, { name: 'Parent', subcomponent: false });
    await reactComponentGenerator(tree, { name: 'Child', subcomponent: true });

    expect(tree.read(srcIndexPath, 'utf-8')).toBe(`export * from "./lib"; // keep inline comment\n`);
    expect(tree.read(libIndexPath, 'utf-8')).toBe(
      `// keep comment\nexport * from './component';\nexport * from './components';\n`,
    );
    expect(tree.read(componentsIndexPath, 'utf-8')).toBe(`export * from './child';\n`);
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

  it('rejects an explicit empty library path instead of auto-selecting the only library', async () => {
    await expect(reactComponentGenerator(tree, { name: 'MainFeature', libPath: '' })).rejects.toThrow(
      'Invalid value "" for --libPath. Available options: libs/shared/ui',
    );

    expect(tree.exists('libs/shared/ui/lib/component.tsx')).toBe(false);
  });

  it.each([true, false])(
    'rejects generating a component when the target component already exists and preserves files (interactive: %s)',
    async (interactive) => {
      const componentPath = 'libs/shared/ui/lib/component.tsx';
      const indexPath = 'libs/shared/ui/lib/index.ts';

      setEnvironment({ interactive });
      tree.write(componentPath, 'existing component');
      tree.write(indexPath, 'existing index');

      await expect(reactComponentGenerator(tree, { name: 'Other', subcomponent: false })).rejects.toThrow(
        `Component already exists at ${componentPath}`,
      );

      expect(tree.read(componentPath, 'utf-8')).toBe('existing component');
      expect(tree.read(indexPath, 'utf-8')).toBe('existing index');
      expect(tree.exists('libs/shared/ui/index.ts')).toBe(false);
    },
  );

  it.each([true, false])(
    'rejects generating a subcomponent when the target subcomponent already exists and preserves files (interactive: %s)',
    async (interactive) => {
      const componentRoot = 'libs/shared/ui/lib/components/other';
      const componentPath = `${componentRoot}/component.tsx`;
      const componentIndexPath = `${componentRoot}/index.ts`;
      const componentsIndexPath = 'libs/shared/ui/lib/components/index.ts';

      setEnvironment({ interactive });
      tree.write(componentPath, 'existing subcomponent');
      tree.write(componentIndexPath, 'existing subcomponent index');
      tree.write(componentsIndexPath, `export * from './other';\n`);

      await expect(reactComponentGenerator(tree, { name: 'Other', subcomponent: true })).rejects.toThrow(
        `Component already exists at ${componentPath}`,
      );

      expect(tree.read(componentPath, 'utf-8')).toBe('existing subcomponent');
      expect(tree.read(componentIndexPath, 'utf-8')).toBe('existing subcomponent index');
      expect(tree.read(componentsIndexPath, 'utf-8')).toBe(`export * from './other';\n`);
      expect(tree.exists('libs/shared/ui/index.ts')).toBe(false);
      expect(tree.exists('libs/shared/ui/lib/index.ts')).toBe(false);
    },
  );

  it('preserves all generated files when the component or subcomponent is generated again', async () => {
    await reactComponentGenerator(tree, { name: 'Parent', subcomponent: false });
    await reactComponentGenerator(tree, { name: 'Child', subcomponent: true });

    const filePaths = [
      'libs/shared/ui/index.ts',
      'libs/shared/ui/lib/index.ts',
      'libs/shared/ui/lib/component.tsx',
      'libs/shared/ui/lib/components/index.ts',
      'libs/shared/ui/lib/components/child/component.tsx',
      'libs/shared/ui/lib/components/child/index.ts',
    ];
    const originalContents = filePaths.map((filePath) => tree.read(filePath, 'utf-8'));

    await expect(reactComponentGenerator(tree, { name: 'Parent', subcomponent: false })).rejects.toThrow(
      'Component already exists at libs/shared/ui/lib/component.tsx',
    );
    await expect(reactComponentGenerator(tree, { name: 'Child', subcomponent: true })).rejects.toThrow(
      'Component already exists at libs/shared/ui/lib/components/child/component.tsx',
    );

    expect(filePaths.map((filePath) => tree.read(filePath, 'utf-8'))).toEqual(originalContents);
  });

  it('generates a new component while keeping an existing sibling subcomponent intact', async () => {
    const existingComponentPath = 'libs/shared/ui/lib/components/existing/component.tsx';

    tree.write(existingComponentPath, 'existing component');

    await reactComponentGenerator(tree, { name: 'Another', subcomponent: true });

    expect(tree.exists('libs/shared/ui/lib/components/another/component.tsx')).toBe(true);
    expect(tree.read(existingComponentPath, 'utf-8')).toBe('existing component');
  });
});
