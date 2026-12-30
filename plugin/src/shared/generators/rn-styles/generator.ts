import * as path from 'node:path';
import { generateFiles, GeneratorCallback, runTasksInSerial, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import {
  addRootAndAppDependencies,
  createInstallPackagesTask,
  getImportPathPrefix,
  removeJsxOption,
} from '../../utils';

export async function runRNStylesGenerator(
  tree: Tree,
  options: { name: string; directory: string },
): Promise<GeneratorCallback> {
  const appRoot = `apps/${options.directory}`;
  const libRoot = `libs/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;

  // Generate shared libs
  const install = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'ui',
    name: 'styles',
    withComponent: false,
  });

  removeJsxOption(tree, `${libRoot}/shared/ui/styles/tsconfig.json`);

  generateFiles(tree, path.join(__dirname, 'lib-files'), libRoot, {});

  generateFiles(tree, path.join(__dirname, 'app-files'), appRoot, {
    ...options,
    libPath,
  });

  // Add dependencies
  addRootAndAppDependencies(tree, appRoot, dependencies['rn-styles']);

  return runTasksInSerial(install, createInstallPackagesTask(tree));
}
