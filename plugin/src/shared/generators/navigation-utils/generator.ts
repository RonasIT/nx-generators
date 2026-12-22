import * as path from 'node:path';
import { generateFiles, GeneratorCallback, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { NavigationUtilsGeneratorSchema } from './schema';

export async function runNavigationUtilsGenerator(
  tree: Tree,
  options: NavigationUtilsGeneratorSchema,
): Promise<GeneratorCallback | undefined> {
  const { appDirectory } = options;

  const installLibPackages = await reactLibGenerator(tree, {
    app: appDirectory,
    scope: 'shared',
    type: 'utils',
    name: 'navigation',
  });

  const libRoot = `libs/${appDirectory}`;
  const libPath = `${libRoot}/shared/utils/navigation/src`;
  tree.delete(`${libPath}/index.ts`);

  generateFiles(tree, path.join(__dirname, 'navigation-lib-files'), libRoot, {});

  return installLibPackages;
}

export default runNavigationUtilsGenerator;
