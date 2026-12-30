import * as path from 'node:path';
import { addDependenciesToPackageJson, generateFiles, GeneratorCallback, runTasksInSerial, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { createInstallPackagesTask } from '../../utils/nx-utils';

export async function runFormUtilsGenerator(tree: Tree, options: { directory: string }): Promise<GeneratorCallback> {
  const libRoot = `libs/${options.directory}`;

  // Generate shared libs
  const installLibPackages = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'utils',
    name: 'form',
  });

  generateFiles(tree, path.join(__dirname, 'lib-files'), libRoot, {});

  // Install dependencies
  addDependenciesToPackageJson(tree, dependencies.form, {});

  return runTasksInSerial(installLibPackages, createInstallPackagesTask(tree));
}
