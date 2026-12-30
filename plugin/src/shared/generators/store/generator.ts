import * as path from 'node:path';
import { formatFiles, generateFiles, GeneratorCallback, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { addRootAndAppDependencies } from '../../utils';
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

  generateFiles(tree, path.join(__dirname, `${options.baseGeneratorType}/lib-files`), libRoot, {});

  // Add dependencies
  addRootAndAppDependencies(tree, appRoot, dependencies.store);

  await formatFiles(tree);

  return installLibPackages;
}

export default runStoreGenerator;
