import * as path from 'node:path';
import { addDependenciesToPackageJson, formatFiles, generateFiles, GeneratorCallback, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { StoreGeneratorSchema } from './schema';

export async function runStoreGenerator(
  tree: Tree,
  options: StoreGeneratorSchema,
): Promise<GeneratorCallback | undefined> {
  const appRoot = `apps/${options.directory}`;
  const libRoot = `libs/${options.directory}`;

  // Generate shared libs
  const installLibPackages = await reactLibGenerator(tree, {
    app: options.directory,
    scope: 'shared',
    type: 'data-access',
    name: 'store',
  });

  const appPackagePath = `${appRoot}/package.json`;

  generateFiles(tree, path.join(__dirname, `${options.baseGeneratorType}/lib-files`), libRoot, {});

  // Add dependencies
  addDependenciesToPackageJson(tree, dependencies.store, {});

  if (tree.exists(appPackagePath)) {
    addDependenciesToPackageJson(tree, dependencies.store, {}, appPackagePath);
  }

  await formatFiles(tree);

  return installLibPackages;
}

export default runStoreGenerator;
