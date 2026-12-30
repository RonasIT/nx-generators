import * as path from 'node:path';
import { generateFiles, GeneratorCallback, runTasksInSerial, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { addRootAndAppDependencies, createInstallPackagesTask, getImportPathPrefix } from '../../utils';

export async function runUiKitGenerator(
  tree: Tree,
  options: { name: string; directory: string; withFormUtils?: boolean },
): Promise<GeneratorCallback> {
  const appRoot = `apps/${options.directory}`;
  const i18nRoot = `i18n/${options.directory}`;
  const libRoot = `libs/${options.directory}`;
  const uiKitRoot = `${libRoot}/shared/ui/ui-kit/src`;

  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;
  const appLayoutPath = `${appRoot}/app`;
  const toastServicePath = `${libRoot}/shared/utils/toast-service/src`;
  const uiKitIndexPath = `${uiKitRoot}/index.ts`;

  // Generate ui-kit lib
  const install = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'ui',
    name: 'ui-kit',
    withComponent: false,
  });

  // Generate toast-service lib
  const installToast = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'utils',
    name: 'toast-service',
  });

  generateFiles(tree, path.join(__dirname, 'lib-files'), libRoot, {
    ...options,
    libPath,
  });

  const cachedUiKitIndexContent = tree.read(uiKitIndexPath, 'utf8') || '';

  if (options.withFormUtils) {
    generateFiles(tree, path.join(__dirname, 'form-ui-kit-components'), uiKitRoot, {});

    const formUiKitIndexContent = tree.read(uiKitIndexPath, 'utf8') || '';

    tree.write(uiKitIndexPath, cachedUiKitIndexContent + formUiKitIndexContent);
  }

  generateFiles(tree, path.join(__dirname, 'app-files'), appRoot, {
    ...options,
    libPath,
  });

  generateFiles(tree, path.join(__dirname, 'layout-files'), appLayoutPath, {
    ...options,
    libPath,
  });

  // Add i18n files
  generateFiles(tree, path.join(__dirname, 'i18n'), i18nRoot, {});

  // Add toast-service files
  generateFiles(tree, path.join(__dirname, 'toast-service-files'), toastServicePath, {});

  // Add dependencies
  addRootAndAppDependencies(tree, appRoot, dependencies['ui-kit']);

  if (options.withFormUtils) {
    addRootAndAppDependencies(tree, appRoot, dependencies.form);
  }

  return runTasksInSerial(install, installToast, createInstallPackagesTask(tree));
}
