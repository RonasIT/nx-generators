import * as path from 'node:path';
import { generateFiles, GeneratorCallback, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';

export async function runStorageGenerator(
  tree: Tree,
  options: { name: string; directory: string },
): Promise<GeneratorCallback> {
  const libRoot = `libs/${options.directory}`;

  // Generate shared libs
  const install = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'data-access',
    name: 'storage',
  });

  generateFiles(tree, path.join(__dirname, 'lib-files'), libRoot, options);

  return install;
}
