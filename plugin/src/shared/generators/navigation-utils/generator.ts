import * as path from 'node:path';
import { formatFiles, generateFiles, GeneratorCallback, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { NavigationUtilsGeneratorSchema } from './schema';

export async function runNavigationUtilsGenerator(
  tree: Tree,
  options: NavigationUtilsGeneratorSchema,
): Promise<GeneratorCallback> {
  const { appDirectory } = options;

  const installLibPackages = await reactLibGenerator(tree, {
    skipFormat: true,
    app: appDirectory,
    scope: 'shared',
    type: 'utils',
    name: 'navigation',
  });

  const libRoot = `libs/${appDirectory}`;

  generateFiles(tree, path.join(__dirname, 'navigation-lib-files'), libRoot, {});

  if (!options.skipFormat) {
    await formatFiles(tree);
  }

  return installLibPackages;
}

export default runNavigationUtilsGenerator;
