/// <reference types="jest" />
import * as path from 'node:path';
import * as devkit from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import {
  addDependenciesMock,
  assertFirstLine,
  existsSyncMock,
  formatFilesMock,
  generateFilesMock,
  readJsonMock,
} from '../../tests-utils';
import { runUiKitGenerator } from './generator';

jest.mock('../../../generators/react-lib/generator', () => ({ reactLibGenerator: jest.fn() }));

describe('runUiKitGenerator', () => {
  let tree: devkit.Tree;
  const options = {
    name: 'ui-kit',
    directory: 'myapp',
  };
  const formOptions = {
    ...options,
    withFormUtils: true,
  };
  const uiKitDependencies = dependencies['ui-kit'];
  const formDependencies = dependencies.form;
  const libPath = '@proj/myapp';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    jest.spyOn(tree, 'delete');

    tree.write('libs/myapp/shared/ui/ui-kit/src/index.ts', 'export {};');
    tree.write('apps/myapp/app/index.tsx', 'export {};');
    tree.write('i18n/myapp/shared/en.json', '{}');
    tree.write('libs/myapp/shared/utils/toast-service/src/index.ts', 'export {};');

    readJsonMock.mockImplementation((_tree, path) => {
      if (path === 'package.json') {
        return { name: '@org/myapp' };
      }

      return {};
    });
  });

  it('should generate lib, delete files, create files from templates, and add dependencies', async () => {
    existsSyncMock.mockReturnValue(true);
    await runUiKitGenerator(tree, options);

    // Verify ui-kit lib generation
    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: 'myapp',
      scope: 'shared',
      type: 'ui',
      name: 'ui-kit',
      withComponent: false,
    });

    // Verify toast-service lib generation
    expect(reactLibGenerator).toHaveBeenCalledWith(tree, {
      app: 'myapp',
      scope: 'shared',
      type: 'utils',
      name: 'toast-service',
    });

    expect(tree.delete).toHaveBeenCalledWith('libs/myapp/shared/ui/ui-kit/src/index.ts');
    expect(tree.delete).toHaveBeenCalledWith('apps/myapp/app/index.tsx');
    expect(tree.delete).toHaveBeenCalledWith('i18n/myapp/shared/en.json');
    expect(tree.delete).toHaveBeenCalledWith('libs/myapp/shared/utils/toast-service/src/index.ts');

    expect(generateFilesMock).toHaveBeenCalledTimes(5);

    // Verify lib-files generation
    const libTemplateDir = path.join(__dirname, 'lib-files');
    const libTargetDir = `libs/${options.directory}`;
    assertFirstLine(libTemplateDir, libTargetDir, tree, {
      placeholders: { ...options, libPath },
    });

    // Verify app-files generation
    const appTemplateDir = path.join(__dirname, 'app-files');
    const appTargetDir = `apps/${options.directory}`;
    assertFirstLine(appTemplateDir, appTargetDir, tree, {
      placeholders: { ...options, libPath },
    });

    // Verify layout-files generation
    const layoutTemplateDir = path.join(__dirname, 'layout-files');
    const layoutTargetDir = `apps/${options.directory}/app`;
    assertFirstLine(layoutTemplateDir, layoutTargetDir, tree, {
      placeholders: { ...options, libPath },
    });

    // Verify i18n files generation
    const i18nTemplateDir = path.join(__dirname, 'i18n');
    const i18nTargetDir = `i18n/${options.directory}`;
    assertFirstLine(i18nTemplateDir, i18nTargetDir, tree, {
      placeholders: {},
    });

    // Verify toast-service files generation
    const toastServiceTemplateDir = path.join(__dirname, 'toast-service-files');
    const toastServiceTargetDir = `libs/${options.directory}/shared/utils/toast-service/src`;
    assertFirstLine(toastServiceTemplateDir, toastServiceTargetDir, tree, {
      placeholders: {},
    });

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, uiKitDependencies, {});
    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      uiKitDependencies,
      {},
      `apps/${options.directory}/package.json`,
    );
    expect(addDependenciesMock).not.toHaveBeenCalledWith(tree, formDependencies, {});
    expect(addDependenciesMock).not.toHaveBeenCalledWith(
      tree,
      formDependencies,
      {},
      `apps/${options.directory}/package.json`,
    );
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  it('should generate form ui kit components and merge their exports when withFormUtils is true', async () => {
    existsSyncMock.mockReturnValue(true);
    await runUiKitGenerator(tree, formOptions);

    expect(generateFilesMock).toHaveBeenCalledTimes(6);

    const formTemplateDir = path.join(__dirname, 'form-ui-kit-components');
    const formTargetDir = `libs/${options.directory}/shared/ui/ui-kit/src`;

    assertFirstLine(formTemplateDir, formTargetDir, tree, {
      placeholders: { ...options, libPath },
      ignoreFiles: ['index.ts.template'],
    });

    const uiKitIndexContent = tree.read(`${formTargetDir}/index.ts`, 'utf8') ?? '';

    expect(uiKitIndexContent).toContain("export * from './animated-text-input';");
    expect(uiKitIndexContent).toContain("export * from './static-text-input';");
    expect(uiKitIndexContent).toContain("export * from './form-text-input';");

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, uiKitDependencies, {});
    expect(addDependenciesMock).toHaveBeenCalledWith(tree, formDependencies, {});
    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      uiKitDependencies,
      {},
      `apps/${options.directory}/package.json`,
    );
    expect(addDependenciesMock).toHaveBeenCalledWith(
      tree,
      formDependencies,
      {},
      `apps/${options.directory}/package.json`,
    );
  });

  it('should skip app package dependency if package.json missing', async () => {
    existsSyncMock.mockReturnValue(false);
    await runUiKitGenerator(tree, options);

    expect(addDependenciesMock).toHaveBeenCalledTimes(1);
    expect(addDependenciesMock).toHaveBeenCalledWith(tree, uiKitDependencies, {});
  });
});
